const isLocalBrowser = typeof window !== 'undefined' && /localhost|127\.0\.0\.1/i.test(window.location.hostname);
const configuredBase = import.meta.env.VITE_API_BASE_URL;
const hasExplicitConfig = typeof configuredBase === 'string' && configuredBase.trim().length > 0;
const DEFAULT_API_BASE = isLocalBrowser
  ? 'http://localhost:8000'
  : (import.meta.env.PROD ? 'https://blaspheme-enjoyer-deviator.ngrok-free.dev' : 'http://localhost:8000');
const rawBase = hasExplicitConfig ? configuredBase.trim() : DEFAULT_API_BASE;
export const API_BASE = rawBase === '/' ? '' : rawBase.replace(/\/$/, '');
const TOKEN_KEY = 'arg-erp-session-token';

export function backendHeaders(headers?: HeadersInit): Headers {
  const result = new Headers(headers);
  // Free ngrok tunnels show a browser warning page unless this header is present.
  result.set('ngrok-skip-browser-warning', 'true');
  return result;
}

// Global fetch interceptor to guarantee ngrok bypass and auth headers on all backend requests across the app
if (typeof window !== 'undefined' && window.fetch) {
  const originalFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isBackend = url.includes('ngrok') || url.includes('/api/') || (Boolean(API_BASE) && url.startsWith(API_BASE));
    if (isBackend) {
      const headers = new Headers(init?.headers || (typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined));
      if (!headers.has('ngrok-skip-browser-warning')) {
        headers.set('ngrok-skip-browser-warning', 'true');
      }
      const token = sessionStorage.getItem(TOKEN_KEY);
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return originalFetch(input, { ...init, headers });
    }
    return originalFetch(input, init);
  };
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = backendHeaders(init.headers);
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && token) {
    sessionStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event('arg-session-expired'));
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      const detail = body.detail;
      if (typeof detail === 'string') message = detail;
      else if (Array.isArray(detail)) message = detail.map((item: unknown) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const error = item as {loc?: unknown[]; msg?: unknown};
          const field = Array.isArray(error.loc) ? error.loc.filter(x => typeof x === 'string' || typeof x === 'number').slice(-1)[0] : undefined;
          return `${field ? `${String(field)}: ` : ''}${typeof error.msg === 'string' ? error.msg : 'Invalid value'}`;
        }
        return String(item);
      }).join('; ');
      else if (detail && typeof detail === 'object') message = JSON.stringify(detail);
    } catch { /* keep status message */ }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function apiBlob(path: string): Promise<Blob> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = backendHeaders(token ? { Authorization: `Bearer ${token}` } : {});
  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (response.status === 401 && token) {
    sessionStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event('arg-session-expired'));
  }
  if (!response.ok) throw new ApiError(`Download failed (${response.status})`, response.status);
  return response.blob();
}

export function saveToken(token: string) { sessionStorage.setItem(TOKEN_KEY, token); }
export function clearToken() { sessionStorage.removeItem(TOKEN_KEY); }
export function getToken() { return sessionStorage.getItem(TOKEN_KEY); }
