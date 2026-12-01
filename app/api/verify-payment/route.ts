import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { RAZORPAY_KEY_SECRET } from '@/lib/config/razorpay';

export async function POST(req: Request) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    const secret = RAZORPAY_KEY_SECRET;
    if (!secret) {
      return NextResponse.json({ error: 'Razorpay secret not configured' }, { status: 500 });
    }

    // Verify signature
    const shasum = crypto.createHmac('sha256', secret);
    shasum.update(`${razorpay_order_id}|${razorpay_payment_id}`);
    const digest = shasum.digest('hex');

    if (digest !== razorpay_signature) {
      return NextResponse.json({ error: 'Invalid Payment Signature' }, { status: 400 });
    }

    const { getSupabaseAdmin } = await import('@/utils/supabase-admin');
    const supabase = getSupabaseAdmin();

    // Atomic conditional update: only transition Pending -> Paid once to avoid webhook race conditions
    const { data: transitionedOrders, error: updateError } = await supabase
      .from('orders')
      .update({
        razorpay_payment_id: razorpay_payment_id,
        status: 'Paid'
      })
      .eq('razorpay_order_id', razorpay_order_id)
      .neq('status', 'Paid')
      .select('*');

    if (updateError) {
      console.error('Failed to update order status:', updateError);
      return NextResponse.json({ error: 'Payment verified, but database update failed' }, { status: 500 });
    }

    const orderToNotify = transitionedOrders?.[0] || null;
    const emailResults: { customer?: string; admin?: string } = {};

    // Trigger emails if this call actually transitioned the order to Paid
    if (orderToNotify) {
      try {
        const { sendOrderConfirmation, sendAdminOrderAlert } = await import('@/lib/email');
        const orderDetails = {
          orderId: orderToNotify.id,
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          customerEmail: orderToNotify.user_email,
          customerPhone: orderToNotify.user_phone,
          customerName: orderToNotify.shipping_address?.name || '',
          amount: orderToNotify.amount,
          shippingAddress: orderToNotify.shipping_address,
          items: orderToNotify.items
        };

        const [custRes, adminRes] = await Promise.allSettled([
          sendOrderConfirmation(orderDetails),
          sendAdminOrderAlert(orderDetails)
        ]);

        emailResults.customer = custRes.status === 'fulfilled' ? 'sent' : `failed: ${custRes.reason?.message || custRes.reason}`;
        emailResults.admin = adminRes.status === 'fulfilled' ? 'sent' : `failed: ${adminRes.reason?.message || adminRes.reason}`;

        if (custRes.status === 'rejected') {
          console.error('Customer order confirmation failed:', custRes.reason);
        }
        if (adminRes.status === 'rejected') {
          console.error('Admin order alert failed:', adminRes.reason);
        }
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
