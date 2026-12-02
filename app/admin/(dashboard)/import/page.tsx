'use client';

import React, { useState } from 'react';
import Link from 'next/link';

const SQL_QUERY = `SELECT json_build_object(
  'orders', (SELECT coalesce(json_agg(t), '[]'::json) FROM orders t),
  'contact_inquiries', (SELECT coalesce(json_agg(t), '[]'::json) FROM contact_inquiries t),
  'newsletter_subscribers', (SELECT coalesce(json_agg(t), '[]'::json) FROM newsletter_subscribers t),
  'abandoned_carts', (SELECT coalesce(json_agg(t), '[]'::json) FROM abandoned_carts t),
  'analytics_events', (SELECT coalesce(json_agg(t), '[]'::json) FROM analytics_events t),
  'page_sections', (SELECT coalesce(json_agg(t), '[]'::json) FROM page_sections t WHERE id NOT LIKE 'azure_%'),
  'youtube_videos', (SELECT coalesce(json_agg(t), '[]'::json) FROM youtube_videos t)
) AS export;`;

export default function AdminImportPage() {
  const [jsonText, setJsonText] = useState('');
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const runAction = async (mode: 'razorpay' | 'supabase_auto' | 'json') => {
    setLoading(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/import-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, payload: mode === 'json' ? jsonText : undefined }),
      });
      const data: any = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || `Request failed (${res.status})`);
      } else {
        setStatus(`Success! Imported: ${JSON.stringify(data.counts || { synced: data.synced })}`);
        if (mode === 'json') setJsonText('');
      }
    } catch (err: any) {
      setError(err?.message || 'Unexpected error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', paddingBottom: '60px' }}>
      <div className="admin-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', margin: 0 }}>Data Sync & Supabase Recovery</h1>
        <Link href="/admin/orders" style={{ color: '#555', textDecoration: 'underline', fontSize: '0.9rem' }}>&larr; Back to Orders</Link>
      </div>

      {status && (
        <div style={{ padding: '14px 18px', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', borderRadius: '6px', marginBottom: '20px', fontSize: '0.9rem' }}>
          {status}
        </div>
      )}
      {error && (
        <div style={{ padding: '14px 18px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: '6px', marginBottom: '20px', fontSize: '0.9rem' }}>
          {error}
        </div>
      )}

      <div style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', marginBottom: '24px' }}>
        <h2 style={{ fontSize: '1.2rem', marginTop: 0, marginBottom: '8px' }}>1. Sync All Historical Razorpay Orders</h2>
        <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '16px' }}>
          Pulls all available orders and customer payment records directly from Razorpay API into Cloudflare D1 without overwriting existing tracking or status edits.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => runAction('razorpay')}
          style={{ background: '#111', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '4px', cursor: loading ? 'wait' : 'pointer', fontSize: '0.88rem' }}
        >
          Sync All Razorpay Orders Now
        </button>
      </div>

      <div style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea', marginBottom: '24px' }}>
        <h2 style={{ fontSize: '1.2rem', marginTop: 0, marginBottom: '8px' }}>2. Auto-Pull From Supabase (When Unblocked)</h2>
        <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '16px' }}>
          Click below to attempt pulling remaining Supabase tables directly if Supabase billing/monthly quota has reset or been lifted.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => runAction('supabase_auto')}
          style={{ background: '#fff', color: '#111', border: '1px solid #ccc', padding: '10px 20px', borderRadius: '4px', cursor: loading ? 'wait' : 'pointer', fontSize: '0.88rem' }}
        >
          Attempt Direct Supabase Pull
        </button>
      </div>

      <div style={{ background: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #eaeaea' }}>
        <h2 style={{ fontSize: '1.2rem', marginTop: 0, marginBottom: '8px' }}>3. Import From Supabase SQL Editor Export (Works During 402)</h2>
        <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '12px' }}>
          Run this query in <strong>Supabase Dashboard &rarr; SQL Editor</strong>, copy the JSON result, and paste it below to import all past orders (with full item lists, addresses &amp; tracking), inquiries, newsletter emails, coupons, and analytics into Cloudflare D1:
        </p>
        <pre style={{ background: '#f8f8f8', border: '1px solid #e5e5e5', padding: '12px', borderRadius: '6px', fontSize: '0.78rem', overflowX: 'auto', marginBottom: '16px' }}>
          {SQL_QUERY}
        </pre>
        <textarea
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          rows={8}
          placeholder='Paste exported JSON object here (e.g. {"orders": [...], "contact_inquiries": [...]})'
          style={{ width: '100%', padding: '12px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'monospace', fontSize: '0.82rem', boxSizing: 'border-box', marginBottom: '12px' }}
        />
        <button
          type="button"
          disabled={loading || !jsonText.trim()}
          onClick={() => runAction('json')}
          style={{ background: '#111', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '4px', cursor: loading ? 'wait' : 'pointer', fontSize: '0.88rem', opacity: !jsonText.trim() ? 0.6 : 1 }}
        >
          Import JSON Into Cloudflare D1
        </button>
      </div>
    </div>
  );
}
