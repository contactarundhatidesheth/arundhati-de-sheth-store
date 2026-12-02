'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { AdminOrderRecord } from '@/lib/razorpay-orders';

interface OrdersListClientProps {
  orders: AdminOrderRecord[];
  usingRazorpayFallback: boolean;
  updateOrderAction: (formData: FormData) => Promise<{ success: boolean; error?: string }>;
  resendEmailsAction: (orderId: string) => Promise<{ success: boolean; error?: string }>;
}

const PAID_STATUSES = new Set(['Paid', 'Accepted', 'Packaging', 'Shipped', 'Delivered']);

function OrderCard({
  order,
  usingRazorpayFallback,
  updateOrderAction,
  resendEmailsAction,
}: {
  order: AdminOrderRecord;
  usingRazorpayFallback: boolean;
  updateOrderAction: (formData: FormData) => Promise<{ success: boolean; error?: string }>;
  resendEmailsAction: (orderId: string) => Promise<{ success: boolean; error?: string }>;
}) {
  const [isUpdating, startUpdateTransition] = useTransition();
  const [isResending, startResendTransition] = useTransition();
  const [updateMsg, setUpdateMsg] = useState<string>('');
  const [resendMsg, setResendMsg] = useState<string>('');

  const isPositiveStatus = PAID_STATUSES.has(order.status);
  const couponApplied = (order.shipping_address as any)?.coupon_applied;
  const discountAmount = (order.shipping_address as any)?.discount_amount;

  return (
    <div style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px', paddingBottom: '18px', borderBottom: '1px solid #f0f0f0', flexWrap: 'wrap', gap: '20px' }}>
        <div style={{ minWidth: '240px', flex: '1 1 320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, margin: 0 }}>
              Order #{order.id.slice(0, 14)}
            </h3>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: '12px',
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                background: isPositiveStatus ? '#e6f7ed' : '#fef3c7',
                color: isPositiveStatus ? '#166534' : '#92400e',
              }}
            >
              {order.status}
            </span>
          </div>

          <p style={{ fontSize: '0.84rem', color: '#666', margin: '0 0 10px 0' }}>
            Placed on {new Date(order.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '0.86rem', color: '#444' }}>
            <div>Name: <strong style={{ color: '#111' }}>{order.shipping_address?.name || 'N/A'}</strong></div>
            <div>
              Email:{' '}
              {order.user_email && order.user_email !== 'N/A' ? (
                <a href={`mailto:${order.user_email}`} style={{ color: '#0066cc', textDecoration: 'none' }}>{order.user_email}</a>
              ) : (
                'N/A'
              )}
            </div>
            <div>
              Phone:{' '}
              {order.user_phone && order.user_phone !== 'N/A' ? (
                <a href={`tel:${order.user_phone}`} style={{ color: '#0066cc', textDecoration: 'none' }}>{order.user_phone}</a>
              ) : (
                'N/A'
              )}
            </div>
          </div>

          <div style={{ marginTop: '12px', padding: '10px 12px', background: '#f8f8f8', border: '1px dashed #d4d4d4', borderRadius: '6px' }}>
            <p style={{ fontSize: '0.8rem', color: '#555', margin: 0 }}>
              Gateway: <strong>{order.razorpay_order_id?.startsWith('manual_') ? 'Manual Entry' : 'Razorpay Secure'}</strong>
            </p>
            <p style={{ fontSize: '0.78rem', color: '#555', margin: '4px 0 0 0', fontFamily: 'monospace', wordBreak: 'break-all' }}>
              TXN REF: {order.razorpay_order_id}
            </p>
            {order.razorpay_payment_id && (
              <p style={{ fontSize: '0.78rem', color: '#555', margin: '4px 0 0 0', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                PAY ID: {order.razorpay_payment_id}
              </p>
            )}
            {couponApplied && (
              <p style={{ fontSize: '0.78rem', color: '#166534', margin: '4px 0 0 0', fontWeight: 500 }}>
                Coupon: {couponApplied}{discountAmount ? ` (-₹${Number(discountAmount).toLocaleString('en-IN')})` : ''}
              </p>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'flex-end', flex: '1 1 340px', maxWidth: '100%' }}>
          {!usingRazorpayFallback && (
            <form
              action={(formData) => {
                setUpdateMsg('');
                startUpdateTransition(async () => {
                  const res = await updateOrderAction(formData);
                  setUpdateMsg(res.success ? 'Saved!' : res.error || 'Update failed');
                  if (res.success) setTimeout(() => setUpdateMsg(''), 3000);
                });
              }}
              style={{
                display: 'flex',
                gap: '8px',
                alignItems: 'center',
                flexWrap: 'wrap',
                background: '#f7f7f7',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #ececec',
                width: '100%',
                boxSizing: 'border-box',
              }}
            >
              <input type="hidden" name="orderId" value={order.id} />
              <select
                name="status"
                defaultValue={order.status}
                style={{ padding: '7px 10px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.84rem', background: '#fff', flex: '1 1 110px' }}
              >
                <option value="Pending">Pending</option>
                <option value="Attempted">Attempted</option>
                <option value="Paid">Paid</option>
                <option value="Accepted">Accepted</option>
                <option value="Packaging">Packaging</option>
                <option value="Shipped">Shipped</option>
                <option value="Delivered">Delivered</option>
              </select>
              <input
                name="trackingNumber"
                defaultValue={order.shipping_address?.tracking_number || ''}
                placeholder="Docket Tracking Number"
                style={{ padding: '7px 10px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.84rem', flex: '2 1 160px', minWidth: 0 }}
              />
              <button
                type="submit"
                disabled={isUpdating}
                style={{ padding: '7px 16px', background: '#000', color: '#fff', border: 'none', borderRadius: '4px', cursor: isUpdating ? 'wait' : 'pointer', fontSize: '0.84rem', fontWeight: 500, whiteSpace: 'nowrap' }}
              >
                {isUpdating ? 'Saving...' : 'Update'}
              </button>
              {updateMsg && (
                <span style={{ fontSize: '0.78rem', color: updateMsg === 'Saved!' ? '#166534' : '#991b1b', fontWeight: 500 }}>
                  {updateMsg}
                </span>
              )}
            </form>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end', width: '100%' }}>
            {order.status !== 'Pending' && order.status !== 'Attempted' && order.user_email && order.user_email !== 'N/A' && (
              <button
                type="button"
                disabled={isResending}
                onClick={() => {
                  setResendMsg('');
                  startResendTransition(async () => {
                    const res = await resendEmailsAction(order.id);
                    setResendMsg(res.success ? 'Emails dispatched' : res.error || 'Failed');
                    if (res.success) setTimeout(() => setResendMsg(''), 3500);
                  });
                }}
                style={{ padding: '7px 12px', background: '#fff', color: '#111', border: '1px solid #ccc', borderRadius: '4px', cursor: isResending ? 'wait' : 'pointer', fontSize: '0.8rem' }}
              >
                {isResending ? 'Sending...' : 'Resend Order Emails'}
              </button>
            )}
            {resendMsg && <span style={{ fontSize: '0.78rem', color: '#166534' }}>{resendMsg}</span>}
            <p style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>₹{(order.amount || 0).toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
        <div>
          <h4 style={{ fontSize: '0.82rem', fontWeight: 600, margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666' }}>Items</h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {((order.items as any[]) || []).map((item, idx) => (
              <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', gap: '12px' }}>
                <span>{item.quantity}x {item.product?.title || 'Jewellery Piece'}</span>
                <span style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>₹{((item.product?.price || 0) * (item.quantity || 1)).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
        </div>

        <div style={{ borderLeft: '1px solid #f0f0f0', paddingLeft: '20px' }}>
          <h4 style={{ fontSize: '0.82rem', fontWeight: 600, margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666' }}>Shipping Details</h4>
          <p style={{ fontSize: '0.88rem', color: '#444', lineHeight: 1.55, margin: 0 }}>
            {order.shipping_address?.line1}<br />
            {order.shipping_address?.line2 && <>{order.shipping_address.line2}<br /></>}
            {[order.shipping_address?.city, order.shipping_address?.state].filter(Boolean).join(', ')} {order.shipping_address?.zip || order.shipping_address?.postalCode}
            {order.shipping_address?.tracking_number && (
              <>
                <br />
                <span style={{ display: 'inline-block', marginTop: '4px', fontSize: '0.8rem', color: '#111', fontWeight: 500 }}>
                  Tracking: {order.shipping_address.tracking_number}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

export function OrdersListClient({
  orders,
  usingRazorpayFallback,
  updateOrderAction,
  resendEmailsAction,
}: OrdersListClientProps) {
  const [filterTab, setFilterTab] = useState<'ALL' | 'CONFIRMED' | 'PENDING' | 'MANUAL'>('ALL');
  const [search, setSearch] = useState('');

  const summary = useMemo(() => {
    const confirmed = orders.filter(o => PAID_STATUSES.has(o.status));
    const pending = orders.filter(o => !PAID_STATUSES.has(o.status));
    const manual = orders.filter(o => o.razorpay_order_id?.startsWith('manual_'));
    const revenue = confirmed.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    return { total: orders.length, confirmed: confirmed.length, pending: pending.length, manual: manual.length, revenue };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      if (filterTab === 'CONFIRMED' && !PAID_STATUSES.has(o.status)) return false;
      if (filterTab === 'PENDING' && PAID_STATUSES.has(o.status)) return false;
      if (filterTab === 'MANUAL' && !o.razorpay_order_id?.startsWith('manual_')) return false;
      if (!q) return true;
      return (
        (o.id || '').toLowerCase().includes(q) ||
        (o.razorpay_order_id || '').toLowerCase().includes(q) ||
        (o.razorpay_payment_id || '').toLowerCase().includes(q) ||
        (o.user_email || '').toLowerCase().includes(q) ||
        (o.user_phone || '').toLowerCase().includes(q) ||
        (o.shipping_address?.name || '').toLowerCase().includes(q) ||
        (o.shipping_address?.tracking_number || '').toLowerCase().includes(q)
      );
    });
  }, [orders, filterTab, search]);

  return (
    <div>
      {/* Compact Stats Bar */}
      <div className="admin-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          <div style={{ fontSize: '0.75rem', color: '#777', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Paid &amp; Fulfilled</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 400, marginTop: '4px' }}>{summary.confirmed}</div>
        </div>
        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          <div style={{ fontSize: '0.75rem', color: '#777', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Collected Volume</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 400, marginTop: '4px' }}>₹{summary.revenue.toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          <div style={{ fontSize: '0.75rem', color: '#777', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Pending / Attempted</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 400, marginTop: '4px' }}>{summary.pending}</div>
        </div>
        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
          <div style={{ fontSize: '0.75rem', color: '#777', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Records</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 400, marginTop: '4px' }}>{summary.total}</div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {([
            { id: 'ALL', label: `All (${summary.total})` },
            { id: 'CONFIRMED', label: `Confirmed / Paid (${summary.confirmed})` },
            { id: 'PENDING', label: `Pending (${summary.pending})` },
            { id: 'MANUAL', label: `Manual (${summary.manual})` },
          ] as const).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              style={{
                padding: '7px 14px',
                borderRadius: '20px',
                border: filterTab === tab.id ? '1px solid #111' : '1px solid #dcdcdc',
                background: filterTab === tab.id ? '#111' : '#fff',
                color: filterTab === tab.id ? '#fff' : '#444',
                fontSize: '0.82rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer, email, phone, order ID..."
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            border: '1px solid #d4d4d4',
            background: '#fff',
            fontSize: '0.85rem',
            width: '280px',
            maxWidth: '100%',
          }}
        />
      </div>

      {filteredOrders.length === 0 ? (
        <div style={{ padding: '32px', background: '#fff', borderRadius: '8px', border: '1px solid #eaeaea', color: '#666' }}>
          No matching orders found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {filteredOrders.map(order => (
            <OrderCard
              key={order.id}
              order={order}
              usingRazorpayFallback={usingRazorpayFallback}
              updateOrderAction={updateOrderAction}
              resendEmailsAction={resendEmailsAction}
            />
          ))}
        </div>
      )}
    </div>
  );
}
