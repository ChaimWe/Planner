import { io, type Socket } from 'socket.io-client';
import { dataStore } from '../stores/data.store';
import type { Topic } from '../types/types';

let socket: Socket | null = null;
export const startRealtime = (onReset: () => void) => {
  if (socket) return;
  let first = true;
  socket = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 10_000 });
  socket.on('changed', ({ topic }: { topic: Topic }) => dataStore.invalidate(topic));
  socket.on('reset', onReset);
  // After a break in the connection some messages were lost: read everything on screen again.
  socket.on('connect', () => {
    if (!first) dataStore.refreshAll();
    first = false;
  });
};
export const stopRealtime = () => {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
};
