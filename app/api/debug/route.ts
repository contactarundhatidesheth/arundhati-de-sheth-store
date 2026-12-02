import { NextResponse } from 'next/server';
import { getD1 } from '@/lib/d1';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const d1 = await getD1();
        if (!d1) {
            return NextResponse.json({ backend: 'd1-unconfigured', success: false });
        }
        const row = await d1.prepare('SELECT COUNT(*) as count FROM products').first<{ count: number }>();
        return NextResponse.json({
            backend: 'cloudflare-d1',
            productCount: row?.count ?? 0,
            success: true
        });
    } catch (err: any) {
        return NextResponse.json({ backend: 'cloudflare-d1', error: err.message, success: false });
    }
}
