import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../utils/api';

const SocketContext = createContext({ socket: null, refreshFlag: 0, isConnected: false });

export const useSocket = () => {
  return useContext(SocketContext);
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('zudo_seller_token'));
  const [refreshFlag, setRefreshFlag] = useState(0);
  const refreshTimerRef = useRef(null);
  const errorLoggedRef = useRef(false);

  useEffect(() => {
    const handleAuthChange = () => {
      setAuthToken(localStorage.getItem('zudo_seller_token'));
    };
    window.addEventListener('sellerAuthChange', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      window.removeEventListener('sellerAuthChange', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, []);

  useEffect(() => {
    const isLoginPage = typeof window !== 'undefined' && window.location.pathname.includes('/login');
    if (!authToken || isLoginPage) {
      if (socket) {
        socket.close();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    const socketUrl = SOCKET_URL || window.location.origin;

    const newSocket = io(socketUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 3000,
      reconnectionDelayMax: 10000,
      timeout: 10000,
      autoConnect: true
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
      errorLoggedRef.current = false;
    });

    newSocket.on('connect_error', (error) => {
      setIsConnected(false);
      if (!errorLoggedRef.current) {
        console.warn('Socket connection note (reconnecting in background):', error.message || error);
        errorLoggedRef.current = true;
      }
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    const triggerRefresh = () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        setRefreshFlag(prev => prev + 1);
      }, 300);
    };

    newSocket.on('data_updated', triggerRefresh);
    newSocket.on('order:updated', triggerRefresh);
    newSocket.on('order:status_changed', triggerRefresh);
    newSocket.on('order:delivered', triggerRefresh);
    newSocket.on('order:deleted', triggerRefresh);
    newSocket.on('history:refresh', triggerRefresh);
    newSocket.on('order:delivery_otp', triggerRefresh);

    setSocket(newSocket);

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      setIsConnected(false);
      if (newSocket) {
        if (newSocket.connected) {
          newSocket.disconnect();
        } else {
          newSocket.once('connect', () => {
            newSocket.disconnect();
          });
          const disconnectTimer = setTimeout(() => {
            try {
              newSocket.disconnect();
            } catch {
              // ignore
            }
          }, 1500);
          newSocket.once('connect', () => clearTimeout(disconnectTimer));
        }
      }
    };
  }, [authToken]);

  return (
    <SocketContext.Provider value={{ socket, refreshFlag, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};
