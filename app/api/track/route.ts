import { NextResponse } from 'next/server';
import { getD1, generateId } from '@/lib/d1';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { type, id, referrer } = body;

    let source = 'Direct';
    if (referrer) {
      if (referrer.includes('instagram.com')) source = 'Instagram';
      else if (referrer.includes('google.')) source = 'Google Search';
      else if (referrer.includes('arundhatidesheth.com')) source = 'Internal';
      else if (referrer !== '') source = 'Other Referral';
    }

    const d1 = await getD1();
    if (d1) {
      await d1
        .prepare(
          `INSERT INTO analytics_events (id, event_type, product_id, referrer, source, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(generateId('evt_'), type, id || null, referrer || null, source, new Date().toISOString())
        .run();
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Tracker Error (non-blocking):', error);
    return NextResponse.json({ success: true });
  }
}
