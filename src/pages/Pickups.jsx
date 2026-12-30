import { useEffect, useState } from 'react';
import api from '../utils/api';
import { Truck, Package, CheckCircle, AlertCircle, User, FileText, Phone, RefreshCw, Printer } from 'lucide-react';
import Layout from '../components/Layout';
import { formatOrderNumber } from '../utils/orderFormat';
import { useSocket } from '../context/SocketContext';

const completedPickupStatuses = new Set([
  'Picked Up',
  'Out for Delivery',
  'Shipped',
  'Delivered',
  'Partially Returned',
  'Returned'
]);

const formatMoney = (value) => {
  const amount = Number(value);
  return `₹${(Number.isFinite(amount) ? amount : 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
};

const formatDate = (value) => {
  if (!value) return 'Not Scheduled';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not Scheduled';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const isToday = (value) => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toDateString() === new Date().toDateString();
};

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

const getOrderDisplayId = (order) => {
  if (order?.orderNumber !== undefined && order?.orderNumber !== null && String(order.orderNumber).trim()) {
    return formatOrderNumber(order);
  }
  if (order?.orderRef) return String(order.orderRef);
  return order?._id ? `#${String(order._id).slice(-6).toUpperCase()}` : 'Order ID unavailable';
};

const getCustomerAddress = (customer = {}) => [
  customer.address,
  customer.city,
  customer.state,
  customer.pincode
].filter(Boolean).join(', ');

const getCustomerDisplayName = (customer = {}) => {
  const name = customer.name?.trim() || customer.fullName?.trim();
  return name || 'Guest Customer';
};

const getDriverDisplayName = (driver, assignmentStatus) => {
  if (driver?.name?.trim()) return driver.name.trim();
  if (assignmentStatus === 'Assignment Pending') return 'Assignment Pending';
  return 'Not Assigned';
};

// Reusable seller-side item calculation matching Orders.jsx
const getSellerItemPricing = (item) => {
  const quantity = Number(item.quantity) || 1;
  const unitPrice = item.normalPrice !== undefined && item.normalPrice !== null
    ? Number(item.normalPrice)
    : (item.netPrice !== undefined && item.netPrice !== null
        ? Number(item.netPrice)
        : (item.sellerUnitPrice !== undefined && item.sellerUnitPrice !== null
            ? Number(item.sellerUnitPrice)
            : Number(item.price || 0)));

  const lineTotal = item.totalSellerAmount !== undefined && item.totalSellerAmount !== null && Number(item.totalSellerAmount) > 0
    ? Number(item.totalSellerAmount)
    : (item.netTotal !== undefined && item.netTotal !== null && Number(item.netTotal) > 0
        ? Number(item.netTotal)
        : unitPrice * quantity);

  const gstAmount = Number(item.gstAmount ?? item.totalGst ?? 0);

  return {
    unitPrice,
    lineTotal,
    gstAmount
  };
};

const normalizePickupWithOrder = (pickup, matchingOrder) => {
  const sourceItems = matchingOrder?.items?.length ? matchingOrder.items : (pickup.items || []);

  const enrichedItems = sourceItems.map((item, index) => {
    const pickupItem = (pickup.items || [])[index] || {};
    const pricing = getSellerItemPricing(item);

    return {
      ...pickupItem,
      ...item,
      name: item.name || pickupItem.name || 'Product',
      quantity: Number(item.quantity || pickupItem.quantity) || 1,
      unitPrice: pricing.unitPrice,
      amount: pricing.lineTotal,
      gstAmount: pricing.gstAmount,
      unitLabel: pickupItem.unitLabel || [
        item.variantSize,
        item.productUnitSize && item.productUnitSize !== 1
          ? `${item.productUnitSize} ${item.measurementBasis || item.measurementUnit || ''}`.trim()
          : null,
        item.packagingType || item.unit || item.sellingUnit
      ].filter(Boolean).join(' · ')
    };
  });

  const calculatedSubtotal = enrichedItems.reduce((acc, it) => acc + it.amount, 0);
  const calculatedTax = enrichedItems.reduce((acc, it) => acc + it.gstAmount, 0);
  const calculatedGrandTotal = calculatedSubtotal + calculatedTax;

  let grandTotal = calculatedGrandTotal;
  if (matchingOrder) {
    if (matchingOrder.totalAmountWithoutCommissions !== undefined && matchingOrder.totalAmountWithoutCommissions !== null && Number(matchingOrder.totalAmountWithoutCommissions) > 0) {
      grandTotal = Number(matchingOrder.totalAmountWithoutCommissions);
    } else if (matchingOrder.sellerItemsNetTotal !== undefined && matchingOrder.sellerItemsNetTotal !== null && Number(matchingOrder.sellerItemsNetTotal) > 0) {
      grandTotal = Number(matchingOrder.sellerItemsNetTotal);
    }
  } else if (pickup.totalAmountWithoutCommissions !== undefined && pickup.totalAmountWithoutCommissions !== null && Number(pickup.totalAmountWithoutCommissions) > 0) {
    grandTotal = Number(pickup.totalAmountWithoutCommissions);
  } else if (pickup.sellerItemsNetTotal !== undefined && pickup.sellerItemsNetTotal !== null && Number(pickup.sellerItemsNetTotal) > 0) {
    grandTotal = Number(pickup.sellerItemsNetTotal);
  }

  const taxAmount = calculatedTax;
  const subtotal = Math.max(0, grandTotal - taxAmount);

  const effectivePickupDate = pickup.scheduledDate ||
    pickup.pickupDate ||
    matchingOrder?.scheduledDate ||
    matchingOrder?.pickupDate ||
    pickup.pickedUpAt ||
    matchingOrder?.pickedUpAt ||
    pickup.outForDeliveryAt ||
    matchingOrder?.outForDeliveryAt ||
    pickup.deliveredAt ||
    matchingOrder?.deliveredAt ||
    pickup.updatedAt ||
    matchingOrder?.updatedAt ||
    pickup.createdAt ||
    matchingOrder?.createdAt ||
    null;

  return {
    ...pickup,
    scheduledDate: effectivePickupDate,
    items: enrichedItems,
    subtotal: subtotal > 0 ? subtotal : calculatedSubtotal,
    taxAmount,
    totalAmount: grandTotal
  };
};

const PickupCard = ({ pickup, onGenerateInvoice, isSelected, onToggleSelect }) => {
  const driver = pickup.driver;
  const assignmentStatus = pickup.assignmentStatus || (driver ? 'Assigned' : 'Not Assigned');
  const pickupReference = pickup.pickupId || pickup._id || 'Pickup ID unavailable';
  const pickupKey = String(pickup.pickupId || pickup._id);

  return (
    <div
      className="glass-card"
      style={{
        padding: '16px',
        borderRadius: '20px',
        position: 'relative',
        overflow: 'hidden',
        border: isSelected ? '1px solid rgba(99, 102, 241, 0.55)' : '1px solid rgba(255,255,255,0.05)',
        background: isSelected ? 'rgba(99, 102, 241, 0.04)' : undefined
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: pickup.status === 'Out for Delivery' ? '#22c55e' : '#6366f1' }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0 }}>
          <input
            type="checkbox"
            checked={Boolean(isSelected)}
            onChange={() => onToggleSelect(pickupKey)}
            aria-label={`Select pickup ${pickupReference}`}
            style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#6366f1', cursor: 'pointer', flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, letterSpacing: '0.5px' }}>PICKUP ID</div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--primary)', overflowWrap: 'anywhere' }}>{pickupReference}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>Order {getOrderDisplayId(pickup)}</div>
          </div>
        </div>
        <span style={{
          padding: '4px 10px',
          borderRadius: '12px',
          fontSize: '10px',
          fontWeight: 800,
          background: pickup.status === 'Out for Delivery' ? 'rgba(34, 197, 94, 0.1)' : pickup.status === 'Pending' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(99, 102, 241, 0.1)',
          color: pickup.status === 'Out for Delivery' ? '#22c55e' : pickup.status === 'Pending' ? '#f59e0b' : '#6366f1',
          border: `1px solid ${pickup.status === 'Out for Delivery' ? '#22c55e' : pickup.status === 'Pending' ? '#f59e0b' : '#6366f1'}20`
        }}>
          {(pickup.status || 'Pending').toUpperCase()}
        </span>
      </div>

      {pickup.pickupCode && (
        <div style={{ background: 'var(--glass-bg)', borderRadius: '16px', padding: '12px', textAlign: 'center', marginBottom: '16px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 600 }}>VERIFICATION CODE</div>
          <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '4px', color: 'var(--text-main)', fontFamily: 'monospace' }}>{pickup.pickupCode}</div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
          <Truck size={16} color="#6366f1" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>
              {getDriverDisplayName(driver, assignmentStatus)}
            </div>
            {driver?.phone && <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}><Phone size={10} /> {driver.phone}</div>}
            {driver?.vehicleDetails && <div style={{ fontSize: '10px', color: 'var(--text-dim)', marginTop: '2px' }}>{driver.vehicleDetails}</div>}
          </div>
        </div>

        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
          Pickup date: <strong style={{ color: 'var(--text-main)' }}>{formatDate(pickup.scheduledDate || pickup.pickupDate || pickup.updatedAt || pickup.createdAt)}</strong>
        </div>
      </div>

      <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '12px', marginBottom: '16px' }}>
        <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, marginBottom: '8px' }}>ITEMS DETAILS</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {pickup.items?.slice(0, 3).map((item, index) => (
            <div key={`${item.productId || item.name}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11px' }}>
              <span style={{ color: 'var(--text-main)', minWidth: 0 }}>
                {item.name || 'Product'}
                {item.unitLabel && <span style={{ display: 'block', color: 'var(--text-dim)' }}>{item.unitLabel}</span>}
                <span style={{ color: 'var(--text-dim)' }}>
                  Qty: {item.quantity} × {formatMoney(item.unitPrice)}
                </span>
              </span>
              <span style={{ color: 'var(--text-main)', whiteSpace: 'nowrap' }}>{formatMoney(item.amount)}</span>
            </div>
          ))}
          {pickup.items?.length > 3 && (
            <div style={{ fontSize: '10px', color: '#6366f1', fontWeight: 600 }}>+{pickup.items.length - 3} more items</div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 8px', fontSize: '11px', marginBottom: '14px' }}>
        <span style={{ color: 'var(--text-dim)' }}>Items subtotal</span><span>{formatMoney(pickup.subtotal)}</span>
        <span style={{ color: 'var(--text-dim)' }}>GST / Tax</span><span>{formatMoney(pickup.taxAmount)}</span>
        <strong>Grand total</strong><strong style={{ color: '#22c55e' }}>{formatMoney(pickup.totalAmount)}</strong>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          onClick={() => onGenerateInvoice(pickup)}
          style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', padding: 0, cursor: 'pointer' }}
        >
          <FileText size={14} />
          Pickup Slip
        </button>
      </div>
    </div>
  );
};

const Pickups = () => {
  const [pickups, setPickups] = useState([]);
  const [seller, setSeller] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [retryKey, setRetryKey] = useState(0);
  const [selectedPickupIds, setSelectedPickupIds] = useState([]);
  const { refreshFlag } = useSocket();

  useEffect(() => {
    let active = true;
    const initData = async () => {
      setLoading(true);
      setError('');
      const [pickupsResult, ordersResult, sellerResult] = await Promise.allSettled([
        api.get('/sellers/pickups'),
        api.get('/sellers/orders'),
        api.get('/sellers/me')
      ]);
      if (!active) return;

      const ordersList = ordersResult.status === 'fulfilled' && Array.isArray(ordersResult.value.data)
        ? ordersResult.value.data
        : [];

      const ordersMap = new Map();
      ordersList.forEach(order => {
        if (order._id) ordersMap.set(String(order._id), order);
        if (order.orderId) ordersMap.set(String(order.orderId), order);
        if (order.orderNumber !== undefined && order.orderNumber !== null) {
          ordersMap.set(String(order.orderNumber), order);
        }
      });

      if (pickupsResult.status === 'fulfilled' && Array.isArray(pickupsResult.value.data)) {
        const rawPickups = pickupsResult.value.data;
        const normalized = rawPickups.map(pickup => {
          const match = (pickup._id && ordersMap.get(String(pickup._id))) ||
            (pickup.orderId && ordersMap.get(String(pickup.orderId))) ||
            (pickup.orderNumber !== undefined && ordersMap.get(String(pickup.orderNumber))) ||
            null;
          return normalizePickupWithOrder(pickup, match);
        });
        setPickups(normalized);
      } else {
        const requestError = pickupsResult.status === 'rejected'
          ? pickupsResult.reason
          : null;
        console.error('Failed to fetch pickup data:', requestError || 'Invalid pickup response');
        setPickups([]);
        setError(requestError?.response?.data?.message || 'Could not load pickups. Please retry.');
      }

      if (sellerResult.status === 'fulfilled') {
        setSeller(sellerResult.value.data);
      } else {
        console.error('Failed to fetch seller profile for pickup slips:', sellerResult.reason);
      }

      setLoading(false);
    };
    initData();
    return () => {
      active = false;
    };
  }, [retryKey, refreshFlag]);

  const renderPickupSlipMarkup = (pickup, isBulk = false) => {
    const driver = pickup.driver;
    const sellerName = seller?.storeName || seller?.businessName || seller?.name || '';
    const sellerAddress = seller?.businessAddress || seller?.billingAddress || seller?.pickupLocation?.address || '';
    const orderId = getOrderDisplayId(pickup);
    const pickupId = pickup.pickupId || pickup._id || 'Pickup ID unavailable';
    const logoUrl = new URL('/logo.png', window.location.origin).href;
    const pickupDateVal = pickup.scheduledDate || pickup.pickupDate || pickup.updatedAt || pickup.createdAt;
    const items = (pickup.items || []).map(item => `
      <tr>
        <td class="description">${escapeHtml(item.name || 'Product')}${item.unitLabel ? `<span class="unit">${escapeHtml(item.unitLabel)}</span>` : ''}</td>
        <td class="qty-col">${escapeHtml(item.quantity)}</td>
        <td class="price-col">${formatMoney(item.amount)}</td>
      </tr>
    `).join('');

    return `
      <main class="content-wrapper${isBulk ? ' page-break-slip' : ''}">
        <header class="header">
          <div><img class="logo" src="${escapeHtml(logoUrl)}" alt="ZUDO"><div class="slip-type">Official Pickup Slip</div></div>
          <div class="id-section">
            <div class="id-label">Order ID</div>
            <div class="id-value">${escapeHtml(orderId)}</div>
            <div class="pickup-id">Pickup ID: ${escapeHtml(pickupId || 'Unavailable')}</div>
          </div>
        </header>
        <section class="info-grid">
          <div class="info-box">
            <h3>From (Seller)</h3>
            ${sellerName ? `<p><strong>${escapeHtml(sellerName)}</strong></p>` : ''}
            ${sellerAddress ? `<p>${escapeHtml(sellerAddress)}</p>` : ''}
            ${seller?.phone ? `<p>Phone: ${escapeHtml(seller.phone)}</p>` : ''}
            ${seller?.gstNumber ? `<p>GSTIN: ${escapeHtml(seller.gstNumber)}</p>` : ''}
          </div>
          <div class="info-box">
            <h3>Pickup Details</h3>
            <p>Pickup date: ${escapeHtml(formatDate(pickupDateVal))}</p>
            ${pickup.pickupCode ? `<p>Verification Code: <strong>${escapeHtml(pickup.pickupCode)}</strong></p>` : ''}
          </div>
        </section>
        <table>
          <thead><tr><th>Product description</th><th class="qty-col">Qty</th><th class="price-col">Amount</th></tr></thead>
          <tbody>${items}</tbody>
        </table>
        <section class="summary">
          <div class="summary-row"><span>Items subtotal</span><span>${formatMoney(pickup.subtotal)}</span></div>
          <div class="summary-row"><span>GST / Tax</span><span>${formatMoney(pickup.taxAmount)}</span></div>
          <div class="summary-row total"><span>Grand total</span><span>${formatMoney(pickup.totalAmount)}</span></div>
        </section>
        <section class="signature-section">
          <div><div class="sign-line"></div><div class="sign-label">Authorized Seller</div></div>
          <div><div class="sign-line"></div><div class="sign-label">Receiver / Driver</div>
            <div class="sign-detail">${escapeHtml(getDriverDisplayName(driver, pickup.assignmentStatus || (driver ? 'Assigned' : 'Not Assigned')))}</div>
            ${driver?.phone ? `<div class="sign-detail">${escapeHtml(driver.phone)}</div>` : ''}
          </div>
        </section>
        <footer class="footer">This is a system-generated pickup slip.</footer>
      </main>
    `;
  };

  const openPrintSlipsWindow = (pickupsToPrint, titleText) => {
    if (!pickupsToPrint || pickupsToPrint.length === 0) return;
    const invoiceWindow = window.open('', '_blank');
    if (!invoiceWindow) {
      window.alert('Please allow pop-ups to open the Pickup Slip(s).');
      return;
    }

    const isBulk = pickupsToPrint.length > 1;
    const slipsHtml = pickupsToPrint.map(p => renderPickupSlipMarkup(p, isBulk)).join('');
    const buttonLabel = isBulk ? `Print ${pickupsToPrint.length} Pickup Slips` : 'Print A5 Pickup Slip';

    const invoiceContent = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${escapeHtml(titleText)}</title>
          <style>
            @page { size: A5; margin: 0; }
            * { box-sizing: border-box; }
            body { font-family: Arial, sans-serif; padding: 8mm; color: #0f172a; margin: 0; width: 148mm; min-height: 210mm; background: #fff; }
            .no-print { display: flex; gap: 12px; margin-bottom: 16px; padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; align-items: center; justify-content: space-between; }
            .print-btn { padding: 9px 16px; background: #4338ca; color: white; border: 0; border-radius: 6px; cursor: pointer; font-weight: 700; }
            .content-wrapper { border: 1px solid #e2e8f0; padding: 12px; border-radius: 8px; margin-bottom: 16px; }
            .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 2px solid #4338ca; }
            .logo { display: block; width: 78px; height: auto; margin-bottom: 4px; }
            .slip-type { font-size: 9px; color: #64748b; font-weight: 700; text-transform: uppercase; }
            .id-section { text-align: right; overflow-wrap: anywhere; }
            .id-label { font-size: 9px; color: #64748b; font-weight: 700; text-transform: uppercase; }
            .id-value { font-size: 14px; font-weight: 800; }
            .pickup-id { font-size: 8px; color: #64748b; margin-top: 3px; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
            .info-box h3 { font-size: 9px; color: #4338ca; text-transform: uppercase; margin: 0 0 5px; }
            .info-box p { margin: 0 0 3px; font-size: 9px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
            th { text-align: left; background: #f1f5f9; padding: 7px; font-size: 8px; text-transform: uppercase; }
            td { padding: 7px; border-top: 1px solid #e2e8f0; font-size: 9px; vertical-align: top; }
            .qty-col { text-align: center; width: 40px; }
            .price-col { text-align: right; width: 78px; white-space: nowrap; }
            .description { font-weight: 600; }
            .unit { display: block; color: #64748b; font-size: 8px; font-weight: 400; margin-top: 2px; }
            .summary { width: 175px; margin: 0 0 18px auto; }
            .summary-row { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; font-size: 9px; }
            .summary-row.total { border-top: 1px solid #cbd5e1; margin-top: 3px; padding-top: 7px; font-weight: 800; font-size: 11px; }
            .signature-section { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 20px; }
            .sign-line { border-top: 1px dashed #94a3b8; height: 24px; }
            .sign-label { font-size: 8px; color: #475569; font-weight: 700; text-transform: uppercase; }
            .sign-detail { font-size: 8px; color: #475569; margin-top: 3px; }
            .footer { text-align: center; color: #64748b; font-size: 8px; padding-top: 10px; margin-top: 14px; border-top: 1px solid #e2e8f0; }
            @media print {
              .no-print { display: none; }
              body { padding: 8mm; }
              .content-wrapper { border: 0; padding: 0; margin-bottom: 0; }
              .page-break-slip { page-break-after: always; break-after: page; }
              .page-break-slip:last-child { page-break-after: auto; break-after: auto; }
            }
          </style>
        </head>
        <body>
          <div class="no-print">
            <button class="print-btn" onclick="window.print()">${escapeHtml(buttonLabel)}</button>
            <span style="font-size: 12px; color: #64748b;">${pickupsToPrint.length} slip${pickupsToPrint.length === 1 ? '' : 's'} ready</span>
          </div>
          ${slipsHtml}
        </body>
      </html>
    `;

    invoiceWindow.document.open();
    invoiceWindow.document.write(invoiceContent);
    invoiceWindow.document.close();
  };

  const generateInvoice = (pickup) => {
    const orderId = getOrderDisplayId(pickup);
    openPrintSlipsWindow([pickup], `Pickup_Slip_${orderId}`);
  };

  const togglePickupSelection = (pickupKey) => {
    setSelectedPickupIds(prev =>
      prev.includes(pickupKey)
        ? prev.filter(id => id !== pickupKey)
        : [...prev, pickupKey]
    );
  };

  const filteredPickups = pickups.filter(pickup => {
    if (filterType === 'Pending / Packed' && !['Pending', 'Packed'].includes(pickup.status)) return false;
    if (filterType === 'Completed' && !completedPickupStatuses.has(pickup.status)) return false;

    const search = searchTerm.toLowerCase();
    const searchable = [
      pickup.customer?.name,
      pickup.customer?.phone,
      pickup.address,
      pickup.pickupId,
      pickup.totalAmount,
      getOrderDisplayId(pickup),
      ...(pickup.items || []).map(item => item.name)
    ].filter(Boolean).join(' ').toLowerCase();
    return searchable.includes(search);
  });

  const filteredIds = filteredPickups.map(p => String(p.pickupId || p._id));
  const selectedFilteredCount = filteredIds.filter(id => selectedPickupIds.includes(id)).length;
  const allFilteredSelected = filteredPickups.length > 0 && selectedFilteredCount === filteredPickups.length;

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedPickupIds(prev => prev.filter(id => !filteredIds.includes(id)));
    } else {
      setSelectedPickupIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleBulkPrint = () => {
    const selectedList = filteredPickups.filter(p => selectedPickupIds.includes(String(p.pickupId || p._id)));
    const targets = selectedList.length > 0 ? selectedList : filteredPickups;
    if (targets.length === 0) return;
    openPrintSlipsWindow(targets, `Bulk_Pickup_Slips_${targets.length}`);
  };

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)' }}>Pickups</h1>
          <p style={{ color: 'var(--text-dim)' }}>Track order pickups from your store.</p>
        </div>
        {filteredPickups.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px', fontSize: '13px', fontWeight: 700, borderRadius: '12px' }}
            >
              {allFilteredSelected ? 'Deselect All' : `Select All (${filteredPickups.length})`}
            </button>
            <button
              type="button"
              onClick={handleBulkPrint}
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '13px', fontWeight: 700, borderRadius: '12px', width: 'auto' }}
            >
              <Printer size={16} />
              {selectedFilteredCount > 0 ? `Bulk Print (${selectedFilteredCount})` : `Bulk Print All (${filteredPickups.length})`}
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginBottom: '32px' }}>
        <input
          type="text"
          placeholder="Search by order, pickup ID, items or price..."
          className="input-field"
          style={{ flex: 1, minWidth: '260px' }}
          value={searchTerm}
          onChange={event => setSearchTerm(event.target.value)}
        />
        <div style={{ display: 'flex', gap: '8px', background: 'var(--glass-bg)', padding: '4px', borderRadius: '14px', border: '1px solid var(--border-color)', overflowX: 'auto' }}>
          {['All', 'Pending / Packed', 'Completed'].map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              style={{ padding: '8px 16px', borderRadius: '10px', border: 'none', background: filterType === type ? 'rgba(99, 102, 241, 0.1)' : 'transparent', color: filterType === type ? 'var(--primary)' : 'var(--text-dim)', fontSize: '13px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '32px' }}>
        <div className="glass-card" style={{ padding: '16px', borderRadius: '20px', textAlign: 'center', border: '1px solid var(--border-color)', background: 'var(--card-bg)' }}>
          <Truck size={24} color="var(--primary)" style={{ marginBottom: '8px' }} />
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>Scheduled Today</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>{pickups.filter(pickup => isToday(pickup.scheduledDate)).length}</div>
        </div>
        <div className="glass-card" style={{ padding: '16px', borderRadius: '20px', textAlign: 'center', border: '1px solid var(--border-color)', background: 'var(--card-bg)' }}>
          <AlertCircle size={24} color="#f59e0b" style={{ marginBottom: '8px' }} />
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>Pending / Packed</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>{pickups.filter(pickup => ['Pending', 'Packed'].includes(pickup.status)).length}</div>
        </div>
        <div className="glass-card" style={{ padding: '16px', borderRadius: '20px', textAlign: 'center', border: '1px solid var(--border-color)', background: 'var(--card-bg)' }}>
          <CheckCircle size={24} color="#22c55e" style={{ marginBottom: '8px' }} />
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>Completed Pickups</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>{pickups.filter(pickup => completedPickupStatuses.has(pickup.status)).length}</div>
        </div>
      </div>

      <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '24px' }}>Upcoming Pickups</h2>
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px' }}><div className="animate-spin" style={{ display: 'inline-block' }}><Truck size={24} /></div></div>
      ) : error ? (
        <div className="glass-card" role="alert" style={{ padding: '32px', borderRadius: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
          <p>{error}</p>
          <button type="button" onClick={() => setRetryKey(current => current + 1)} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <RefreshCw size={16} /> Retry
          </button>
        </div>
      ) : filteredPickups.length === 0 ? (
        <div className="glass-card" style={{ padding: '60px', borderRadius: '24px', textAlign: 'center' }}>
          <Package size={32} color="#64748b" style={{ marginBottom: '16px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-main)' }}>No pickups found</h3>
          <p style={{ color: 'var(--text-dim)' }}>Pickup records matching your filters will appear here.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          {filteredPickups.map(pickup => {
            const pickupKey = String(pickup.pickupId || pickup._id);
            return (
              <PickupCard
                key={pickupKey}
                pickup={pickup}
                onGenerateInvoice={generateInvoice}
                isSelected={selectedPickupIds.includes(pickupKey)}
                onToggleSelect={togglePickupSelection}
              />
            );
          })}
        </div>
      )}
    </Layout>
  );
};

export default Pickups;
