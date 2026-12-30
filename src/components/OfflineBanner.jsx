import React, { useState, useEffect } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

const OfflineBanner = () => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showBackOnline, setShowBackOnline] = useState(false);

  useEffect(() => {
    let timer = null;

    const handleOffline = () => {
      if (timer) clearTimeout(timer);
      setShowBackOnline(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setShowBackOnline(true);
      timer = setTimeout(() => {
        setShowBackOnline(false);
      }, 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showBackOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 18px',
        borderRadius: '12px',
        background: isOnline ? '#16a34a' : '#dc2626',
        color: '#ffffff',
        fontSize: '13.5px',
        fontWeight: 600,
        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.25)',
        pointerEvents: 'none'
      }}
    >
      {isOnline ? <Wifi size={18} /> : <WifiOff size={18} />}
      <span>
        {isOnline
          ? 'Back online. Connection restored.'
          : "You're offline. Please check your internet connection."}
      </span>
    </div>
  );
};

export default OfflineBanner;
