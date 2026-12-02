import React from 'react';
import Link from 'next/link';
import { readDB } from '@/lib/db';
import { getD1 } from '@/lib/d1';
import { getCachedMediaUrl } from '@/lib/images';
import { fetchRazorpayOrders } from '@/lib/razorpay-orders';

export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  const db = await readDB();

  const totalProducts = db.products.length;
  const totalCatalogues = db.catalogues.length;
  const totalBlogs = db.blogs.length;

  const d1 = await getD1();
  let rawEvents: any[] = [];
  if (d1) {
    try {
      const res = await d1.prepare('SELECT * FROM analytics_events').all();
      rawEvents = res.results || [];
    } catch { }
  }
  const razorpayOrders = await fetchRazorpayOrders(30);
  const events = Array.isArray(rawEvents) ? rawEvents : [];
  const paidOrders = razorpayOrders.filter(o => o.status === 'Paid');
  const eventsError = !d1;

  const analytics = {
    visitors: events.filter(e => e.event_type === 'page_view').length,
    whatsappClicks: events.filter(e => e.event_type === 'whatsapp_click').length,
    productViews: {} as Record<string, number>,
    dailyVisitors: {} as Record<string, number>,
    referrers: {} as Record<string, number>
  };

  events.forEach(e => {
    if (e.event_type === 'product_view' && e.product_id) {
      analytics.productViews[e.product_id] = (analytics.productViews[e.product_id] || 0) + 1;
    }
    if (e.event_type === 'page_view' && e.created_at) {
      const dateObj = new Date(e.created_at);
      if (!isNaN(dateObj.getTime())) {
        const dateStr = dateObj.toISOString().split('T')[0];
        analytics.dailyVisitors[dateStr] = (analytics.dailyVisitors[dateStr] || 0) + 1;
      }

      if (e.source && e.source !== 'Internal') {
        analytics.referrers[e.source] = (analytics.referrers[e.source] || 0) + 1;
      }
    }
  });

  // Calculate Top 3 Products
  const sortedProducts = [...db.products].sort((a, b) => {
    const viewsA = analytics.productViews[a.handle] || 0;
    const viewsB = analytics.productViews[b.handle] || 0;
    return viewsB - viewsA;
  });
  const topProducts = sortedProducts.slice(0, 3);

  // Format daily visitors for chart
  const today = new Date();
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    const dateStr = d.toISOString().split('T')[0];
    return {
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      date: dateStr,
      value: analytics.dailyVisitors[dateStr] || 0
    };
  });

  const maxDaily = Math.max(...last7Days.map(d => d.value), 10);
  const chartPoints = last7Days.map((d, i) => {
    const x = (i / 6) * 1000;
    const y = 250 - ((d.value / maxDaily) * 170); // 80 to 250 range
    return [x, y];
  });

  const pathD = `M 0 250 ` + chartPoints.map(p => `L ${p[0]} ${p[1]}`).join(' ');
  const fillPathD = pathD + ` L 1000 300 L 0 300 Z`;

  // Calculate Traffic Sources percentages
  const ref = analytics.referrers || {};
  const totalRef = Object.values(ref).reduce((sum, v) => sum + v, 0) || 1; // avoid /0

  const getPct = (source: string) => Math.round(((ref[source] || 0) / totalRef) * 100);
  const igPct = getPct('Instagram');
  const googlePct = getPct('Google Search');
  const directPct = getPct('Direct');

  const igEnd = igPct;
  const googleEnd = igPct + googlePct;


  return (
    <div>
      <div className="admin-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', color: '#111', margin: 0 }}>Command Center</h1>
        <span style={{ fontSize: '0.85rem', color: d1 ? '#166534' : '#92400e', background: d1 ? '#dcfce7' : '#fef3c7', padding: '6px 12px', borderRadius: '4px' }}>
          {d1 ? 'Cloudflare D1 + Analytics Active' : 'Snapshot + Razorpay Live Active'}
        </span>
      </div>

      {/* Summary Stats Row */}
      <div className="admin-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px', marginBottom: '40px' }}>

        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h3 style={{ fontSize: '0.8rem', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>
            {eventsError ? 'Paid Orders (Razorpay)' : 'Total Visitors'}
          </h3>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <p className="admin-dashboard-stat-val" style={{ fontSize: '2.5rem', fontWeight: '300', margin: 0, color: '#111' }}>
              {eventsError ? paidOrders.length.toLocaleString() : analytics.visitors.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h3 style={{ fontSize: '0.8rem', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>
            {eventsError ? 'Recent Paid Volume' : 'WhatsApp Inquiries'}
          </h3>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <p className="admin-dashboard-stat-val" style={{ fontSize: '2.5rem', fontWeight: '300', margin: 0, color: '#111' }}>
              {eventsError
                ? `₹${paidOrders.reduce((s, o) => s + o.amount, 0).toLocaleString('en-IN')}`
                : analytics.whatsappClicks.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h3 style={{ fontSize: '0.8rem', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>Active Products</h3>
          <p className="admin-dashboard-stat-val" style={{ fontSize: '2.5rem', fontWeight: '300', margin: 0, color: '#111' }}>{totalProducts}</p>
        </div>

        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h3 style={{ fontSize: '0.8rem', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>Catalogues & Press</h3>
          <p className="admin-dashboard-stat-val" style={{ fontSize: '2.5rem', fontWeight: '300', margin: 0, color: '#111' }}>{totalCatalogues + totalBlogs}</p>
        </div>

      </div>

      <div className="admin-dashboard-chart-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px', marginBottom: '40px' }}>

        {/* Line Chart Section */}
        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '32px', borderRadius: '8px', border: '1px solid #eaeaea', overflow: 'hidden' }}>
          <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-serif)', color: '#111', margin: '0 0 24px 0' }}>Visitor Traffic (7 Days)</h3>

          <div style={{ height: '260px', position: 'relative', width: '100%', borderBottom: '1px solid #eaeaea', borderLeft: '1px solid #eaeaea' }}>
            {/* SVG Line Chart */}
            <svg viewBox="0 0 1000 300" preserveAspectRatio="none" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              <defs>
                <linearGradient id="lineGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="rgba(17,17,17,0.15)" />
                  <stop offset="100%" stopColor="rgba(17,17,17,0)" />
                </linearGradient>
              </defs>
              {/* Grid Lines */}
              {[0, 100, 200].map(y => (
                <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="#f0f0f0" strokeWidth="1" />
              ))}

              {/* Data Path */}
              <path
                d={pathD}
                fill="none"
                stroke="#111"
                strokeWidth="3"
              />

              {/* Fill Area */}
              <path
                d={fillPathD}
                fill="url(#lineGrad)"
              />

              {/* Data Points */}
              {chartPoints.map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r="5" fill="#fff" stroke="#111" strokeWidth="2" />
              ))}
            </svg>

            {/* X-Axis Labels */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', color: '#888', fontSize: '0.75rem', overflowX: 'auto', gap: '4px' }}>
              {last7Days.map((d, i) => <span key={i} style={{ whiteSpace: 'nowrap' }}>{d.label}</span>)}
            </div>
          </div>
        </div>

        {/* Donut Chart Section */}
        <div className="admin-dashboard-card" style={{ background: '#fff', padding: '32px', borderRadius: '8px', border: '1px solid #eaeaea', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-serif)', color: '#111', margin: '0 0 32px 0', width: '100%' }}>Traffic Sources</h3>

          {/* CSS Donut Chart */}
          <div style={{
            width: '180px',
            height: '180px',
            borderRadius: '50%',
            background: `conic-gradient(#111 0% ${igEnd}%, #666 ${igEnd}% ${googleEnd}%, #d4af37 ${googleEnd}% 100%)`,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <div style={{
              width: '116px',
              height: '116px',
              borderRadius: '50%',
              background: '#fff'
            }} />
          </div>

          {/* Legend */}
          <div style={{ width: '100%', marginTop: '36px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: '#333' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '2px', background: '#111', flexShrink: 0 }} />
                <span>Instagram (Direct)</span>
              </div>
              <span style={{ fontWeight: '500' }}>{igPct}%</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: '#333' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '2px', background: '#666', flexShrink: 0 }} />
                <span>Google Search</span>
              </div>
              <span style={{ fontWeight: '500' }}>{googlePct}%</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: '#333' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '2px', background: '#d4af37', flexShrink: 0 }} />
                <span>Direct / Other</span>
              </div>
              <span style={{ fontWeight: '500' }}>{directPct}%</span>
            </div>
          </div>
        </div>

      </div>

      {/* Top Performing Pieces */}
      <div className="admin-dashboard-card" style={{ background: '#fff', padding: '32px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
        <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-serif)', color: '#111', margin: '0 0 24px 0' }}>Top Performing Pieces</h3>

        <div className="admin-table-container">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '520px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #eaeaea', color: '#888', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <th style={{ padding: '0 0 16px 0', fontWeight: '500' }}>Product</th>
                <th style={{ padding: '0 0 16px 0', fontWeight: '500' }}>Collection</th>
                <th style={{ padding: '0 0 16px 0', fontWeight: '500' }}>Page Views</th>
                <th style={{ padding: '0 0 16px 0', fontWeight: '500', textAlign: 'right' }}>WhatsApp Inquiries</th>
              </tr>
            </thead>
            <tbody>
              {topProducts.map((p, idx) => (
                <tr key={p.id} style={{ borderBottom: '1px solid #eaeaea' }}>
                  <td style={{ padding: '16px 0', display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <img src={getCachedMediaUrl(p.images?.[0]) || '/placeholder.png'} alt={p.title} style={{ width: '44px', height: '44px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0 }} />
                    <span style={{ fontWeight: '500', color: '#111' }}>{p.title}</span>
                  </td>
                  <td style={{ padding: '16px 0', color: '#666', fontSize: '0.9rem' }}>{p.collection}</td>
                  <td style={{ padding: '16px 0', color: '#666', fontSize: '0.9rem' }}>{analytics.productViews[p.handle] || 0}</td>
                  <td style={{ padding: '16px 0', color: '#111', fontSize: '0.9rem', textAlign: 'right', fontWeight: '500' }}>-</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: '24px', textAlign: 'center' }}>
          <Link href="/admin/products" style={{ fontSize: '0.85rem', color: '#0066cc', textDecoration: 'underline' }}>View Full Inventory</Link>
        </div>
      </div>

    </div>
  );
}
