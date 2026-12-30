import { io } from 'socket.io-client';
import { getAccessToken } from './api.js';

let socketInstance = null;

function resolveWsUrl() {
  const configured = import.meta.env.VITE_WS_URL;
  if (configured) return configured;

  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    try {
      return `${new URL(apiBase).origin}/ws`;
    } catch {
      // fall through
    }
  }

  if (typeof window !== 'undefined') {
    return `${window.location.origin}/ws`;
  }
  return 'http://localhost:4000/ws';
}

export function connectSocket() {
  const token = getAccessToken();
  if (!token) return null;

  if (socketInstance) {
    socketInstance.auth = { token };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(resolveWsUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1200,
    withCredentials: true,
  });

  return socketInstance;
}

export function getSocket() {
  return socketInstance;
}

export function updateSocketToken(token) {
  if (!socketInstance) return;
  socketInstance.auth = { token };
  if (token && !socketInstance.connected) {
    socketInstance.connect();
  }
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
}
