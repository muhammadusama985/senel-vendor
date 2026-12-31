import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';

export const Notifications: React.FC = () => {
  const navigate = useNavigate();
  const { colors } = useTheme();
  const { language, t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const response = await api.get('/notifications/me');
      const next = Array.isArray(response.data.items) ? response.data.items : [];
      setItems(next);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [language]);

  const getTargetRoute = (item: any): string | null => {
    const type = String(item?.type || '').toLowerCase();
    const data = item?.data || {};
    if (data.vendorOrderId) return `/orders/${data.vendorOrderId}`;
    if (data.orderId) return '/orders';
    if (data.offerId || data.bulkOfferId) return `/negotiations/offers/${data.offerId || data.bulkOfferId}`;
    if (data.rfqId || data.customProductionId) return `/negotiations/custom-production/${data.rfqId || data.customProductionId}`;
    if (data.payoutId) return `/wallet/payouts/${data.payoutId}`;
    if (data.productId) return `/products/${data.productId}`;
    if (data.ticketId) return `/support/${data.ticketId}`;
    if (data.disputeId) return `/support/disputes/${data.disputeId}`;
    if (type.includes('order')) return '/orders';
    if (type.includes('payout') || type.includes('wallet')) return '/wallet/payouts';
    if (type.includes('product') || type.includes('stock')) return '/products';
    if (type.includes('offer')) return '/negotiations/offers';
    if (type.includes('custom') || type.includes('rfq') || type.includes('production')) return '/negotiations/custom-production';
    if (type.includes('vendor_review')) return '/store';
    return null;
  };

  // Click a card -> mark it read and open the related page when available.
  const openNotification = async (item: any) => {
    try {
      if (!item.isRead) {
        await api.post(`/notifications/${item._id}/read`);
        setItems((current) =>
          current.map((entry) => (entry._id === item._id ? { ...entry, isRead: true } : entry))
        );
      }
    } catch {
      /* ignore */
    }
    const target = getTargetRoute(item);
    if (target) navigate(target);
  };

  return (
    <div style={{ backgroundColor: colors.primary, minHeight: '100vh', color: colors.text, padding: '2rem', borderRadius: '16px' }}>
      {/* Notification popup alert is rendered globally by the Header. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{t('notificationsTitle', 'Notifications')}</h1>
          <p style={{ color: colors.textMuted }}>{t('notificationsSubtitle', 'Order, payout, and low-stock updates for your store.')}</p>
        </div>
        <button
          className="vendor-gradient-button"
          style={{ padding: '0.75rem 1rem', borderRadius: '12px', cursor: 'pointer', fontWeight: 700 }}
          onClick={async () => {
            await api.post('/notifications/read-all');
            setItems((current) => current.map((item) => ({ ...item, isRead: true })));
          }}
        >
          {t('markAllRead', 'Mark All Read')}
        </button>
      </div>

      {loading ? (
        <div className="loading-spinner" style={{ width: '40px', height: '40px' }} />
      ) : items.length === 0 ? (
        <div style={{ padding: '1.25rem', backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, borderRadius: '12px' }}>
          {t('notificationsEmpty', 'No notifications found.')}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {items.map((item) => (
            <div
              key={item._id}
              role="button"
              tabIndex={0}
              onClick={() => openNotification(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openNotification(item);
                }
              }}
              style={{
                backgroundColor: colors.cardBg,
                border: `1px solid ${colors.border}`,
                borderRadius: '14px',
                padding: '1.25rem',
                opacity: item.isRead ? 0.78 : 1,
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '0.5rem' }}>
                <strong>{item.title}</strong>
                {!item.isRead && (
                  <button
                    className="vendor-gradient-button"
                    style={{ padding: '0.45rem 0.8rem', borderRadius: '10px', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      openNotification(item);
                    }}
                  >
                    {t('read', 'Read')}
                  </button>
                )}
              </div>
              <p style={{ color: colors.textMuted, lineHeight: 1.6 }}>{item.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
