import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminSidebar } from './AdminSidebar';
import { isDatabaseBound } from '@/lib/razorpay-orders';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = cookies();
  const token = cookieStore.get('admin_session_token')?.value;

  if (token !== 'true') {
    redirect('/admin/login');
  }

  const dbStatus = await isDatabaseBound();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f5f5f5', color: '#111' }}>
      <AdminSidebar />
      <main className="admin-main-content">
        {!dbStatus.connected && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #f59e0b',
              color: '#92400e',
              padding: '12px 16px',
              borderRadius: '6px',
              marginBottom: '24px',
              fontSize: '0.88rem',
              lineHeight: 1.5,
            }}
          >
            <strong>Cloudflare D1 Binding Pending:</strong> Viewing bundled CMS snapshot and live Razorpay orders.
            Bind the <code>DB</code> D1 database in Cloudflare Worker settings to enable full admin edits and saving.
          </div>
        )}
        {children}
      </main>
      <style>{`
        .admin-main-content {
          flex: 1;
          padding: 48px;
          min-width: 0;
          overflow-x: hidden;
          width: 100%;
          box-sizing: border-box;
        }
        .admin-main-content input:not([type="checkbox"]):not([type="radio"]),
        .admin-main-content select,
        .admin-main-content textarea {
          box-sizing: border-box;
          max-width: 100%;
        }
        .admin-form-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .admin-form-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 900px) {
          .admin-main-content {
            padding: 72px 14px 40px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .admin-dashboard-chart-grid {
            grid-template-columns: 1fr !important;
            gap: 20px !important;
          }
          .admin-dashboard-card {
            padding: 20px 16px !important;
          }
          .admin-dashboard-stat-val {
            font-size: 2rem !important;
          }
          .admin-page-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 12px !important;
            margin-bottom: 20px !important;
          }
          .admin-page-header h1 {
            font-size: 1.5rem !important;
            line-height: 1.2 !important;
          }
          .admin-card-container {
            padding: 16px 12px !important;
          }
          .admin-table-container {
            width: 100% !important;
            max-width: 100% !important;
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch !important;
            border-radius: 8px !important;
            margin-bottom: 20px !important;
            box-sizing: border-box !important;
          }
          .admin-table-container table {
            min-width: 580px !important;
          }
          .admin-form-grid-2, .admin-form-grid-3 {
            grid-template-columns: 1fr !important;
            gap: 14px !important;
          }
          .admin-action-row {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .admin-action-row > * {
            width: 100% !important;
            text-align: center !important;
          }
        }

        @media (max-width: 420px) {
          .admin-main-content {
            padding: 68px 10px 30px !important;
          }
          .admin-page-header h1 {
            font-size: 1.3rem !important;
          }
          .admin-dashboard-card {
            padding: 16px 12px !important;
          }
          .admin-dashboard-stat-val {
            font-size: 1.7rem !important;
          }
          input, select, textarea, button {
            font-size: 14px !important;
          }
          .admin-stats-grid {
            grid-template-columns: 1fr !important;
            gap: 12px !important;
          }
        }
      `}</style>
    </div>
  );
}
