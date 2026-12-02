import React from 'react';
import { getD1, requireD1, mapOrderRow, generateId } from '@/lib/d1';
import { revalidatePath } from 'next/cache';
import { sendOrderTrackingEmail, sendOrderConfirmation, sendAdminOrderAlert } from '@/lib/email';
import { fetchRazorpayOrders, AdminOrderRecord } from '@/lib/razorpay-orders';

export const dynamic = 'force-dynamic';

export default async function OrdersAdminPage() {
  const d1 = await getD1();

  let usingRazorpayFallback = false;
  let orders: AdminOrderRecord[] = [];

  if (!d1) {
    usingRazorpayFallback = true;
    orders = await fetchRazorpayOrders(50);
  } else {
    const res = await d1.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    const d1Orders = (res.results || []).map((row: any) => ({ ...mapOrderRow(row), source: 'd1' as const }));

    if (d1Orders.length === 0) {
      // Seed historical Razorpay orders once into D1 so all past orders can also be updated/tracked cleanly
      const rzpOrders = await fetchRazorpayOrders(50);
      if (rzpOrders.length > 0) {
        try {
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
          const syncedRes = await d1.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
          orders = (syncedRes.results || []).map((row: any) => ({ ...mapOrderRow(row), source: 'd1' as const }));
        } catch {
          orders = rzpOrders;
          usingRazorpayFallback = true;
        }
      }
    } else {
      orders = d1Orders;
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', margin: 0 }}>Orders</h1>
        {usingRazorpayFallback && (
          <span style={{ fontSize: '0.82rem', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '6px 12px', borderRadius: '4px' }}>
            Live Synced from Razorpay API
          </span>
        )}
      </div>

      {!usingRazorpayFallback && (
        <details style={{ marginBottom: '32px', background: '#fff', padding: '16px 24px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '1.05rem', color: '#111' }}>
            + Add Manual Order
          </summary>
          <form action={async (formData) => {
            "use server";
            const db = await requireD1();
            const now = new Date().toISOString();
            const amount = parseInt(formData.get('amount') as string, 10) || 0;
            const manualOrderId = `manual_${Date.now()}`;

            const shippingAddress = {
              name: formData.get('name'),
              line1: formData.get('line1'),
              city: formData.get('city'),
              state: formData.get('state'),
              zip: formData.get('zip'),
              tracking_number: null
            };
            const items = [{
              product: { id: "manual_item", title: formData.get('productTitle'), price: amount, images: ["/brand/logo-black.png"] },
              quantity: parseInt(formData.get('quantity') as string, 10) || 1
            }];

            await db
              .prepare(
                `INSERT INTO orders (id, user_id, user_email, user_phone, razorpay_order_id, amount, status, shipping_address, items, created_at)
                 VALUES (?, NULL, ?, ?, ?, ?, 'Accepted', ?, ?, ?)`
              )
              .bind(
                generateId('ord_'),
                formData.get('email') as string,
                formData.get('phone') as string,
                manualOrderId,
                amount,
                JSON.stringify(shippingAddress),
                JSON.stringify(items),
                now
              )
              .run();

            revalidatePath('/admin/orders');
          }} style={{ marginTop: '24px' }}>
            <div className="admin-form-grid-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <input name="name" placeholder="Guest Full Name" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <input name="email" type="email" placeholder="Guest Email" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <input name="phone" placeholder="Guest Phone" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <input name="line1" placeholder="Delivery Address Line 1" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <input name="city" placeholder="City" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <input name="state" placeholder="State/Province" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
                <input name="zip" placeholder="Postal Code" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              </div>

              <div style={{ gridColumn: '1 / -1', borderTop: '1px solid #eaeaea', margin: '16px 0', paddingTop: '16px' }} />

              <input name="productTitle" placeholder="Detailed Item Name" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <input name="quantity" type="number" defaultValue={1} min={1} required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
                <input name="amount" type="number" placeholder="Total Cost (INR)" required style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px' }} />
              </div>
            </div>
            <button type="submit" style={{ marginTop: '24px', width: '100%', padding: '16px', background: '#000', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Create & Inject Manual Order</button>
          </form>
        </details>
      )}

      {(!orders || orders.length === 0) ? (
        <div style={{ padding: '32px', background: '#fff', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          No orders found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {orders.map((order) => (
            <div key={order.id} style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #f0f0f0', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '4px' }}>
                    Order #{order.id.slice(0, 14)}
                    <span
                      style={{
                        marginLeft: '10px',
                        padding: '3px 8px',
                        borderRadius: '10px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        background: order.status === 'Paid' || order.status === 'Accepted' || order.status === 'Delivered' ? '#e6f7ed' : '#fef3c7',
                        color: order.status === 'Paid' || order.status === 'Accepted' || order.status === 'Delivered' ? '#166534' : '#92400e',
                      }}
                    >
                      {order.status}
                    </span>
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: '#666' }}>Placed on {new Date(order.created_at).toLocaleString()}</p>
                  <p style={{ fontSize: '0.85rem', color: '#666', marginTop: '4px' }}>Name: <strong>{order.shipping_address?.name || 'N/A'}</strong></p>
                  <p style={{ fontSize: '0.85rem', color: '#666' }}>Email: {order.user_email}</p>
                  <p style={{ fontSize: '0.85rem', color: '#666' }}>Phone: {order.user_phone}</p>
                  <div style={{ marginTop: '12px', padding: '12px', background: '#f8f8f8', border: '1px dashed #d0d0d0', borderRadius: '4px' }}>
                    <p style={{ fontSize: '0.8rem', color: '#555', margin: 0 }}>Gateway: <strong>{order.razorpay_order_id?.startsWith('manual_') ? 'Manual Entry' : 'Razorpay Secure'}</strong></p>
                    <p style={{ fontSize: '0.8rem', color: '#555', margin: '4px 0 0 0', fontFamily: 'monospace' }}>TXN REF: {order.razorpay_order_id}</p>
                    {order.razorpay_payment_id && (
                      <p style={{ fontSize: '0.8rem', color: '#555', margin: '4px 0 0 0', fontFamily: 'monospace' }}>PAY ID: {order.razorpay_payment_id}</p>
                    )}
                  </div>
                </div>
                <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'flex-end' }}>
                  {!usingRazorpayFallback && (
                    <form action={async (formData) => {
                      "use server";
                      const db = await requireD1();
                      const newStatus = formData.get('status') as string;
                      const trackingNumber = formData.get('trackingNumber') as string;
                      const updatedShipping = { ...order.shipping_address, tracking_number: trackingNumber || null };

                      await db
                        .prepare('UPDATE orders SET status = ?, shipping_address = ? WHERE id = ?')
                        .bind(newStatus, JSON.stringify(updatedShipping), order.id)
                        .run();

                      const wasShipped = order.status === 'Shipped';
                      const oldTracking = order.shipping_address?.tracking_number;
                      if (newStatus === 'Shipped' && trackingNumber && (!wasShipped || trackingNumber !== oldTracking)) {
                        await sendOrderTrackingEmail(
                          order.user_email,
                          order.shipping_address?.name || 'Valued Client',
                          order.id,
                          trackingNumber
                        );
                      }

                      revalidatePath('/admin/orders');
                    }} style={{ display: 'flex', gap: '8px', alignItems: 'center', background: '#f5f5f5', padding: '12px', borderRadius: '8px' }}>
                      <select name="status" defaultValue={order.status} style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem' }}>
                        <option value="Pending">Pending</option>
                        <option value="Paid">Paid</option>
                        <option value="Accepted">Accepted</option>
                        <option value="Packaging">Packaging</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Delivered">Delivered</option>
                      </select>
                      <input name="trackingNumber" defaultValue={order.shipping_address?.tracking_number || ''} placeholder="Docket Tracking Number" style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem', width: '200px' }} />
                      <button type="submit" style={{ padding: '6px 16px', background: '#000', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem' }}>Update</button>
                    </form>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {order.status !== 'Pending' && order.status !== 'Attempted' && order.user_email && order.user_email !== 'N/A' && (
                      <form action={async () => {
                        "use server";
                        const details = {
                          orderId: order.id,
                          razorpayOrderId: order.razorpay_order_id,
                          razorpayPaymentId: order.razorpay_payment_id || undefined,
                          customerEmail: order.user_email,
                          customerPhone: order.user_phone,
                          customerName: order.shipping_address?.name || '',
                          amount: order.amount,
                          shippingAddress: order.shipping_address,
                          items: order.items
                        };
                        await Promise.allSettled([
                          sendOrderConfirmation(details),
                          sendAdminOrderAlert(details)
                        ]);
                        revalidatePath('/admin/orders');
                      }}>
                        <button type="submit" style={{ padding: '6px 12px', background: '#fff', color: '#111', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>
                          Resend Order Emails
                        </button>
                      </form>
                    )}
                    <p style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0 }}>₹{(order.amount || 0).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Items</h4>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {((order.items as any[]) || []).map((item, idx) => (
                    <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                      <span>{item.quantity}x {item.product?.title || 'Jewellery Piece'}</span>
                      <span>₹{((item.product?.price || 0) * (item.quantity || 1)).toLocaleString('en-IN')}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #f0f0f0' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Shipping Details</h4>
                <p style={{ fontSize: '0.9rem', color: '#444', lineHeight: 1.5 }}>
                  {order.shipping_address?.line1}<br />
                  {order.shipping_address?.line2 && <>{order.shipping_address.line2}<br /></>}
                  {[order.shipping_address?.city, order.shipping_address?.state].filter(Boolean).join(', ')} {order.shipping_address?.zip || order.shipping_address?.postalCode}<br />
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
