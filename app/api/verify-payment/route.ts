import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from '@/lib/config/razorpay';
import { getD1, mapOrderRow } from '@/lib/d1';

async function fetchRazorpayOrderFallback(razorpayOrderId: string) {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/orders/${razorpayOrderId}`, {
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64'),
      },
    });
    if (!res.ok) return null;
    const order = await res.json();
    const notes = order.notes || {};
    return {
      orderId: razorpayOrderId,
      razorpayOrderId,
      customerEmail: notes.customer_email || '',
      customerPhone: notes.customer_phone || '',
      customerName: notes.customer_name || 'Valued Client',
      amount: Math.round((Number(order.amount) || 0) / 100),
      shippingAddress: {
        name: notes.customer_name || '',
        address: notes.address || '',
        coupon_applied: notes.coupon || null,
        discount_amount: Number(notes.discount || 0),
        phone: notes.customer_phone || ''
      },
      items: notes.items ? [{ title: notes.items, price: Math.round((Number(order.amount) || 0) / 100), quantity: 1 }] : []
    };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    const secret = RAZORPAY_KEY_SECRET;
    if (!secret) {
      return NextResponse.json({ error: 'Razorpay secret not configured' }, { status: 500 });
    }

    const shasum = crypto.createHmac('sha256', secret);
    shasum.update(`${razorpay_order_id}|${razorpay_payment_id}`);
    const digest = shasum.digest('hex');

    if (digest !== razorpay_signature) {
      return NextResponse.json({ error: 'Invalid Payment Signature' }, { status: 400 });
    }

    let orderDetails: any = null;
    let shouldSendEmails = false;

    try {
      const d1 = await getD1();
      if (d1) {
        const existingOrder = await d1
          .prepare('SELECT * FROM orders WHERE razorpay_order_id = ?')
          .bind(razorpay_order_id)
          .first();

        if (existingOrder?.status === 'Paid') {
          shouldSendEmails = false;
        } else if (existingOrder) {
          await d1
            .prepare("UPDATE orders SET razorpay_payment_id = ?, status = 'Paid' WHERE razorpay_order_id = ? AND status != 'Paid'")
            .bind(razorpay_payment_id, razorpay_order_id)
            .run();

          const mapped = mapOrderRow(existingOrder);
          shouldSendEmails = true;
          orderDetails = {
            orderId: mapped.id,
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
            customerEmail: mapped.user_email,
            customerPhone: mapped.user_phone,
            customerName: mapped.shipping_address?.name || '',
            amount: mapped.amount,
            shippingAddress: mapped.shipping_address,
            items: mapped.items
          };
        } else {
          const fallback = await fetchRazorpayOrderFallback(razorpay_order_id);
          if (fallback && fallback.customerEmail) {
            shouldSendEmails = true;
            orderDetails = { ...fallback, razorpayPaymentId: razorpay_payment_id };
          }
        }
      } else {
        const fallback = await fetchRazorpayOrderFallback(razorpay_order_id);
        if (fallback && fallback.customerEmail) {
          shouldSendEmails = true;
          orderDetails = { ...fallback, razorpayPaymentId: razorpay_payment_id };
        }
      }
    } catch (dbErr) {
      console.warn('D1 error in verify-payment, using Razorpay fallback:', dbErr);
      const fallback = await fetchRazorpayOrderFallback(razorpay_order_id);
      if (fallback && fallback.customerEmail) {
        shouldSendEmails = true;
        orderDetails = { ...fallback, razorpayPaymentId: razorpay_payment_id };
      }
    }

    const emailResults: { customer?: string; admin?: string } = {};

    if (shouldSendEmails && orderDetails) {
      try {
        const { sendOrderConfirmation, sendAdminOrderAlert } = await import('@/lib/email');
        const [custRes, adminRes] = await Promise.allSettled([
          sendOrderConfirmation(orderDetails),
          sendAdminOrderAlert(orderDetails)
        ]);

        emailResults.customer = custRes.status === 'fulfilled' ? 'sent' : `failed: ${custRes.reason?.message || custRes.reason}`;
        emailResults.admin = adminRes.status === 'fulfilled' ? 'sent' : `failed: ${adminRes.reason?.message || adminRes.reason}`;

        if (custRes.status === 'rejected') console.error('Customer order confirmation failed:', custRes.reason);
        if (adminRes.status === 'rejected') console.error('Admin order alert failed:', adminRes.reason);
      } catch (emailErr: any) {
        console.error('Email dispatch error in verify-payment:', emailErr);
        emailResults.customer = `error: ${emailErr?.message || emailErr}`;
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Payment verified successfully',
      emailResults
    });
  } catch (error: any) {
    console.error('Verify payment error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
