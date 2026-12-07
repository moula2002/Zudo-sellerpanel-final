import { useEffect, useState, useMemo } from 'react';
import api, { getImageUrl } from '../utils/api';
import {
  RotateCcw,
  ShieldCheck,
  Package,
  CheckCircle,
  AlertCircle,
  User,
  Phone,
  MapPin,
  Search,
  RefreshCw,
  Copy,
  Check
} from 'lucide-react';
import Layout from '../components/Layout';
import { formatOrderNumber } from '../utils/orderFormat';

const formatDate = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const getOrderDisplayId = (order) => {
  if (order?.orderNumber !== undefined && order?.orderNumber !== null && String(order.orderNumber).trim()) {
    return formatOrderNumber(order);
  }
  if (order?.orderRef) return String(order.orderRef);
  return order?._id ? `#${String(order._id).slice(-6).toUpperCase()}` : 'N/A';
};

const getReturnDisplayId = (order) => {
  const base = order?._id ? String(order._id).slice(-6).toUpperCase() : '000000';
  return `RET-${base}`;
};

const getCustomerAddress = (shippingAddress = {}) => [
  shippingAddress.address,
  shippingAddress.city,
  shippingAddress.state,
  shippingAddress.pincode
].filter(Boolean).join(', ');

export default function ReturnOtpVerification() {
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'pending' | 'completed'
  const [searchQuery, setSearchQuery] = useState('');

  const [copiedId, setCopiedId] = useState(null);

  const fetchReturns = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const { data } = await api.get('/sellers/returns');
      setReturns(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch returns for OTP verification:', err);
      setError(err.response?.data?.message || 'Failed to load return requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchReturns();
  }, []);

  const isCompletedReturn = (order) => {
    if (order?.sellerReturnPickup?.status === 'Returned to Seller') return true;
    const items = Array.isArray(order?.items) ? order.items : [];
    return items.length > 0 && items.every(item => item.returnStatus === 'Returned to Seller');
  };

  const isPendingOtpReturn = (order) => {
    if (isCompletedReturn(order)) return false;
    const items = Array.isArray(order?.items) ? order.items : [];
    return items.some(item => item.returnStatus === 'Picked Up from Customer') ||
      order?.sellerReturnPickup?.status === 'Pending';
  };

  const summary = useMemo(() => {
    const total = returns.length;
    const pending = returns.filter(isPendingOtpReturn).length;
    const completed = returns.filter(isCompletedReturn).length;
    return { total, pending, completed };
  }, [returns]);

  const filteredReturns = useMemo(() => {
    return returns.filter(order => {
      if (filterTab === 'pending' && !isPendingOtpReturn(order)) return false;
      if (filterTab === 'completed' && !isCompletedReturn(order)) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;

      const returnId = getReturnDisplayId(order).toLowerCase();
      const orderId = getOrderDisplayId(order).toLowerCase();
      const customerName = (order.shippingAddress?.name || order.userId?.name || '').toLowerCase();
      const productNames = (order.items || []).map(i => (i.name || '').toLowerCase()).join(' ');

      return (
        returnId.includes(q) ||
        orderId.includes(q) ||
        customerName.includes(q) ||
        productNames.includes(q)
      );
    });
  }, [returns, filterTab, searchQuery]);

  const handleCopyOtp = (orderId, otp) => {
    if (!otp) return;
    navigator.clipboard.writeText(String(otp));
    setCopiedId(orderId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldCheck size={28} color="#6366f1" />
            Return OTP Verification
          </h1>
          <p style={{ color: 'var(--text-dim)', marginTop: '4px' }}>
            Share the Return Verification Code with the delivery partner when they hand over the returned product.
          </p>
        </div>

        <button
          onClick={() => fetchReturns(true)}
          disabled={refreshing}
          className="btn-secondary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '12px',
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Dynamic Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div className="glass-card" style={{ padding: '20px', borderRadius: '18px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Total Returns</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)', marginTop: '6px' }}>{summary.total}</div>
        </div>
        <div className="glass-card" style={{ padding: '20px', borderRadius: '18px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>Pending OTP Verification</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: '#f59e0b', marginTop: '6px' }}>{summary.pending}</div>
        </div>
        <div className="glass-card" style={{ padding: '20px', borderRadius: '18px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>Completed Returns</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: '#10b981', marginTop: '6px' }}>{summary.completed}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="glass-card" style={{ padding: '16px 20px', borderRadius: '18px', marginBottom: '24px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'All Returns' },
            { id: 'pending', label: 'Pending OTP' },
            { id: 'completed', label: 'Completed Returns' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterTab(tab.id)}
              style={{
                padding: '8px 16px',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: filterTab === tab.id ? 'var(--primary, #6366f1)' : 'transparent',
                color: filterTab === tab.id ? '#fff' : 'var(--text-dim)',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: '260px', flex: '1 1 260px', maxWidth: '380px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="text"
            className="input-field"
            placeholder="Search Return ID, Order ID, Customer, Product..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '38px', width: '100%' }}
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-card" style={{ padding: '22px', borderRadius: '20px', opacity: 0.6 }}>
              <div style={{ height: '18px', width: '40%', background: 'rgba(255,255,255,0.08)', borderRadius: '6px', marginBottom: '14px' }} />
              <div style={{ height: '14px', width: '70%', background: 'rgba(255,255,255,0.06)', borderRadius: '6px', marginBottom: '10px' }} />
              <div style={{ height: '14px', width: '55%', background: 'rgba(255,255,255,0.05)', borderRadius: '6px' }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="glass-card" style={{ padding: '32px', textAlign: 'center', borderRadius: '20px', color: '#ef4444' }}>
          <AlertCircle size={28} style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 600, marginBottom: '14px' }}>{error}</div>
          <button
            type="button"
            onClick={() => fetchReturns(false)}
            className="btn-primary"
            style={{ width: 'auto', padding: '10px 20px', display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
          >
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredReturns.length === 0 ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center', borderRadius: '20px', color: 'var(--text-dim)' }}>
          <RotateCcw size={32} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
          <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)' }}>No return records found</div>
          <div style={{ fontSize: '13px', marginTop: '4px' }}>Try adjusting your filter or search query.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredReturns.map(order => {
            const completed = isCompletedReturn(order);
            const pendingOtp = isPendingOtpReturn(order);
            const customerName = order.shippingAddress?.name || order.userId?.name || 'Customer';
            const customerPhone = order.shippingAddress?.phone || order.userId?.phone || 'N/A';
            const customerAddress = getCustomerAddress(order.shippingAddress);
            const firstItem = order.items?.[0] || {};
            const returnStatus = completed
              ? 'Returned to Seller'
              : (firstItem.returnStatus || order.sellerReturnPickup?.status || order.returnStatus || 'Pending');

            return (
              <div key={order._id} className="glass-card" style={{ padding: '22px', borderRadius: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Header Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: '15px', color: 'var(--text-main)' }}>
                      {getReturnDisplayId(order)}
                    </span>
                    <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                      Order: <strong style={{ color: 'var(--text-main)' }}>{getOrderDisplayId(order)}</strong>
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                      Requested: {formatDate(order.returnRequestedAt || order.updatedAt || order.createdAt)}
                    </span>
                  </div>

                  <span
                    style={{
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '11px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      background: completed ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                      color: completed ? '#10b981' : '#f59e0b',
                      border: `1px solid ${completed ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
                    }}
                  >
                    {returnStatus}
                  </span>
                </div>

                {/* Customer & Items Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  {/* Customer Info */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)' }}>Customer Details</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)', fontWeight: 600 }}>
                      <User size={14} /> <span>{customerName}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Phone size={14} /> <span>{customerPhone}</span>
                    </div>
                    {customerAddress && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        <MapPin size={14} style={{ flexShrink: 0, marginTop: '2px' }} /> <span>{customerAddress}</span>
                      </div>
                    )}
                  </div>

                  {/* Returned Items */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)' }}>Returned Products</div>
                    {(order.items || []).map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '10px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)' }}>
                        <div style={{ width: '44px', height: '44px', borderRadius: '8px', overflow: 'hidden', background: 'rgba(255,255,255,0.05)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {item.imageUrl || item.image ? (
                            <img src={getImageUrl(item.imageUrl || item.image)} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <Package size={18} color="var(--text-dim)" />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                            Qty: <strong style={{ color: 'var(--text-main)' }}>{item.quantity}</strong>
                            {item.returnReason || order.returnReason ? ` • Reason: ${item.returnReason || order.returnReason}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Return Verification Code (same style as Pickup page) */}
                {pendingOtp && order.sellerReturnPickup?.returnOtp && (
                  <div style={{ background: 'var(--glass-bg)', borderRadius: '16px', padding: '12px', textAlign: 'center', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 600 }}>RETURN VERIFICATION CODE</div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                      <span style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '4px', color: 'var(--text-main)', fontFamily: 'monospace' }}>
                        {order.sellerReturnPickup.returnOtp}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyOtp(order._id, order.sellerReturnPickup.returnOtp)}
                        title="Copy Return OTP"
                        style={{
                          background: 'rgba(99, 102, 241, 0.12)',
                          border: '1px solid rgba(99, 102, 241, 0.25)',
                          color: '#6366f1',
                          borderRadius: '8px',
                          padding: '6px 8px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center'
                        }}
                      >
                        {copiedId === order._id ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                {completed && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#10b981', paddingTop: '8px', borderTop: '1px solid var(--border-color)' }}>
                    <CheckCircle size={16} />
                    <span>Return OTP verified and items returned to seller.</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Layout>
  );
}
