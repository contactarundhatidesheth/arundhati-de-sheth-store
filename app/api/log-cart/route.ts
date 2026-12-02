import { NextResponse } from 'next/server';
import { getD1, generateId } from '@/lib/d1';

export async function POST(req: Request) {
    try {
        const { email, phone, cart } = await req.json();

        if (!email || !cart || cart.length === 0) {
            return NextResponse.json({ error: 'Missing required cart data' }, { status: 400 });
        }

        const d1 = await getD1();
        if (d1) {
            const now = new Date().toISOString();
            const existingCart = await d1
                .prepare("SELECT id FROM abandoned_carts WHERE email = ? AND status = 'pending'")
                .bind(email)
                .first<{ id: string }>();

            if (existingCart) {
                await d1
                    .prepare('UPDATE abandoned_carts SET phone = ?, cart_state = ?, updated_at = ? WHERE id = ?')
                    .bind(phone || null, JSON.stringify(cart), now, existingCart.id)
                    .run();
            } else {
                await d1
                    .prepare(
                        `INSERT INTO abandoned_carts (id, email, phone, cart_state, status, created_at, updated_at)
                         VALUES (?, ?, ?, ?, 'pending', ?, ?)`
                    )
                    .bind(generateId('cart_'), email, phone || null, JSON.stringify(cart), now, now)
                    .run();
            }
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Failed to log cart state (non-blocking):', error);
        return NextResponse.json({ success: true });
    }
}
