import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Truck,
  Settings,
  LogOut,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
  FileSpreadsheet,
  RotateCcw,
  ShieldCheck,
  Rss,
  FileText,
  Layers,
  History
} from 'lucide-react';
import { useTheme } from '../utils/ThemeContext';

const SidebarItem = ({ to, icon: Icon, label }) => {
  return (
    <NavLink 
      to={to} 
      end={to === '/' || to === '/products'} // Ensure exact match for root and products
      style={({ isActive }) => ({
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 16px',
        borderRadius: '12px',
        color: isActive ? 'var(--primary)' : 'var(--text-dim)',
        background: isActive ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
        textDecoration: 'none',
        transition: 'all 0.3s ease',
        border: isActive ? '1px solid rgba(99, 102, 241, 0.2)' : '1px solid transparent',
        fontWeight: isActive ? '600' : '400',
      })}
      className="sidebar-link"
    >
      <Icon size={20} />
      <span style={{ flex: 1 }}>{label}</span>
      <ChevronRight size={16} className="chevron" />
    </NavLink>
  );
};

const Sidebar = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDarkMode, toggleTheme } = useTheme();
  const [returnsOpen, setReturnsOpen] = useState(
    location.pathname.startsWith('/returns')
  );
  const isReturnsActive = location.pathname.startsWith('/returns');
  const [seller] = React.useState(() => {
    const userStr = localStorage.getItem('zudo_seller_user');
    if (!userStr) return null;
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  });

  const handleLogout = () => {
    localStorage.removeItem('zudo_seller_token');
    localStorage.removeItem('zudo_seller_user');
    localStorage.removeItem('zudo_seller_location');
    window.dispatchEvent(new Event('sellerAuthChange'));
    navigate('/login');
  };

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div 
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 40,
            transition: 'opacity 0.3s ease'
          }}
          className="mobile-only"
        />
      )}

      <div style={{ 
        width: '280px', 
        height: '100vh', 
        position: 'fixed', 
        left: 0, 
        top: 0, 
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '40px',
        borderRight: '1px solid var(--border-color)',
        background: 'var(--sidebar-bg)',
        backdropFilter: 'blur(20px)',
        zIndex: 50,
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        transform: typeof isOpen !== 'undefined' ? (isOpen ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)',
        overflowY: 'auto',
      }} className="sidebar-container custom-scrollbar">
        <style>
          {`
            @media (min-width: 1025px) {
              .sidebar-container {
                transform: translateX(0) !important;
              }
            }
            .custom-scrollbar::-webkit-scrollbar {
              width: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(99, 102, 241, 0.1);
              border-radius: 10px;
            }
            .custom-scrollbar:hover::-webkit-scrollbar-thumb {
              background: rgba(99, 102, 241, 0.3);
            }
          `}
        </style>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 0 20px 0' }}>
          <img src="/logo.png" alt="Zudo Logo" className="zudo-brand-logo" style={{ maxWidth: '160px', height: 'auto', objectFit: 'contain', marginBottom: '16px' }} />
          {seller && (
            <div style={{
              background: 'rgba(99, 102, 241, 0.1)',
              border: '1px solid rgba(99, 102, 241, 0.2)',
              padding: '8px 16px',
              borderRadius: '8px',
              width: '100%',
              textAlign: 'center',
              color: 'var(--primary)',
              fontWeight: '600',
              fontSize: '14px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {seller.storeName || seller.businessName || seller.name || 'Zudo Seller'}
            </div>
          )}
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <SidebarItem to="/" icon={LayoutDashboard} label="Dashboard" />
          <SidebarItem to="/orders" icon={ShoppingBag} label="Orders" />
          <SidebarItem to="/categories" icon={Layers} label="Category" />
          <SidebarItem to="/subcategories" icon={Layers} label="Sub Category" />
          <SidebarItem to="/products" icon={Package} label="Products" />
          <SidebarItem to="/products/bulk" icon={FileSpreadsheet} label="Bulk Upload" />
          <SidebarItem to="/invoices" icon={FileText} label="Invoices" />
          <SidebarItem to="/history" icon={History} label="History" />
          <div
            onMouseEnter={() => setReturnsOpen(true)}
            onMouseLeave={() => {
              if (!isReturnsActive) setReturnsOpen(false);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
          >
            <div
              onClick={() => {
                setReturnsOpen(prev => !prev);
                navigate('/returns');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  setReturnsOpen(prev => !prev);
                  navigate('/returns');
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 16px',
                borderRadius: '12px',
                color: isReturnsActive ? 'var(--primary)' : 'var(--text-dim)',
                background: isReturnsActive ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                border: isReturnsActive ? '1px solid rgba(99, 102, 241, 0.2)' : '1px solid transparent',
                fontWeight: isReturnsActive ? '600' : '400',
              }}
              className="sidebar-link"
            >
              <RotateCcw size={20} />
              <span style={{ flex: 1 }}>Returns</span>
              {returnsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} className="chevron" />}
            </div>

            {returnsOpen && (
              <div style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <NavLink
                  to="/returns/otp-verification"
                  onClick={() => {
                    if (onClose) onClose();
                  }}
                  style={({ isActive }) => ({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    color: isActive ? 'var(--primary)' : 'var(--text-dim)',
                    background: isActive ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                    textDecoration: 'none',
                    transition: 'all 0.2s ease',
                    border: isActive ? '1px solid rgba(99, 102, 241, 0.22)' : '1px solid transparent',
                    fontWeight: isActive ? '600' : '500',
                  })}
                  className="sidebar-link"
                >
                  <ShieldCheck size={17} />
                  <span style={{ flex: 1 }}>OTP Verification</span>
                </NavLink>
              </div>
            )}
          </div>
          <SidebarItem to="/pickups" icon={Truck} label="Pickup" />
          <SidebarItem to="/feed-upload" icon={Rss} label="Feed Upload" />
          <SidebarItem to="/settings" icon={Settings} label="Profile Settings" />
          
          <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
            <button 
              onClick={toggleTheme}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 16px',
                borderRadius: '12px',
                color: 'var(--text-main)',
                background: 'var(--glass-bg)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                width: '100%',
                fontWeight: '600',
                transition: 'all 0.3s ease'
              }}
            >
              {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
              <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </nav>

        <button 
          onClick={handleLogout}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 16px',
            borderRadius: '12px',
            color: '#ef4444',
            background: 'rgba(239, 68, 68, 0.05)',
            border: '1px solid rgba(239, 68, 68, 0.1)',
            cursor: 'pointer',
            fontWeight: '600',
            transition: 'all 0.3s ease'
          }}
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </div>
    </>
  );
};

export default Sidebar;
