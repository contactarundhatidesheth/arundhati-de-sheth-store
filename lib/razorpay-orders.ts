import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from '@/lib/config/razorpay';
import { getSupabaseAdmin } from '@/utils/supabase-admin';

export interface AdminOrderRecord {
  id: string;
  created_at: string;
  user_email: string;
  user_phone: string;
  razorpay_order_id: string;
  razorpay_payment_id?: string | null;
  amount: number;
  status: string;
  source?: 'supabase' | 'razorpay';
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

export async function isSupabaseQuotaRestricted(): Promise<{ restricted: boolean; reason?: string }> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('products').select('id').limit(1);
    if (!error) return { restricted: false };
    const msg = error.message || '';
    const restricted =
      msg.includes('exceed_cached_egress_quota') ||
      msg.includes('restricted') ||
      msg.includes('402');
    return { restricted: true, reason: msg };
  } catch (err: any) {
    return { restricted: true, reason: err?.message || 'Supabase unreachable' };
  }
}

export async function fetchRazorpayOrders(limit = 50): Promise<AdminOrderRecord[]> {
  try {
    const authHeader = 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
    const [ordersRes, paymentsRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders?count=${limit}`, {
        headers: { Authorization: authHeader },
        cache: 'no-store',
      }),
      fetch(`https://api.razorpay.com/v1/payments?count=100`, {
        headers: { Authorization: authHeader },
        cache: 'no-store',
      }),
    ]);

    if (!ordersRes.ok) {
      console.error('Failed to fetch Razorpay orders:', ordersRes.status);
      return [];
    }

    const ordersData: any = await ordersRes.json();
    const paymentsData: any = paymentsRes.ok ? await paymentsRes.json() : { items: [] };

    const paymentByOrder = new Map<string, any>();
    for (const p of paymentsData.items || []) {
      if (!p?.order_id) continue;
      const existing = paymentByOrder.get(p.order_id);
      if (!existing || p.status === 'captured' || p.status === 'authorized') {
        paymentByOrder.set(p.order_id, p);
      }
    }

    return (ordersData.items || []).map((ro: any) => {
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
              title: ro.receipt ? `Razorpay Order (${ro.receipt})` : 'Online Jewellery Order',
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
          line1: parsedAddress.line1 || 'See Razorpay / Confirmation Email for shipping details',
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
