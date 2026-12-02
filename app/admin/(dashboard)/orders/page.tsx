import React from 'react';
import { getD1, requireD1, mapOrderRow, generateId } from '@/lib/d1';
import { revalidatePath } from 'next/cache';
import { sendOrderTrackingEmail, sendOrderConfirmation, sendAdminOrderAlert } from '@/lib/email';
import { fetchRazorpayOrders, syncRazorpayOrdersToD1, AdminOrderRecord } from '@/lib/razorpay-orders';
import { OrdersListClient } from './OrdersListClient';

export const dynamic = 'force-dynamic';

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #d4d4d4',
  borderRadius: '6px',
  fontSize: '0.9rem',
  background: '#fff',
  boxSizing: 'border-box',
  minWidth: 0,
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 500,
  color: '#444',
  marginBottom: '6px',
};

export default async function OrdersAdminPage() {
  const d1 = await getD1();

  let usingRazorpayFallback = false;
  let orders: AdminOrderRecord[] = [];

  if (!d1) {
    usingRazorpayFallback = true;
    orders = await fetchRazorpayOrders(500);
  } else {
    const initialRes = await d1.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    const initialOrders = (initialRes.results || []).map((row: any) => ({ ...mapOrderRow(row), source: 'd1' as const }));

    if (initialOrders.length === 0) {
      try {
        await syncRazorpayOrdersToD1();
        const syncedRes = await d1.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
        orders = (syncedRes.results || []).map((row: any) => ({ ...mapOrderRow(row), source: 'd1' as const }));
      } catch {
        orders = initialOrders;
      }
    } else {
      orders = initialOrders;
    }
  }

  async function createManualOrderAction(formData: FormData) {
    "use server";
    const db = await requireD1();
    const now = new Date().toISOString();
    const quantity = Math.max(1, parseInt(formData.get('quantity') as string, 10) || 1);
    const amount = Math.max(0, parseInt(formData.get('amount') as string, 10) || 0);
    const status = (formData.get('status') as string) || 'Accepted';
    const manualOrderId = `manual_${Date.now()}`;

    const shippingAddress = {
      name: (formData.get('name') as string || '').trim(),
      line1: (formData.get('line1') as string || '').trim(),
      line2: (formData.get('line2') as string || '').trim(),
      city: (formData.get('city') as string || '').trim(),
      state: (formData.get('state') as string || '').trim(),
      zip: (formData.get('zip') as string || '').trim(),
      tracking_number: null,
    };

    const unitPrice = quantity > 0 ? Math.round(amount / quantity) : amount;
    const items = [
      {
        product: {
          id: 'manual_item',
          title: (formData.get('productTitle') as string || 'Custom Order').trim(),
          price: unitPrice,
          images: ['/media/brand/logo-black.png'],
        },
        quantity,
      },
    ];

    await db
      .prepare(
        `INSERT INTO orders (id, user_id, user_email, user_phone, razorpay_order_id, amount, status, shipping_address, items, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId('ord_'),
        (formData.get('email') as string || '').trim(),
        (formData.get('phone') as string || '').trim(),
        manualOrderId,
        amount,
        status,
        JSON.stringify(shippingAddress),
        JSON.stringify(items),
        now
      )
      .run();

    revalidatePath('/admin/orders');
  }

  async function updateOrderStatusAction(formData: FormData) {
    "use server";
    try {
      const db = await requireD1();
      const orderId = formData.get('orderId') as string;
      const newStatus = formData.get('status') as string;
      const trackingNumber = (formData.get('trackingNumber') as string || '').trim();

      const existingRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
      if (!existingRow) {
        return { success: false, error: 'Order not found' };
      }

      const existing = mapOrderRow(existingRow);
      const updatedShipping = { ...existing.shipping_address, tracking_number: trackingNumber || null };

      await db
        .prepare('UPDATE orders SET status = ?, shipping_address = ? WHERE id = ?')
        .bind(newStatus, JSON.stringify(updatedShipping), orderId)
        .run();

      const wasShipped = existing.status === 'Shipped';
      const oldTracking = existing.shipping_address?.tracking_number;
      if (newStatus === 'Shipped' && trackingNumber && (!wasShipped || trackingNumber !== oldTracking)) {
        await sendOrderTrackingEmail(
          existing.user_email,
          existing.shipping_address?.name || 'Valued Client',
          existing.id,
          trackingNumber
        );
      }

      revalidatePath('/admin/orders');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Update failed' };
    }
  }

  async function resendOrderEmailsAction(orderId: string) {
    "use server";
    try {
      const db = await requireD1();
      const existingRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
      if (!existingRow) {
        return { success: false, error: 'Order not found' };
      }
      const order = mapOrderRow(existingRow);
      const details = {
        orderId: order.id,
        razorpayOrderId: order.razorpay_order_id,
        razorpayPaymentId: order.razorpay_payment_id || undefined,
        customerEmail: order.user_email,
        customerPhone: order.user_phone,
        customerName: order.shipping_address?.name || '',
        amount: order.amount,
        shippingAddress: order.shipping_address,
        items: order.items,
      };
      await Promise.allSettled([
        sendOrderConfirmation(details),
        sendAdminOrderAlert(details),
      ]);
      revalidatePath('/admin/orders');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Email dispatch failed' };
    }
  }

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', paddingBottom: '48px' }}>
      <div className="admin-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', margin: 0 }}>Orders</h1>
      </div>

      {!usingRazorpayFallback && (
        <details style={{ marginBottom: '28px', background: '#fff', padding: '20px 24px', borderRadius: '8px', border: '1px solid #eaeaea', boxSizing: 'border-box' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '1rem', color: '#111', userSelect: 'none' }}>
            + Add Manual Order
          </summary>

          <form action={createManualOrderAction} style={{ marginTop: '24px' }}>
            <div style={{ marginBottom: '20px' }}>
              <h3 style={{ fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', margin: '0 0 14px 0' }}>
                Customer &amp; Shipping Details
              </h3>
              <div className="admin-form-grid-2">
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Guest Full Name *</label>
                  <input name="name" placeholder="e.g. Ananya Sharma" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Guest Email *</label>
                  <input name="email" type="email" placeholder="e.g. client@example.com" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Guest Phone *</label>
                  <input name="phone" placeholder="e.g. +91 98200 00000" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Delivery Address Line 1 *</label>
                  <input name="line1" placeholder="Building / Street" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Address Line 2 (Optional)</label>
                  <input name="line2" placeholder="Apartment, Landmark" style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>City *</label>
                  <input name="city" placeholder="e.g. Mumbai" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>State / Province *</label>
                  <input name="state" placeholder="e.g. Maharashtra" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Postal Code *</label>
                  <input name="zip" placeholder="e.g. 400001" required style={inputStyle} />
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #eaeaea', paddingTop: '20px', marginBottom: '22px' }}>
              <h3 style={{ fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', margin: '0 0 14px 0' }}>
                Order Item &amp; Billing
              </h3>
              <div className="admin-form-grid-2">
                <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                  <label style={labelStyle}>Detailed Item Name *</label>
                  <input name="productTitle" placeholder="e.g. 18K Gold Lapis Lazuli Huggy Hoops" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Quantity *</label>
                  <input name="quantity" type="number" defaultValue={1} min={1} required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Total Order Amount (INR ₹) *</label>
                  <input name="amount" type="number" min={0} placeholder="e.g. 45000" required style={inputStyle} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={labelStyle}>Initial Status</label>
                  <select name="status" defaultValue="Accepted" style={inputStyle}>
                    <option value="Accepted">Accepted</option>
                    <option value="Paid">Paid</option>
                    <option value="Packaging">Packaging</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              style={{
                width: '100%',
                padding: '14px 20px',
                background: '#000',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: 500,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              Create Manual Order
            </button>
          </form>
        </details>
      )}

      <OrdersListClient
        orders={orders}
        usingRazorpayFallback={usingRazorpayFallback}
        updateOrderAction={updateOrderStatusAction}
        resendEmailsAction={resendOrderEmailsAction}
      />
    </div>
  );
}
