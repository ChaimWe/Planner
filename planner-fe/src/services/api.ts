import axios, { AxiosError } from 'axios';
import { ApiError } from './errors';

const http = axios.create({ baseURL: '/api', headers: { 'X-Planner': '1' }, timeout: 30_000 });
let onSignedOut: () => void = () => {};
export const whenSignedOut = (fn: () => void) => {
  onSignedOut = fn;
};

http.interceptors.response.use(
  (r) => r,
  (e: AxiosError<{ code?: string; params?: Record<string, unknown> }>) => {
    if (!e.response) throw new ApiError('OFFLINE', 0);
    const { status, data } = e.response;
    if (status === 401) onSignedOut();
    throw new ApiError(data?.code ?? 'SERVER_ERROR', status, data?.params);
  },
);

export const api = {
  get: <T>(url: string) => http.get<T>(url).then((r) => r.data),
  post: <T = unknown>(url: string, body: unknown = {}) => http.post<T>(url, body).then((r) => r.data),
  put: <T = unknown>(url: string, body: unknown = {}) => http.put<T>(url, body).then((r) => r.data),
  patch: <T = unknown>(url: string, body: unknown = {}) => http.patch<T>(url, body).then((r) => r.data),
  del: <T = unknown>(url: string) => http.delete<T>(url).then((r) => r.data),
};
/** "/x" + { a: 1, teams: [..] } -> "/x?a=1&teams=.,." with a steady order, so it can be a cache key. */
export const withQuery = (path: string, q: Record<string, string | number | boolean | string[] | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q))
    if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length))
      p.set(k, Array.isArray(v) ? [...v].sort().join(',') : String(v));
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};
