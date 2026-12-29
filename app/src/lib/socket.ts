import { io, type Socket } from 'socket.io-client';
import { getServerUrl } from './config';

let currentSocket: Socket | null = null;
let currentUrl = '';

export function getSocket(): Socket {
  const targetUrl = getServerUrl();
  if (currentSocket && currentUrl === targetUrl) {
    return currentSocket;
  }
  if (currentSocket) {
    currentSocket.removeAllListeners();
    currentSocket.disconnect();
  }
  currentUrl = targetUrl;
  currentSocket = io(targetUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  });
  return currentSocket;
}

export function reconnectSocket(): Socket {
  if (currentSocket) {
    currentSocket.removeAllListeners();
    currentSocket.disconnect();
    currentSocket = null;
    currentUrl = '';
  }
  return getSocket();
}
