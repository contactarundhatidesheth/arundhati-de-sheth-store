import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { RAZORPAY_WEBHOOK_SECRET } from '@/lib/config/razorpay';

export async function POST(req: Request) {
    try {
        const bodyText = await req.text();
        const signature = req.headers.get('x-razorpay-signature');
        const secret = RAZORPAY_WEBHOOK_SECRET;

        if (!signature || !secret) {
            return NextResponse.json({ error: 'Missing webhook signature or secret' }, { status: 400 });
        }

        // Verify the signature
        const expectedSignature = crypto
            .createHmac('sha256', secret)
            .update(bodyText)
            .digest('hex');

        if (expectedSignature !== signature) {
            return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
        }

        const event = JSON.parse(bodyText);

        const { getSupabaseAdmin } = await import('@/utils/supabase-admin');
        const supabase = getSupabaseAdmin();
        if (event.event === 'payment.captured' || event.event === 'order.paid') {
            const paymentEntity = event.payload.payment.entity;
            const orderId = paymentEntity.order_id;
            const paymentId = paymentEntity.id;

            // Atomic conditional update: only transition non-Paid -> Paid once
            const { data: transitionedOrders, error } = await supabase
                .from('orders')
                .update({
                    razorpay_payment_id: paymentId,
                    status: 'Paid'
                })
                .eq('razorpay_order_id', orderId)
                .neq('status', 'Paid')
                .select('*');

            if (error) {
                console.error('Webhook Db Error:', error);
                return NextResponse.json({ error: 'Failed DB Update' }, { status: 500 });
            }

            const orderToNotify = transitionedOrders?.[0] || null;

            // If verify-payment didn't fire first (e.g. user closed window immediately), dispatch emails from webhook
            if (orderToNotify) {
                try {
                    const { sendOrderConfirmation, sendAdminOrderAlert } = await import('@/lib/email');
                    const orderDetails = {
                        orderId: orderToNotify.id,
                        razorpayOrderId: orderId,
                        razorpayPaymentId: paymentId,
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

                    if (custRes.status === 'rejected') {
                        console.error('Webhook customer email failed:', custRes.reason);
                    }
                    if (adminRes.status === 'rejected') {
                        console.error('Webhook admin alert failed:', adminRes.reason);
                    }
                } catch (emailErr) {
                    console.error('Email dispatch error in Razorpay webhook:', emailErr);
                }
            }
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error('Webhook Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
