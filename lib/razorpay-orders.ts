import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from '@/lib/config/razorpay';
import { getD1 } from '@/lib/d1';

export interface AdminOrderRecord {
  id: string;
  created_at: string;
  user_email: string;
  user_phone: string;
  razorpay_order_id: string;
  razorpay_payment_id?: string | null;
  amount: number;
  status: string;
  source?: 'd1' | 'razorpay';
  shipping_address: {
    name?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    zip?: string;
    postalCode?: string;
    tracking_number?: string | null;
  };
  items: Array<{
    product: {
      id?: string;
      title: string;
      price: number;
      images?: string[];
    };
    quantity: number;
  }>;
}

export async function isDatabaseBound(): Promise<{ connected: boolean; reason?: string }> {
  try {
    const db = await getD1();
    if (!db) {
      return { connected: false, reason: 'Cloudflare D1 binding (DB) not configured yet.' };
    }
    return { connected: true };
  } catch (err: any) {
    return { connected: false, reason: err?.message || 'Cloudflare D1 unavailable' };
  }
}

async function fetchAllPaginated(endpoint: string, authHeader: string, maxItems = 500): Promise<any[]> {
  const all: any[] = [];
  let skip = 0;
  const pageSize = 100;

  while (all.length < maxItems) {
    const res = await fetch(`https://api.razorpay.com/v1/${endpoint}?count=${pageSize}&skip=${skip}`, {
      headers: { Authorization: authHeader },
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error(`Failed to fetch Razorpay ${endpoint}:`, res.status);
      break;
    }
    const data: any = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    all.push(...items);
    if (items.length < pageSize) break;
    skip += pageSize;
  }

  return all;
}

export async function fetchRazorpayOrders(maxItems = 500): Promise<AdminOrderRecord[]> {
  try {
    const authHeader = 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
    const [rawOrders, rawPayments] = await Promise.all([
      fetchAllPaginated('orders', authHeader, maxItems),
      fetchAllPaginated('payments', authHeader, Math.max(maxItems, 500)),
    ]);

    const paymentByOrder = new Map<string, any>();
    for (const p of rawPayments) {
      if (!p?.order_id) continue;
      const existing = paymentByOrder.get(p.order_id);
      if (!existing || p.status === 'captured' || p.status === 'authorized') {
        paymentByOrder.set(p.order_id, p);
      }
    }

    return rawOrders.map((ro: any) => {
      const notes = ro.notes || {};
      const payment = paymentByOrder.get(ro.id);

      let parsedAddress: any = {};
      if (typeof notes.address === 'string' && notes.address.trim()) {
        try {
          parsedAddress = JSON.parse(notes.address);
        } catch {
          parsedAddress = { line1: notes.address };
        }
      }

      let parsedItems: any[] = [];
      if (typeof notes.items === 'string' && notes.items.trim()) {
        try {
          const raw = JSON.parse(notes.items);
          if (Array.isArray(raw)) {
            parsedItems = raw.map((it: any) => ({
              product: {
                id: it.id || 'item',
                title: it.title || it.name || 'Jewellery Piece',
                price: Number(it.price) || Math.round((ro.amount || 0) / 100),
                images: it.image ? [it.image] : [],
              },
              quantity: Number(it.qty || it.quantity) || 1,
            }));
          }
        } catch { }
      }

      if (parsedItems.length === 0) {
        parsedItems = [
          {
            product: {
              id: 'razorpay_item',
              title: typeof notes.items === 'string' && notes.items.trim()
                ? notes.items
                : ro.receipt
                  ? `Razorpay Order (${ro.receipt})`
                  : 'Online Jewellery Order',
              price: Math.round((ro.amount || 0) / 100),
            },
            quantity: 1,
          },
        ];
      }

      const mappedStatus =
        ro.status === 'paid' || payment?.status === 'captured'
          ? 'Paid'
          : ro.status === 'attempted'
            ? 'Attempted'
            : 'Pending';

      return {
        id: ro.id,
        created_at: new Date((ro.created_at || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        user_email: notes.customer_email || payment?.email || 'N/A',
        user_phone: notes.customer_phone || payment?.contact || 'N/A',
        razorpay_order_id: ro.id,
        razorpay_payment_id: payment?.id || null,
        amount: Math.round((ro.amount || 0) / 100),
        status: mappedStatus,
        source: 'razorpay',
        shipping_address: {
          name: notes.customer_name || payment?.notes?.customer_name || 'Razorpay Customer',
          line1: parsedAddress.line1 || (typeof notes.address === 'string' && notes.address ? notes.address : 'See Razorpay / Confirmation Email for shipping details'),
          line2: parsedAddress.line2 || '',
          city: parsedAddress.city || '',
          state: parsedAddress.state || '',
          zip: parsedAddress.postalCode || parsedAddress.zip || '',
          tracking_number: null,
        },
        items: parsedItems,
      };
    });
  } catch (err) {
    console.error('fetchRazorpayOrders failed:', err);
    return [];
  }
}

export async function syncRazorpayOrdersToD1(): Promise<{ synced: number; totalRazorpay: number }> {
  const d1 = await getD1();
  const rzpOrders = await fetchRazorpayOrders(500);
  if (!d1 || rzpOrders.length === 0) {
    return { synced: 0, totalRazorpay: rzpOrders.length };
  }

  const stmts = rzpOrders.map((o) =>
    d1
      .prepare(
        `INSERT OR IGNORE INTO orders (id, user_id, user_email, user_phone, razorpay_order_id, razorpay_payment_id, amount, status, shipping_address, items, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        o.id,
        o.user_email,
        o.user_phone,
        o.razorpay_order_id,
        o.razorpay_payment_id || null,
        o.amount,
        o.status,
        JSON.stringify(o.shipping_address || {}),
        JSON.stringify(o.items || []),
        o.created_at
      )
  );

  for (let i = 0; i < stmts.length; i += 40) {
    await d1.batch(stmts.slice(i, i + 40));
  }

  return { synced: rzpOrders.length, totalRazorpay: rzpOrders.length };
}
