import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import api, { getImageUrl } from '../utils/api';
import { 
  ShoppingBag, Search, Filter, MoreHorizontal, Calendar, User, MapPin, 
  ExternalLink, Clock, CheckCircle, Truck, XCircle, RefreshCcw, Download, 
  FileText, Printer, Check, X, Phone, Layers 
} from 'lucide-react';
import Layout from '../components/Layout';
import { formatOrderNumber } from '../utils/orderFormat';
import { getOrderStatusStyle } from '../utils/statusColors';

const StatusBadge = ({ status }) => {
  const config = getOrderStatusStyle(status);
  const s = String(status || '').toLowerCase();
  let Icon = Clock;
  if (s.includes('delivered') || s.includes('completed') || s.includes('approved')) Icon = CheckCircle;
  else if (s.includes('cancel') || s.includes('reject')) Icon = XCircle;
  else if (s.includes('ship') || s.includes('picked') || s.includes('delivery')) Icon = Truck;
  else if (s.includes('return') || s.includes('process')) Icon = RefreshCcw;

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: '4px 12px',
      borderRadius: '20px',
      fontSize: '11px',
      fontWeight: 700,
      background: config.bg,
      color: config.color,
      border: `1px solid ${config.border}`,
      whiteSpace: 'nowrap'
    }}>
      <Icon size={12} />
      {status?.toUpperCase() || 'PENDING'}
    </span>
  );
};

const Orders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [orderTypeFilter, setOrderTypeFilter] = useState('All');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [rejectConfirmOrder, setRejectConfirmOrder] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (message, type = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const getOrderTotal = (order) => {
    if (order.totalAmountWithoutCommissions !== undefined && order.totalAmountWithoutCommissions !== null && Number(order.totalAmountWithoutCommissions) > 0) {
      return Number(order.totalAmountWithoutCommissions);
    }
    if (order.sellerItemsNetTotal !== undefined && order.sellerItemsNetTotal !== null && Number(order.sellerItemsNetTotal) > 0) {
      return Number(order.sellerItemsNetTotal);
    }
    if (Array.isArray(order.items) && order.items.length > 0) {
      const sum = order.items.reduce((acc, it) => {
        const lineTotal = it.totalSellerAmount !== undefined && it.totalSellerAmount !== null && Number(it.totalSellerAmount) > 0
          ? Number(it.totalSellerAmount)
          : ((Number(it.normalPrice ?? it.netPrice ?? it.price ?? 0)) * (Number(it.quantity) || 1));
        const lineGst = Number(it.gstAmount ?? it.totalGst ?? 0);
        return acc + lineTotal + lineGst;
      }, 0);
      if (sum > 0) return sum;
    }
    return Number(order.totalAmount) || 0;
  };

  const exportToExcel = () => {
    const data = filteredOrders.map(order => ({
      'Order ID': formatOrderNumber(order),
      'Date': new Date(order.createdAt).toLocaleDateString(),
      'Time': new Date(order.createdAt).toLocaleTimeString(),
      'Customer': order.userId?.name || 'Guest',
      'Phone': order.userId?.phone || order.shippingAddress?.phone,
      'Status': order.orderStatus,
      'Total Amount': `₹${getOrderTotal(order)}`,
      'Payment Method': order.paymentMethod,
      'Items Count': order.items?.length || 0,
      'Address': order.shippingAddress?.address,
      'City': order.shippingAddress?.city,
      'Pincode': order.shippingAddress?.pincode,
      'Items': order.items?.map(i => `${i.name} (x${i.quantity})`).join(', ')
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");
    XLSX.writeFile(workbook, `Orders_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    if (updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await api.post(`/orders/${orderId}/status`, { status: newStatus });
      const updatedOrder = res.data;

      // Optimistically update frontend state immediately
      setOrders(prev => prev.map(o => (o._id === orderId ? { ...o, ...updatedOrder, orderStatus: newStatus } : o)));
      setSelectedOrder(prev => (prev && prev._id === orderId ? { ...prev, ...updatedOrder, orderStatus: newStatus } : prev));
      
      if (newStatus === 'Rejected' || newStatus === 'Rejected by Seller') {
        showToast('Order rejected successfully.', 'success');
      } else if (newStatus === 'Packed') {
        showToast('Order accepted and marked as Packed.', 'success');
      } else {
        showToast(`Order status updated to ${newStatus}.`, 'success');
      }

      fetchOrders();
    } catch (err) {
      console.error('Failed to update status:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to update order status';
      showToast(errMsg, 'error');
    } finally {
      setUpdatingStatus(false);
      setRejectConfirmOrder(null);
    }
  };

  const handleRequestReject = (order, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setRejectConfirmOrder(order);
  };

  const OrderDetailPanel = ({ order, onClose }) => {
    if (!order) return null;

    return (
      <div 
        className="order-detail-panel"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: '500px',
          maxWidth: '100%',
          height: '100vh',
          background: 'var(--bg-dark)',
          borderLeft: '1px solid var(--border-color)',
          boxShadow: '-20px 0 50px rgba(0,0,0,0.5)',
          zIndex: 1000,
          padding: '32px',
          overflowY: 'auto',
          transition: 'transform 0.3s ease-in-out',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>Order Details</h2>
          <button 
            onClick={onClose} 
            style={{ 
              background: 'rgba(255,255,255,0.05)', 
              border: 'none', 
              color: 'var(--text-dim)', 
              cursor: 'pointer',
              padding: '8px',
              borderRadius: '12px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Customer & Status */}
        <div className="glass-card" style={{ padding: '24px', borderRadius: '20px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>ORDER ID</div>
              <div style={{ fontWeight: 700, fontSize: '18px', color: '#6366f1' }}>{formatOrderNumber(order)}</div>
            </div>
            <StatusBadge status={order.orderStatus} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ padding: '8px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', borderRadius: '10px' }}>
                <User size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>{order.userId?.name || 'Buyer'}</div>
                  <span style={{
                    fontSize: '10px',
                    padding: '2px 8px',
                    borderRadius: '8px',
                    background: 'rgba(99, 102, 241, 0.1)',
                    color: '#6366f1',
                    fontWeight: 700,
                    textTransform: 'uppercase'
                  }}>
                    {order.userId?.role === 'b2b' ? 'B2B Wholesale' : 'Wholesale Order'}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{order.userId?.email || order.userId?.phone}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ padding: '8px', background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', borderRadius: '10px' }}>
                <MapPin size={18} />
              </div>
              <div>
                <div style={{ fontSize: '13px', lineHeight: '1.5' }}>{order.shippingAddress?.address}</div>
                <div style={{ fontSize: '13px', color: '#64748b' }}>{order.shippingAddress?.city}, {order.shippingAddress?.pincode}</div>
              </div>
            </div>

            {/* Driver Info */}
            {(order.driverId || order.deliveryBoyId) && (
              <div style={{
                marginTop: '12px',
                padding: '16px',
                background: 'rgba(99, 102, 241, 0.05)',
                borderRadius: '16px',
                border: '1px solid rgba(99, 102, 241, 0.1)'
              }}>
                <div style={{ fontSize: '11px', color: '#6366f1', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Truck size={14} />
                  ASSIGNED DRIVER
                </div>
                {(() => {
                  const driver = order.driverId || order.deliveryBoyId;
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#6366f1', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px' }}>
                        {driver.name?.charAt(0)}
                      </div>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>{driver.name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span>{driver.phone}</span>
                          {driver.vehicleDetails && <span style={{ color: '#6366f1' }}>• {driver.vehicleDetails}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {/* Order Items */}
        <div style={{ marginBottom: '32px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Items Summary</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {order.items?.map((item, idx) => (
              <div key={idx} style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                padding: '12px',
                background: 'rgba(255,255,255,0.02)',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.05)'
              }}>
                <img
                  src={getImageUrl(item.image)}
                  alt=""
                  style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover' }}
                  onError={(e) => e.target.src = 'https://placehold.co/48'}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>{item.name}</div>
                    {item.returnStatus && item.returnStatus !== 'None' && (
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '10px',
                        fontWeight: 700,
                        background: item.returnStatus.toLowerCase().includes('approved') ? 'rgba(34, 197, 94, 0.14)' : item.returnStatus.toLowerCase().includes('rejected') ? 'rgba(148, 163, 184, 0.18)' : 'rgba(245, 158, 11, 0.14)',
                        color: item.returnStatus.toLowerCase().includes('approved') ? '#15803d' : item.returnStatus.toLowerCase().includes('rejected') ? '#475569' : '#c2410c',
                        border: '1px solid ' + (item.returnStatus.toLowerCase().includes('approved') ? 'rgba(34, 197, 94, 0.3)' : item.returnStatus.toLowerCase().includes('rejected') ? 'rgba(148, 163, 184, 0.35)' : 'rgba(245, 158, 11, 0.35)')
                      }}>
                        {item.returnStatus.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                    Qty: {item.quantity} × ₹{item.normalPrice !== undefined && item.normalPrice !== null ? item.normalPrice : (item.netPrice !== undefined ? item.netPrice : item.price)} (Seller Payout)
                    {item.price && item.normalPrice && item.price !== item.normalPrice && (
                      <span style={{ color: '#22c55e', marginLeft: '6px', fontSize: '11px' }}>• Cust: ₹{item.price}</span>
                    )}
                  </div>
                  {item.unitSize && item.unitSize !== 1 && (
                    <div style={{ fontSize: '11px', color: '#6366f1', marginTop: '2px', fontWeight: 600 }}>
                      Unit Size: {item.unitSize} {item.unit || ''} &bull; Total: {item.totalProductWeight || (item.unitSize * item.quantity)} {item.unit || ''}
                    </div>
                  )}
                </div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
                  ₹{item.normalPrice !== undefined && item.normalPrice !== null ? (item.quantity * item.normalPrice) : (item.netTotal !== undefined ? item.netTotal : (item.quantity * item.price))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons in Panel */}
        {(order.orderStatus === 'Pending' || !order.orderStatus) && (
          <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
            <button
              onClick={() => updateOrderStatus(order._id, 'Packed')}
              disabled={updatingStatus}
              className="btn-primary"
              style={{ flex: 1, background: '#10b981', height: '44px' }}
            >
              <Check size={16} /> Accept & Pack
            </button>
            <button
              onClick={() => handleRequestReject(order)}
              disabled={updatingStatus}
              style={{
                flex: 1,
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                height: '44px'
              }}
            >
              <X size={16} /> Reject Order
            </button>
          </div>
        )}
      </div>
    );
  };

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 10000);
    const handleFocus = () => fetchOrders();
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const currentSellerId = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('zudo_seller_user') || '{}');
      return u._id ? String(u._id) : '';
    } catch {
      return '';
    }
  })();

  const fetchOrders = async () => {
    try {
      const { data } = await api.get('/sellers/orders');
      const orderList = Array.isArray(data) ? data : [];
      // Defensively ensure each order only contains this seller's products
      const sanitized = currentSellerId
        ? orderList.map(order => {
            if (!order.items) return order;
            const ownItems = order.items.filter(item => {
              const itemSellerId = item.seller?.sellerId || item.sellerId;
              return !itemSellerId || String(itemSellerId) === currentSellerId;
            });
            return { ...order, items: ownItems };
          }).filter(order => order.items && order.items.length > 0)
        : orderList;

      setOrders(sanitized);
    } catch (err) {
      console.error('Failed to fetch orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredOrders = orders.filter(order => {
    const formattedId = formatOrderNumber(order);
    const orderIdStr = order.orderNumber ? String(order.orderNumber) : (order.orderId || (order._id ? String(order._id).slice(-6).toUpperCase() : ''));
    const customerName = order.userId?.name || 'Guest';
    const matchesSearch = formattedId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      orderIdStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
      customerName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All'
      ? true
      : statusFilter === 'Returns'
        ? order.items && order.items.some(i => i.returnStatus && i.returnStatus !== 'None')
        : order.orderStatus === statusFilter;

    // Order Type Filter
    const matchesType = orderTypeFilter === 'All' ||
      (orderTypeFilter === 'B2B' && order.userId?.role === 'b2b');

    // Date Filtering
    let matchesDate = true;
    if (dateRange.start || dateRange.end) {
      const orderDate = new Date(order.createdAt);
      if (dateRange.start) {
        const start = new Date(dateRange.start);
        start.setHours(0, 0, 0, 0);
        matchesDate = matchesDate && orderDate >= start;
      }
      if (dateRange.end) {
        const end = new Date(dateRange.end);
        end.setHours(23, 59, 59, 999);
        matchesDate = matchesDate && orderDate <= end;
      }
    }

    return matchesSearch && matchesStatus && matchesDate && matchesType;
  });

  return (
    <Layout>
      <style>
        {`
          @media print {
            .no-print { display: none !important; }
            .glass-card { border: none !important; box-shadow: none !important; background: white !important; color: black !important; }
            body { background: white !important; color: black !important; }
            table { width: 100% !important; border: 1px solid #ddd !important; }
            th, td { border: 1px solid #ddd !important; color: black !important; }
          }

          /* Responsive Orders Header & Filters */
          .orders-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 32px;
            flex-wrap: wrap;
            gap: 20px;
          }

          .orders-header-actions {
            display: flex;
            gap: 12px;
            align-items: center;
            flex-wrap: wrap;
          }

          .date-filter-box {
            display: flex;
            gap: 8px;
            align-items: center;
            background: white;
            padding: 8px 16px;
            borderRadius: 12px;
            border: 1px solid #e2e8f0;
            box-shadow: 0 2px 4px rgba(0,0,0,0.05);
          }

          .filters-row {
            display: flex;
            flex-wrap: wrap;
            gap: 16px;
            margin-bottom: 24px;
            align-items: center;
          }

          .search-box-wrapper {
            flex: 1;
            min-width: 280px;
            position: relative;
          }

          .filter-groups-wrapper {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            max-width: 100%;
          }

          @media (max-width: 768px) {
            .orders-header {
              flex-direction: column;
              align-items: stretch !important;
              gap: 16px !important;
              margin-bottom: 20px !important;
            }

            .orders-header-actions {
              width: 100% !important;
              flex-direction: column !important;
              align-items: stretch !important;
              gap: 10px !important;
            }

            .date-filter-box {
              width: 100% !important;
              display: grid !important;
              grid-template-columns: auto 1fr auto 1fr !important;
              padding: 8px 12px !important;
              gap: 6px !important;
            }

            .date-filter-box input {
              width: 100% !important;
              min-width: 0 !important;
            }

            .header-action-btns {
              display: grid !important;
              grid-template-columns: 1fr 1fr !important;
              gap: 10px !important;
              width: 100% !important;
            }

            .filters-row {
              flex-direction: column !important;
              align-items: stretch !important;
              gap: 12px !important;
              margin-bottom: 20px !important;
            }

            .search-box-wrapper {
              width: 100% !important;
              min-width: 0 !important;
            }

            .filter-groups-wrapper {
              width: 100% !important;
              flex-direction: column !important;
              gap: 10px !important;
            }

            .order-type-tabs {
              width: 100% !important;
              display: flex !important;
            }

            .order-type-tabs button {
              flex: 1 !important;
              text-align: center !important;
            }

            .status-filter-scroll {
              width: 100% !important;
              overflow-x: auto !important;
              -webkit-overflow-scrolling: touch !important;
              padding-bottom: 4px !important;
            }

            .order-detail-panel {
              width: 100% !important;
              padding: 20px !important;
            }
          }
        `}
      </style>

      {/* HEADER: Title & Date/Export Controls */}
      <div className="orders-header no-print">
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Orders</h1>
          <p style={{ color: 'var(--text-dim)', marginTop: '4px', margin: 0 }}>Monitor and manage your customer orders.</p>
        </div>

        <div className="orders-header-actions">
          {/* Responsive Date Filter */}
          <div className="date-filter-box">
            <Calendar size={16} color="#64748b" style={{ flexShrink: 0 }} />
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
              style={{ background: 'transparent', border: 'none', color: '#1e293b', fontSize: '13px', outline: 'none', fontWeight: '500' }}
            />
            <span style={{ color: '#94a3b8', fontWeight: '500' }}>to</span>
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
              style={{ background: 'transparent', border: 'none', color: '#1e293b', fontSize: '13px', outline: 'none', fontWeight: '500' }}
            />
          </div>

          <div className="header-action-btns" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={exportToExcel}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                color: 'white',
                border: 'none',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)',
                transition: 'all 0.3s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-2px)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
            >
              <Download size={16} />
              <span>Export</span>
            </button>
            <button
              onClick={handlePrint}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                color: 'white',
                border: 'none',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)',
                transition: 'all 0.3s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-2px)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
            >
              <Printer size={16} />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* FILTERS & SEARCH */}
      <div className="filters-row no-print">
        {/* Search input occupying available space */}
        <div className="search-box-wrapper">
          <Search size={18} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
          <input
            type="text"
            placeholder="Search orders by ID or customer..."
            className="input-field"
            style={{ paddingLeft: '48px', height: '44px' }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-groups-wrapper">
          {/* Order Type Filter (All / B2B) */}
          <div className="order-type-tabs" style={{ display: 'flex', gap: '4px', background: 'var(--glass-bg)', padding: '4px', borderRadius: '14px', border: '1px solid var(--border-color)' }}>
            {['All', 'B2B'].map(type => (
              <button
                key={type}
                onClick={() => setOrderTypeFilter(type)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: orderTypeFilter === type ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                  color: orderTypeFilter === type ? '#6366f1' : 'var(--text-dim)',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
              >
                {type === 'All' ? 'All Orders' : 'B2B Orders'}
              </button>
            ))}
          </div>

          {/* Status Filter Container (Scrollable horizontally without overflowing page) */}
          <div className="status-filter-scroll hide-scrollbar" style={{ display: 'flex', gap: '8px', background: 'var(--glass-bg)', padding: '4px', borderRadius: '14px', border: '1px solid var(--border-color)', overflowX: 'auto', maxWidth: '100%' }}>
            {['All', 'Pending', 'Processing', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returns'].map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  background: statusFilter === s ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                  color: statusFilter === s ? '#6366f1' : 'var(--text-dim)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* DESKTOP TABLE VIEW */}
      <div className="glass-card desktop-only" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--glass-bg)' }}>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>ORDER ID</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>DATE</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>CUSTOMER</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>ITEMS</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>TOTAL</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>STATUS</th>
              <th style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600 }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" style={{ padding: '40px', textAlign: 'center' }}>
                  <div className="animate-spin" style={{ display: 'inline-block' }}><ShoppingBag size={24} /></div>
                </td>
              </tr>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
                  No orders found yet.
                </td>
              </tr>
            ) : filteredOrders.map((order) => {
              const totalVal = getOrderTotal(order);

              return (
                <tr key={order._id} style={{ borderBottom: '1px solid var(--border-color)' }} className="table-row-hover">
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', color: '#6366f1' }}>{formatOrderNumber(order)}</div>
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ fontSize: '14px', color: 'var(--text-main)' }}>{new Date(order.createdAt).toLocaleDateString()}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-main)' }}>{order.userId?.name || 'Buyer'}</div>
                      <span style={{
                        fontSize: '9px',
                        padding: '2px 6px',
                        borderRadius: '6px',
                        background: 'rgba(99, 102, 241, 0.1)',
                        color: '#6366f1',
                        fontWeight: 800,
                        textTransform: 'uppercase'
                      }}>
                        {order.userId?.role === 'b2b' ? 'B2B' : 'Wholesale'}
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{order.userId?.phone || order.shippingAddress?.phone}</div>
                  </td>
                  <td style={{ padding: '16px 24px', fontSize: '14px' }}>
                    {order.items?.length || 0} items
                  </td>
                  <td style={{ padding: '16px 24px', fontSize: '14px', fontWeight: 600 }}>
                    ₹{Number(totalVal || 0).toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <StatusBadge status={order.orderStatus} />
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                      {(order.orderStatus === 'Pending' || !order.orderStatus) && (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              updateOrderStatus(order._id, 'Packed');
                            }}
                            disabled={updatingStatus}
                            title="Accept & Mark as Packed"
                            style={{
                              padding: '8px 12px',
                              background: '#10b981',
                              color: 'white',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontSize: '11px',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Check size={14} /> Accept
                          </button>
                          <button
                            onClick={(e) => handleRequestReject(order, e)}
                            disabled={updatingStatus}
                            title="Reject Order"
                            style={{
                              padding: '8px 12px',
                              background: '#ef4444',
                              color: 'white',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontSize: '11px',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <X size={14} /> Reject
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setSelectedOrder(order)}
                        title="View Details"
                        style={{ padding: '8px', borderRadius: '8px', background: 'var(--glass-bg)', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
                      >
                        <ExternalLink size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* MOBILE RESPONSIVE ORDER CARDS */}
      <div className="mobile-only" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center' }}>
            <div className="animate-spin" style={{ display: 'inline-block' }}><ShoppingBag size={24} /></div>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
            No orders found yet.
          </div>
        ) : filteredOrders.map((order) => {
          const totalVal = getOrderTotal(order);
          const orderDate = new Date(order.createdAt);
          const dateStr = orderDate.toLocaleDateString('en-GB'); // DD/MM/YYYY
          const timeStr = orderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
          const itemsCount = order.items?.length || 0;

          return (
            <div
              key={order._id}
              className="glass-card"
              style={{
                borderRadius: '20px',
                padding: '18px',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                cursor: 'pointer'
              }}
              onClick={() => setSelectedOrder(order)}
            >
              {/* Card Header: Order ID & Wholesale/B2B Badge */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15px', fontWeight: 800, color: '#6366f1' }}>
                    {formatOrderNumber(order)}
                  </span>
                  <span style={{
                    fontSize: '10px',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: 'rgba(99, 102, 241, 0.1)',
                    color: '#6366f1',
                    fontWeight: 800,
                    textTransform: 'uppercase'
                  }}>
                    {order.userId?.role === 'b2b' ? 'B2B Wholesale' : 'Wholesale'}
                  </span>
                </div>
                <StatusBadge status={order.orderStatus} />
              </div>

              {/* Customer Details */}
              <div style={{
                background: 'rgba(255,255,255,0.02)',
                borderRadius: '14px',
                padding: '12px 14px',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <User size={15} style={{ color: '#6366f1', flexShrink: 0 }} />
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
                    Customer: {order.userId?.name || 'Guest'}
                  </span>
                </div>

                {(order.userId?.phone || order.shippingAddress?.phone) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Phone size={14} style={{ color: '#64748b', flexShrink: 0 }} />
                    <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                      Phone: {order.userId?.phone || order.shippingAddress?.phone}
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-dim)' }}>
                  <Calendar size={14} style={{ color: '#64748b', flexShrink: 0 }} />
                  <span>Date: {dateStr}</span>
                  <span style={{ color: '#64748b' }}>•</span>
                  <span>Time: {timeStr}</span>
                </div>
              </div>

              {/* Items & Amount Summary */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
                  <Layers size={14} style={{ color: '#64748b' }} />
                  <span>Items: {itemsCount} {itemsCount === 1 ? 'Item' : 'Items'}</span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'block' }}>Total Amount</span>
                  <span style={{ fontSize: '17px', fontWeight: 800, color: '#22c55e' }}>
                    ₹{Number(totalVal || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Mobile Card Actions */}
              <div style={{ display: 'flex', gap: '8px', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                {(order.orderStatus === 'Pending' || !order.orderStatus) && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateOrderStatus(order._id, 'Packed');
                      }}
                      disabled={updatingStatus}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        background: '#10b981',
                        color: 'white',
                        border: 'none',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px'
                      }}
                    >
                      <Check size={14} /> Accept
                    </button>
                    <button
                      onClick={(e) => handleRequestReject(order, e)}
                      disabled={updatingStatus}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: '#ef4444',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px'
                      }}
                    >
                      <X size={14} /> Reject
                    </button>
                  </>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedOrder(order);
                  }}
                  className="btn-secondary"
                  style={{
                    flex: (order.orderStatus === 'Pending' || !order.orderStatus) ? '0 0 auto' : '1',
                    padding: '8px 16px',
                    borderRadius: '10px',
                    fontSize: '12px',
                    height: 'auto',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <ExternalLink size={14} /> Details
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ORDER DETAILS DRAWER */}
      {selectedOrder && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(6px)',
            zIndex: 999
          }} 
          onClick={() => setSelectedOrder(null)}
        >
          <div onClick={e => e.stopPropagation()}>
            <OrderDetailPanel
              order={selectedOrder}
              onClose={() => setSelectedOrder(null)}
            />
          </div>
        </div>
      )}

      {/* REJECT CONFIRMATION MODAL */}
      {rejectConfirmOrder && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(6px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => !updatingStatus && setRejectConfirmOrder(null)}
        >
          <div 
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--card-bg, #1e293b)',
              border: '1px solid var(--border-color, #334155)',
              borderRadius: '20px',
              padding: '28px',
              width: '100%',
              maxWidth: '440px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              textAlign: 'center'
            }}
          >
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <XCircle size={28} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main, #fff)', marginBottom: '8px' }}>
              Reject Order Confirmation
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-dim, #94a3b8)', lineHeight: 1.5, marginBottom: '20px' }}>
              Are you sure you want to reject this order?
              {rejectConfirmOrder?.orderNumber && (
                <strong style={{ display: 'block', color: 'var(--text-main, #fff)', marginTop: '4px' }}>
                  Order #{formatOrderNumber(rejectConfirmOrder)}
                </strong>
              )}
            </p>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setRejectConfirmOrder(null)}
                disabled={updatingStatus}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: 'var(--text-dim, #94a3b8)',
                  border: '1px solid var(--border-color, #334155)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => updateOrderStatus(rejectConfirmOrder._id, 'Rejected by Seller')}
                disabled={updatingStatus}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  background: '#ef4444',
                  color: 'white',
                  border: 'none',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  opacity: updatingStatus ? 0.7 : 1
                }}
              >
                {updatingStatus ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 1200,
          background: toastMessage.type === 'error' ? '#ef4444' : '#10b981',
          color: 'white',
          padding: '12px 20px',
          borderRadius: '12px',
          fontSize: '13px',
          fontWeight: 600,
          boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          animation: 'fadeIn 0.2s ease-in-out'
        }}>
          {toastMessage.type === 'error' ? <XCircle size={18} /> : <CheckCircle size={18} />}
          <span>{toastMessage.message}</span>
        </div>
      )}
    </Layout>
  );
};

export default Orders;
