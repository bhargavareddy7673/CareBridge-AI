const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function getStoredToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      return window.localStorage.getItem('carebridge_token');
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

export function setStoredToken(token: string | null): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      if (token) {
        window.localStorage.setItem('carebridge_token', token);
      } else {
        window.localStorage.removeItem('carebridge_token');
      }
    }
  } catch {
    // ignore storage restriction
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (options.method || 'GET').toUpperCase();
  const canRetry =
    method === 'GET' ||
    method === 'HEAD' ||
    method === 'OPTIONS' ||
    path === '/profiles/me/resume/extract';

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch (firstErr) {
    if (isAbortError(firstErr) || !canRetry) {
      if (isAbortError(firstErr)) throw firstErr;
      throw new ApiError(
        0,
        'Unable to reach CareBridge AI right now. Please check your connection and try again.',
      );
    }
    // Retry once after a brief pause for idempotent requests on mobile network hiccups or cold-start wake-up
    try {
      await new Promise((r) => setTimeout(r, 2000));
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      throw new ApiError(
        0,
        'Network connection interrupted while contacting CareBridge AI. If the server was waking from idle, please wait a few seconds and try again.',
      );
    }
  }

  if (!res.ok) {
    let detail =
      res.status >= 500
        ? 'Something went wrong on our side while processing your request. Please try again in a moment.'
        : res.status === 401
        ? 'Your session has expired or your credentials were not recognized. Please sign in again.'
        : res.status === 403
        ? 'You do not have permission to perform this action.'
        : 'Please review the information you entered and try again.';
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string' && data.detail.trim()) {
        detail = data.detail;
      } else if (typeof data?.detail?.message === 'string' && data.detail.message.trim()) {
        detail = data.detail.message;
      } else if (Array.isArray(data?.detail)) {
        detail = data.detail
          .map((d: { msg?: string }) => d.msg || 'Invalid input')
          .join('; ');
      }
    } catch {
      // keep friendly non-json error message
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export interface UserInfo {
  id: number;
  email: string;
  full_name: string;
  role: 'candidate' | 'employer' | 'admin';
  profession?: string | null;
  is_active: boolean;
  is_demo: boolean;
}

export interface DemoAccount {
  email: string;
  password: string;
  role: 'candidate' | 'employer' | 'admin';
  label: string;
  description: string;
}
