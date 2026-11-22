// API client dùng chung shell — base đọc từ build-time env (conventions/05 rule 3 + 07 CORS):
//   dev native: http://localhost:8090 (auth svc trực tiếp, CORS dev mở)
//   prod qua gateway: '' (same-origin)
//
// S2-T4 (master plan §15 Slice 2 Task 4): auth chuyển sang @wakii/fe-shared/auth-client
// — access token MEMORY-ONLY, refresh qua httpOnly cookie wakii_rt (auth.yaml v0.4.0).
// ApiClient tổng cũng ăn authTokenStorage (memory-first) nên mọi call tự mang
// Authorization từ token trong RAM; KHÔNG còn gì rơi vào localStorage.
import { ApiClient } from '@wakii/fe-shared';
import { authTokenStorage, createAuthClient } from '@wakii/fe-shared/auth-client';

const LOGIN_TIMEOUT_MS = 15_000;

/** Wrap fetch với AbortController timeout — fe-shared ApiClient (READ-ONLY) không có
 * AbortSignal sẵn; không timeout = nút "Đang đăng nhập…" treo vô hạn khi gateway chết.
 * fetchImpl bind LAZY tại call-time (mirror tasks/src/api.ts): vi.stubGlobal('fetch')
 * trong unit test có hiệu lực; prod hành vi như cũ. */
export function timeoutFetch(
  timeoutMs: number,
  fetchImpl?: typeof fetch,
): typeof fetch {
  return (input, init = {}) => {
    const doFetch = fetchImpl ?? fetch.bind(globalThis);
    if (init.signal) {
      // caller tự quản signal — không override
      return doFetch(input, init);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`timeout ${timeoutMs}ms`)), timeoutMs);
    return doFetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
  };
}

export const api = new ApiClient({
  baseUrl: __API_BASE_URL__,
  // S2-T4: memory-first adapter — token do auth-client giữ trong RAM (globalThis),
  // fallback ĐỌC legacy bp.jwt khi memory rỗng (chuyển tiếp; không bao giờ ghi).
  tokenStorage: authTokenStorage,
  fetchImpl: timeoutFetch(LOGIN_TIMEOUT_MS),
});

/** Auth flows surface v1 (S2-T4): login/refresh/logout qua cookie wakii_rt +
 * access token memory — FE không chạm refresh token (cookie httpOnly của server). */
export const auth = createAuthClient({
  baseUrl: __API_BASE_URL__,
  fetchImpl: timeoutFetch(LOGIN_TIMEOUT_MS),
});
