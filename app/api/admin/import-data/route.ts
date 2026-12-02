import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { requireD1, D1PreparedStatement, generateId } from '@/lib/d1';
import { syncRazorpayOrdersToD1 } from '@/lib/razorpay-orders';

const DEFAULT_SUPABASE_URL = 'https://radmagmbzuubeqjrncot.supabase.co';
const DEFAULT_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhZG1hZ21ienV1YmVxanJuY290Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4Nzc0MzgwMiwiZXhwIjoyMTAzMzE5ODAyfQ.QpclPWrif6Nlj4QrD2VBHp1OUw83hOU-IQEaJwuD58E';

async function importPayloadIntoD1(payload: Record<string, any[]>) {
  const d1 = await requireD1();
  const counts: Record<string, number> = {};
  const stmts: D1PreparedStatement[] = [];

  for (const o of payload.orders || []) {
    const rzpId = o.razorpay_order_id || o.id || generateId('ord_');
    stmts.push(
      d1
        .prepare(
          `INSERT INTO orders (id, user_id, user_email, user_phone, razorpay_order_id, razorpay_payment_id, amount, status, shipping_address, items, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(razorpay_order_id) DO UPDATE SET
             razorpay_payment_id=COALESCE(excluded.razorpay_payment_id, orders.razorpay_payment_id),
             user_email=CASE WHEN excluded.user_email != '' THEN excluded.user_email ELSE orders.user_email END,
             user_phone=CASE WHEN excluded.user_phone != '' THEN excluded.user_phone ELSE orders.user_phone END,
             amount=CASE WHEN excluded.amount > 0 THEN excluded.amount ELSE orders.amount END,
             status=excluded.status,
             shipping_address=excluded.shipping_address,
             items=excluded.items,
             created_at=excluded.created_at`
        )
        .bind(
          String(o.id || rzpId),
          o.user_id ?? null,
          o.user_email || '',
          o.user_phone || '',
          String(rzpId),
          o.razorpay_payment_id ?? null,
          Math.round(Number(o.amount) || 0),
          o.status || 'Pending',
          typeof o.shipping_address === 'string' ? o.shipping_address : JSON.stringify(o.shipping_address || {}),
          typeof o.items === 'string' ? o.items : JSON.stringify(o.items || []),
          o.created_at || new Date().toISOString()
        )
    );
  }
  if (payload.orders?.length) counts.orders = payload.orders.length;

  for (const inq of payload.contact_inquiries || []) {
    stmts.push(
      d1
        .prepare(
          `INSERT OR IGNORE INTO contact_inquiries (id, name, email, phone, subject, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(inq.id || generateId('inq_')),
          inq.name || '',
          inq.email || '',
          inq.phone ?? null,
          inq.subject || 'General Inquiry',
          inq.message || '',
          inq.created_at || new Date().toISOString()
        )
    );
  }
  if (payload.contact_inquiries?.length) counts.contact_inquiries = payload.contact_inquiries.length;

  for (const nl of payload.newsletter_subscribers || []) {
    if (!nl?.email) continue;
    stmts.push(
      d1
        .prepare(`INSERT OR IGNORE INTO newsletter_subscribers (id, email, created_at) VALUES (?, ?, ?)`)
        .bind(String(nl.id || generateId('nl_')), String(nl.email).toLowerCase(), nl.created_at || new Date().toISOString())
    );
  }
  if (payload.newsletter_subscribers?.length) counts.newsletter_subscribers = payload.newsletter_subscribers.length;

  for (const cart of payload.abandoned_carts || []) {
    stmts.push(
      d1
        .prepare(
          `INSERT OR IGNORE INTO abandoned_carts (id, email, phone, cart_state, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(cart.id || generateId('cart_')),
          cart.email || '',
          cart.phone ?? null,
          typeof cart.cart_state === 'string' ? cart.cart_state : JSON.stringify(cart.cart_state || []),
          cart.status || 'pending',
          cart.created_at || new Date().toISOString(),
          cart.updated_at || cart.created_at || new Date().toISOString()
        )
    );
  }
  if (payload.abandoned_carts?.length) counts.abandoned_carts = payload.abandoned_carts.length;

  for (const ev of payload.analytics_events || []) {
    stmts.push(
      d1
        .prepare(
          `INSERT OR IGNORE INTO analytics_events (id, event_type, product_id, referrer, source, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(ev.id || generateId('evt_')),
          ev.event_type || 'page_view',
          ev.product_id ?? null,
          ev.referrer ?? null,
          ev.source || 'Direct',
          ev.created_at || new Date().toISOString()
        )
    );
  }
  if (payload.analytics_events?.length) counts.analytics_events = payload.analytics_events.length;

  for (const ps of payload.page_sections || []) {
    if (!ps?.id || String(ps.id).startsWith('azure_')) continue;
    stmts.push(
      d1
        .prepare(
          `INSERT INTO page_sections (id, title, subtitle, description, image, link)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title=excluded.title, subtitle=excluded.subtitle, description=excluded.description,
             image=excluded.image, link=excluded.link`
        )
        .bind(String(ps.id), ps.title || '', ps.subtitle || '', ps.description || '', ps.image || '', ps.link || '')
    );
  }
  if (payload.page_sections?.length) counts.page_sections = payload.page_sections.length;

  for (const y of payload.youtube_videos || []) {
    stmts.push(
      d1
        .prepare(
          `INSERT INTO youtube_videos (id, title, video_id, sequence)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET title=excluded.title, video_id=excluded.video_id, sequence=excluded.sequence`
        )
        .bind(String(y.id || generateId('yt_')), y.title || '', y.video_id || '', Number(y.sequence) || 999)
    );
  }
  if (payload.youtube_videos?.length) counts.youtube_videos = payload.youtube_videos.length;

  for (let i = 0; i < stmts.length; i += 40) {
    await d1.batch(stmts.slice(i, i + 40));
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath('/admin/inquiries');
  revalidatePath('/admin/coupons');
  revalidatePath('/admin/banners');
  revalidatePath('/admin/blogs');

  return counts;
}

export async function POST(req: Request) {
  try {
    const token = cookies().get('admin_session_token')?.value;
    if (token !== 'true') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { mode, payload } = body;

    if (mode === 'razorpay') {
      const result = await syncRazorpayOrdersToD1();
      revalidatePath('/admin/orders');
      return NextResponse.json({ success: true, ...result });
    }

    if (mode === 'supabase_auto') {
      const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
      const supaKey = process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_SERVICE_ROLE_KEY;
      const tables = ['orders', 'contact_inquiries', 'newsletter_subscribers', 'abandoned_carts', 'analytics_events', 'page_sections', 'youtube_videos'];
      const fetched: Record<string, any[]> = {};

      for (const tbl of tables) {
        const res = await fetch(`${supaUrl}/rest/v1/${tbl}?select=*`, {
          headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}` },
          cache: 'no-store'
        });
        if (!res.ok) {
          const text = await res.text();
          return NextResponse.json(
            { success: false, status: res.status, error: `Supabase returned ${res.status} on "${tbl}": ${text.slice(0, 200)}` },
            { status: res.status === 402 ? 402 : 502 }
          );
        }
        fetched[tbl] = await res.json();
      }

      const counts = await importPayloadIntoD1(fetched);
      return NextResponse.json({ success: true, counts });
    }

    if (mode === 'json') {
      let parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
      if (Array.isArray(parsed) && parsed[0]?.export) {
        parsed = parsed[0].export;
      } else if (parsed?.export) {
        parsed = parsed.export;
      }
      if (!parsed || typeof parsed !== 'object') {
        return NextResponse.json({ error: 'Invalid JSON structure' }, { status: 400 });
      }
      const counts = await importPayloadIntoD1(parsed);
      return NextResponse.json({ success: true, counts });
    }

    return NextResponse.json({ error: 'Unknown mode' }, { status: 400 });
  } catch (err: any) {
    console.error('Import error:', err);
    return NextResponse.json({ error: err?.message || 'Import failed' }, { status: 500 });
  }
}
