import { io, type Socket } from 'socket.io-client';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return '/api';
}

export function getWsBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  const res = await fetch(`${base}${normalizedPath}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = (data as { error?: { message?: string; code?: string; details?: Array<{ path: string; message: string }> } })?.error;
    throw new ApiClientError(
      res.status,
      errObj?.message || `Request failed with status ${res.status}`,
      errObj?.code,
      errObj?.details,
    );
  }
  return data as T;
}

export function createRealtimeSocket(token?: string | null): Socket {
  const wsUrl = getWsBaseUrl();
  const isRemoteHttps = wsUrl.startsWith('https://') || wsUrl.startsWith('wss://');
  return io(wsUrl, {
    auth: token ? { token } : undefined,
    // Vercel Fluid Compute requires direct WebSocket transport (no HTTP long-polling across instances)
    transports: isRemoteHttps ? ['websocket'] : ['websocket', 'polling'],
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });
}

export const CITY_PRESETS = [
  { name: 'New Delhi', latitude: 28.6139, longitude: 77.209 },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
  { name: 'Hyderabad', latitude: 17.385, longitude: 78.4867 },
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
  { name: 'Pune', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Kolkata', latitude: 22.5726, longitude: 88.3639 },
] as const;
