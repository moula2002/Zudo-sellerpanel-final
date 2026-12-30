import React, { useState, useEffect } from 'react';
import api, { getImageUrl } from '../utils/api';
import { RefreshCcw, Search, User, MapPin, Package, AlertCircle, Calendar, ExternalLink, XCircle } from 'lucide-react';
import Layout from '../components/Layout';
import { formatOrderNumber } from '../utils/orderFormat';
import { getOrderStatusStyle } from '../utils/statusColors';
import { useSocket } from '../context/SocketContext';

export const getReturnStatusConfig = (status) => {
  const s = String(status || '').trim().toLowerCase();
  const config = getOrderStatusStyle(status || 'Return Requested');

  if (s.includes('approved')) {
    return {
      bg: config.bg,
      color: config.color,
      border: `1px solid ${config.border}`,
      cardBg: 'rgba(22, 163, 74, 0.04)',
      cardBorder: '#16a34a',
      label: 'RETURN APPROVED',
    };
  }
  if (s.includes('rejected')) {
    return {
      bg: config.bg,
      color: config.color,
      border: `1px solid ${config.border}`,
      cardBg: 'rgba(100, 116, 139, 0.05)',
      cardBorder: '#64748b',
      label: 'RETURN REJECTED',
    };
  }
  return {
    bg: config.bg,
    color: config.color,
    border: `1px solid ${config.border}`,
    cardBg: 'rgba(234, 88, 12, 0.05)',
    cardBorder: '#ea580c',
    label: s ? status.toUpperCase() : 'RETURN REQUESTED',
  };
};

const Returns = () => {
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedReturn, setSelectedReturn] = useState(null);
  const { refreshFlag } = useSocket();

  useEffect(() => {
    fetchReturns();
  }, [refreshFlag]);

  const fetchReturns = async () => {
    try {
      const { data } = await api.get('/sellers/returns');
      // Handle both array response and { returns: [...] } shaped response
      const list = Array.isArray(data) ? data : (data?.returns || data?.data || []);
      setReturns(list);
    } catch (err) {
      console.error('Failed to fetch returns:', err);
      setReturns([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredReturns = returns.filter(ret => {
    const formattedId = formatOrderNumber(ret);
    const orderIdStr = ret.orderNumber ? String(ret.orderNumber) : (ret.orderId || ret._id.slice(-6).toUpperCase());
    const customerName = ret.userId?.name || 'Guest';
    return formattedId.toLowerCase().includes(searchTerm.toLowerCase()) ||
           orderIdStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
           customerName.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const ReturnDetailPanel = ({ order, onClose }) => {
    if (!order) return null;

    return (
      <div style={{ 
        position: 'fixed', 
        top: 0, 
        right: 0, 
        width: '500px', 
        height: '100vh', 
        background: 'var(--bg-dark)', 
        borderLeft: '1px solid var(--border-color)',
        boxShadow: '-20px 0 50px rgba(0,0,0,0.5)',
        zIndex: 1000,
        padding: '32px',
        overflowY: 'auto'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>Return Details</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
            <XCircle size={24} />
          </button>
        </div>

        <div className="glass-card" style={{ padding: '24px', borderRadius: '20px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
            <div>
              <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>ORDER ID</div>
              <div style={{ fontWeight: 700, fontSize: '18px', color: '#6366f1' }}>{formatOrderNumber(order)}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>STATUS</div>
              {(() => {
                const statusCfg = getReturnStatusConfig(order.orderStatus);
                return (
                  <span style={{ 
                    padding: '4px 12px', 
                    borderRadius: '20px', 
                    fontSize: '12px', 
                    fontWeight: 700, 
                    background: statusCfg.bg, 
                    color: statusCfg.color, 
                    border: statusCfg.border, 
                    display: 'inline-block' 
                  }}>
                    {order.orderStatus ? order.orderStatus.toUpperCase() : 'RETURN REQUESTED'}
                  </span>
                );
              })()}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ padding: '8px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', borderRadius: '10px' }}>
                <User size={18} />
              </div>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{order.userId?.name || 'Guest'}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{order.userId?.phone}</div>
              </div>
            </div>
            

          </div>
        </div>

        {(order.sellerReturnPickup || (Array.isArray(order.sellerReturnPickups) && order.sellerReturnPickups.length > 0)) && (() => {
          const sp = order.sellerReturnPickup || order.sellerReturnPickups[0];
          const isHandedOver = sp?.status === 'Returned to Seller';
          return (
            <div style={{
              padding: '16px 20px',
              borderRadius: '16px',
              marginBottom: '24px',
              background: isHandedOver ? 'rgba(34, 197, 94, 0.08)' : 'rgba(99, 102, 241, 0.08)',
              border: `1px solid ${isHandedOver ? 'rgba(34, 197, 94, 0.3)' : 'rgba(99, 102, 241, 0.3)'}`
            }}>
              <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: isHandedOver ? '#22c55e' : '#6366f1', marginBottom: '6px' }}>
                Seller Return Handover OTP
              </div>
              {isHandedOver ? (
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#22c55e' }}>
                  Handover Verified — Returned to Seller
                </div>
              ) : sp?.returnOtp ? (
                <>
                  <div style={{ fontSize: '26px', fontWeight: 900, letterSpacing: '6px', fontFamily: 'monospace', color: 'var(--text-main)' }}>
                    {sp.returnOtp}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '6px' }}>
                    Provide this OTP to the driver to confirm receipt of the returned product.
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                  Handover OTP will be generated once the driver collects the returned product from the customer.
                </div>
              )}
            </div>
          );
        })()}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Items to Return</h3>
          {(() => {
            const returnedItems = order.items?.filter(item => item.returnStatus && item.returnStatus !== 'None') || [];
            const totalReturnCost = returnedItems.reduce((sum, item) => sum + ((Number(item.quantity) || 0) * (Number(item.sellerPrice ?? item.sellerB2bPrice ?? item.basePrice ?? item.normalPrice ?? item.price) || 0)), 0);
            if (returnedItems.length > 0 && totalReturnCost > 0) {
              return (
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', background: 'rgba(99, 102, 241, 0.1)', padding: '4px 10px', borderRadius: '8px' }}>
                  Total: <span style={{ color: '#6366f1' }}>₹{totalReturnCost.toLocaleString('en-IN')}</span>
                </div>
              );
            }
            return null;
          })()}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {order.items?.filter(item => item.returnStatus && item.returnStatus !== 'None').map((item, idx) => {
            const qty = Number(item.quantity) || 0;
            const unitPrice = Number(item.sellerPrice ?? item.sellerB2bPrice ?? item.basePrice ?? item.normalPrice ?? item.price) || 0;
            const totalCost = qty * unitPrice;
            const itemCfg = getReturnStatusConfig(item.returnStatus);

            return (
              <div key={idx} style={{ 
                display: 'flex', 
                flexDirection: 'column',
                gap: '12px', 
                padding: '16px',
                background: itemCfg.cardBg,
                border: '1px dashed ' + itemCfg.cardBorder,
                borderRadius: '16px'
              }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <img src={getImageUrl(item.image)} alt="" style={{ width: '56px', height: '56px', borderRadius: '10px', objectFit: 'cover' }} onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/56x56?text=No+Image'; }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>{item.name}</div>
                    
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
                      <div>Qty: <strong style={{ color: 'var(--text-main)' }}>{qty}</strong></div>
                      <div>•</div>
                      <div>Unit Price: <strong style={{ color: 'var(--text-main)' }}>₹{unitPrice.toLocaleString('en-IN')}</strong></div>
                    </div>

                    <div style={{ 
                      marginTop: '8px', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center', 
                      padding: '8px 12px', 
                      background: 'rgba(255, 255, 255, 0.04)', 
                      borderRadius: '8px', 
                      border: '1px solid rgba(255, 255, 255, 0.08)' 
                    }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Total Product Cost
                      </span>
                      <span style={{ fontSize: '15px', fontWeight: 800, color: '#22c55e' }}>
                        ₹{totalCost.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div style={{ marginTop: '8px' }}>
                      <span style={{ padding: '3px 10px', borderRadius: '16px', fontSize: '11px', fontWeight: 700, background: itemCfg.bg, color: itemCfg.color, border: itemCfg.border, display: 'inline-block' }}>
                        Status: {item.returnStatus.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>
                
                <div style={{ fontSize: '13px', color: 'var(--text-dim)', padding: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '12px' }}>
                  <strong style={{ color: 'var(--text-main)' }}>Reason:</strong> {item.returnReason || 'No reason provided'}
                  {item.returnComment && <div style={{ marginTop: '8px' }}><strong style={{ color: 'var(--text-main)' }}>Comment:</strong> {item.returnComment}</div>}
                  
                  {item.refundBankName && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>Refund Bank Details</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div><strong style={{ color: 'var(--text-main)' }}>Bank:</strong> {item.refundBankName}</div>
                        <div><strong style={{ color: 'var(--text-main)' }}>A/C Name:</strong> {item.refundAccountName}</div>
                        <div><strong style={{ color: 'var(--text-main)' }}>A/C No:</strong> {item.refundAccountNumber}</div>
                        <div><strong style={{ color: 'var(--text-main)' }}>IFSC:</strong> {item.refundIfscCode}</div>
                      </div>
                    </div>
                  )}
                </div>

                {item.returnImage && (
                  <a href={getImageUrl(item.returnImage)} target="_blank" rel="noopener noreferrer">
                    <img src={getImageUrl(item.returnImage)} alt="Return proof" style={{ width: '100px', height: '100px', borderRadius: '8px', objectFit: 'cover' }} onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/100x100?text=No+Image'; }} />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <Layout>
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)' }}>Return Orders</h1>
        <p style={{ color: 'var(--text-dim)' }}>Manage and track customer return requests.</p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
        <div style={{ flex: 1, minWidth: '300px', position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
          <input 
            type="text" 
            placeholder="Search return orders..." 
            className="input-field"
            style={{ paddingLeft: '48px' }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--glass-bg)' }}>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>ORDER ID</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>CUSTOMER</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>RETURN REASON</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>STATUS</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="5" style={{ padding: '40px', textAlign: 'center' }}>
                  <RefreshCcw className="animate-spin" size={24} />
                </td>
              </tr>
            ) : filteredReturns.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '60px 40px', textAlign: 'center', color: 'var(--text-dim)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                    <RefreshCcw size={36} style={{ opacity: 0.3 }} />
                    <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {searchTerm ? 'No matching return orders found.' : 'No return orders yet.'}
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-dim)', maxWidth: '340px', lineHeight: 1.6 }}>
                      {searchTerm
                        ? 'Try a different search term or clear the search.'
                        : 'Return orders will appear here when customers submit a return request for a delivered order.'}
                    </div>
                  </div>
                </td>
              </tr>
            ) : filteredReturns.map((order) => (
              <tr key={order._id} style={{ borderBottom: '1px solid var(--border-color)' }} className="table-row-hover">
                <td style={{ padding: '16px 24px' }}>
                  <div style={{ fontWeight: 600, color: '#6366f1' }}>{formatOrderNumber(order)}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{new Date(order.updatedAt).toLocaleDateString()}</div>
                </td>
                <td style={{ padding: '16px 24px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 500 }}>{order.userId?.name || 'Guest'}</div>
                </td>
                <td style={{ padding: '16px 24px' }}>
                  <div style={{ fontSize: '13px', color: '#ef4444', fontWeight: 600 }}>
                    {order.items && order.items.length > 0 
                      ? (order.items[0].returnReason || 'Reason not specified') 
                      : 'Reason not specified'}
                  </div>
                </td>
                <td style={{ padding: '16px 24px' }}>
                  {(() => {
                    const statusCfg = getReturnStatusConfig(order.orderStatus);
                    return (
                      <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, background: statusCfg.bg, color: statusCfg.color, border: statusCfg.border, display: 'inline-block', letterSpacing: '0.3px' }}>
                        {order.orderStatus ? order.orderStatus.toUpperCase() : 'RETURN REQUESTED'}
                      </span>
                    );
                  })()}
                </td>
                <td style={{ padding: '16px 24px' }}>
                  <button 
                    onClick={() => setSelectedReturn(order)}
                    style={{ padding: '8px', borderRadius: '8px', background: 'var(--glass-bg)', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
                  >
                    <ExternalLink size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedReturn && (
        <div style={{ 
          position: 'fixed', 
          inset: 0, 
          background: 'rgba(0,0,0,0.5)', 
          backdropFilter: 'blur(4px)',
          zIndex: 999 
        }} onClick={() => setSelectedReturn(null)}>
          <div onClick={e => e.stopPropagation()}>
            <ReturnDetailPanel 
              order={selectedReturn} 
              onClose={() => setSelectedReturn(null)} 
            />
          </div>
        </div>
      )}
    </Layout>
  );
};

export default Returns;
