import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET } from '@/lib/config/razorpay';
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
                const d1 = await getD1();
                if (d1) {
                    const existingOrder = await d1
                        .prepare('SELECT * FROM orders WHERE razorpay_order_id = ?')
                        .bind(orderId)
                        .first();

                    if (existingOrder?.status !== 'Paid') {
                        if (existingOrder) {
                            await d1
                                .prepare("UPDATE orders SET razorpay_payment_id = ?, status = 'Paid' WHERE razorpay_order_id = ? AND status != 'Paid'")
                                .bind(paymentId, orderId)
                                .run();

                            const mapped = mapOrderRow(existingOrder);
                            shouldSendEmails = true;
                            orderDetails = {
                                orderId: mapped.id,
                                razorpayOrderId: orderId,
                                razorpayPaymentId: paymentId,
                                customerEmail: mapped.user_email,
                                customerPhone: mapped.user_phone,
                                customerName: mapped.shipping_address?.name || '',
                                amount: mapped.amount,
                                shippingAddress: mapped.shipping_address,
                                items: mapped.items
                            };
                        } else {
                            const fallback = await fetchRazorpayOrderFallback(orderId);
                            if (fallback && fallback.customerEmail) {
                                shouldSendEmails = true;
                                orderDetails = { ...fallback, razorpayPaymentId: paymentId };
                            }
                        }
                    }
                } else {
                    const fallback = await fetchRazorpayOrderFallback(orderId);
                    if (fallback && fallback.customerEmail) {
                        shouldSendEmails = true;
                        orderDetails = { ...fallback, razorpayPaymentId: paymentId };
                    }
                }
            } catch (dbErr) {
                console.warn('Webhook D1 error, falling back to Razorpay notes:', dbErr);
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
