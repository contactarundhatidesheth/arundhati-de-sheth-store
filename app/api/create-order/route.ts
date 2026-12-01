import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/utils/supabase-admin';
import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from '@/lib/config/razorpay';

export async function POST(req: Request) {
  try {
    const { amount, cartItems, guestName, guestEmail, guestPhone, shippingAddress, couponCode, discountAmount } = await req.json();

    if (!guestName || !guestEmail || !guestPhone) {
      return NextResponse.json({ error: 'Name, Email and Phone are required for checkout' }, { status: 400 });
    }

    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      return NextResponse.json(
        { error: 'Razorpay keys not configured' },
        { status: 500 }
      );
    }

    const compactItems = Array.isArray(cartItems)
      ? cartItems.map((i: any) => `${i?.quantity || 1}x ${i?.product?.title || 'Item'} (Rs.${i?.product?.price || 0})`).join(', ').slice(0, 240)
      : '';

    const addrLine = [
      shippingAddress?.line1 || shippingAddress?.address || '',
      shippingAddress?.line2 || '',
      shippingAddress?.city || '',
      shippingAddress?.state || '',
      shippingAddress?.zip || shippingAddress?.postal_code || ''
    ].filter(Boolean).join(', ').slice(0, 240);

    // Create an order via Razorpay API with full fallback notes so checkout succeeds even if Supabase pauses
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64'),
      },
      body: JSON.stringify({
        amount: Math.round(amount * 100),
        currency: 'INR',
        receipt: `receipt_${Date.now()}`,
        notes: {
          customer_name: String(guestName).slice(0, 200),
          customer_email: String(guestEmail).slice(0, 200),
          customer_phone: String(guestPhone).slice(0, 40),
          address: addrLine,
          items: compactItems,
          coupon: couponCode ? String(couponCode).slice(0, 60) : '',
          discount: String(discountAmount || 0)
        }
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.description || 'Razorpay Order Creation Failed');
    }

    // Attempt to log pending order in Supabase; do not block Razorpay checkout if DB is temporarily unavailable
    try {
      const supabase = getSupabaseAdmin();
      const { error: dbError } = await supabase.from('orders').insert({
        user_id: null,
        user_email: guestEmail,
        user_phone: guestPhone,
        razorpay_order_id: data.id,
        amount: amount,
        status: 'Pending',
        shipping_address: {
          ...shippingAddress,
          name: guestName,
          tracking_number: null,
          coupon_applied: couponCode || null,
          discount_amount: discountAmount || 0
        },
        items: cartItems
      });

      if (dbError) {
        console.warn('Supabase order insert warning (Razorpay notes hold full fallback):', dbError.message);
      } else {
        await supabase.from('abandoned_carts').update({ status: 'recovered', updated_at: new Date().toISOString() }).eq('email', guestEmail).then(() => {}, () => {});
      }
    } catch (e) {
      console.warn('Supabase checkout logging fallback triggered:', e);
    }

    return NextResponse.json({ orderId: data.id, keyId: RAZORPAY_KEY_ID });
  } catch (error: any) {
    console.error('Checkout error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
