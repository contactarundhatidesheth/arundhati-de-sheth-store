import { NextResponse } from 'next/server';
import { getD1, generateId } from '@/lib/d1';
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

    // Create an order via Razorpay API with full fallback notes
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

    // Log pending order in Cloudflare D1 (keep Razorpay notes fallback if D1 isn't bound yet)
    try {
      const d1 = await getD1();
      if (d1) {
        const now = new Date().toISOString();
        const orderId = generateId('ord_');
        const shippingPayload = {
          ...shippingAddress,
          name: guestName,
          tracking_number: null,
          coupon_applied: couponCode || null,
          discount_amount: discountAmount || 0
        };

        await d1
          .prepare(
            `INSERT INTO orders (id, user_id, user_email, user_phone, razorpay_order_id, amount, status, shipping_address, items, created_at)
             VALUES (?, NULL, ?, ?, ?, ?, 'Pending', ?, ?, ?)`
          )
          .bind(
            orderId,
            guestEmail,
            guestPhone,
            data.id,
            Math.round(Number(amount) || 0),
            JSON.stringify(shippingPayload),
            JSON.stringify(cartItems || []),
            now
          )
          .run();

        await d1
          .prepare('UPDATE abandoned_carts SET status = ?, updated_at = ? WHERE email = ?')
          .bind('recovered', now, guestEmail)
          .run();
      }
    } catch (e) {
      console.warn('D1 checkout logging fallback triggered:', e);
    }

    return NextResponse.json({ orderId: data.id, keyId: RAZORPAY_KEY_ID });
  } catch (error: any) {
    console.error('Checkout error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
