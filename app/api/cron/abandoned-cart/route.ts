import { NextResponse } from 'next/server';
import { getD1, safeJsonParse } from '@/lib/d1';
import { sendAbandonedCartEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const d1 = await getD1();
        if (!d1) {
            return NextResponse.json({ success: true, message: 'Database not bound' });
        }

        const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

        const res = await d1
            .prepare("SELECT * FROM abandoned_carts WHERE status = 'pending' AND updated_at < ?")
            .bind(twoHoursAgo)
            .all();

        const abandonedCarts = res.results || [];
        if (abandonedCarts.length === 0) {
            return NextResponse.json({ success: true, message: 'No abandoned carts to process' });
        }

        const notificationResults = [];

        for (const cart of abandonedCarts) {
            try {
                const cartState = safeJsonParse<any[]>(cart.cart_state, []);
                await sendAbandonedCartEmail(cart.email, cartState);

                await d1
                    .prepare("UPDATE abandoned_carts SET status = 'emailed', updated_at = ? WHERE id = ?")
                    .bind(new Date().toISOString(), cart.id)
                    .run();

                notificationResults.push({ id: cart.id, status: 'success' });
            } catch (err: any) {
                console.error(`Failed to send abandoned email to ${cart.email}:`, err);
                notificationResults.push({ id: cart.id, status: 'failed', reason: err.message });
            }
        }

        return NextResponse.json({ success: true, processed: notificationResults });
    } catch (error: any) {
        console.error('Cron job error:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
