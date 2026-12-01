import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET } from '@/lib/config/razorpay';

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
        const bodyText = await req.text();
        const signature = req.headers.get('x-razorpay-signature');
        const secret = RAZORPAY_WEBHOOK_SECRET;

        if (!signature || !secret) {
            return NextResponse.json({ error: 'Missing webhook signature or secret' }, { status: 400 });
        }

        const expectedSignature = crypto
            .createHmac('sha256', secret)
            .update(bodyText)
            .digest('hex');

        if (expectedSignature !== signature) {
            return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
        }

        const event = JSON.parse(bodyText);

        if (event.event === 'payment.captured' || event.event === 'order.paid') {
            const paymentEntity = event.payload.payment.entity;
            const orderId = paymentEntity.order_id;
            const paymentId = paymentEntity.id;

            let orderDetails: any = null;
            let shouldSendEmails = false;

            try {
                const { getSupabaseAdmin } = await import('@/utils/supabase-admin');
                const supabase = getSupabaseAdmin();

                const { data: existingOrder } = await supabase
                    .from('orders')
                    .select('status')
                    .eq('razorpay_order_id', orderId)
                    .maybeSingle();

                if (existingOrder?.status !== 'Paid') {
                    const { data: transitionedOrders, error } = await supabase
                        .from('orders')
                        .update({
                            razorpay_payment_id: paymentId,
                            status: 'Paid'
                        })
                        .eq('razorpay_order_id', orderId)
                        .neq('status', 'Paid')
                        .select('*');

                    if (!error && transitionedOrders?.[0]) {
                        const row = transitionedOrders[0];
                        shouldSendEmails = true;
                        orderDetails = {
                            orderId: row.id,
                            razorpayOrderId: orderId,
                            razorpayPaymentId: paymentId,
                            customerEmail: row.user_email,
                            customerPhone: row.user_phone,
                            customerName: row.shipping_address?.name || '',
                            amount: row.amount,
                            shippingAddress: row.shipping_address,
                            items: row.items
                        };
                    } else if (error || !existingOrder) {
                        const fallback = await fetchRazorpayOrderFallback(orderId);
                        if (fallback && fallback.customerEmail) {
                            shouldSendEmails = true;
                            orderDetails = { ...fallback, razorpayPaymentId: paymentId };
                        }
                    }
                }
            } catch (dbErr) {
                console.warn('Webhook Supabase error, falling back to Razorpay notes:', dbErr);
                const fallback = await fetchRazorpayOrderFallback(orderId);
                if (fallback && fallback.customerEmail) {
                    shouldSendEmails = true;
                    orderDetails = { ...fallback, razorpayPaymentId: paymentId };
                }
            }

            if (shouldSendEmails && orderDetails) {
                try {
                    const { sendOrderConfirmation, sendAdminOrderAlert } = await import('@/lib/email');
                    const [custRes, adminRes] = await Promise.allSettled([
                        sendOrderConfirmation(orderDetails),
                        sendAdminOrderAlert(orderDetails)
                    ]);

                    if (custRes.status === 'rejected') console.error('Webhook customer email failed:', custRes.reason);
                    if (adminRes.status === 'rejected') console.error('Webhook admin alert failed:', adminRes.reason);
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
