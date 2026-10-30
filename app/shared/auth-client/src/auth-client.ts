// auth-client — S2-T4 (master plan §15 Slice 2 Task 4, token-contract.md §9,
// auth.yaml v0.4.0): client đăng nhập surface /api/auth/v1/* của auth-svc.
//
// Hiệp ước storage (KHÁC legacy v2 của refresh-client.ts — 2 cơ chế sống song song):
//   • access token → MEMORY, KHÔNG BAO GIỜ localStorage (§14.1-3 — "localStorage
//     tokens were the legacy system's mistake"). Mất khi đóng tab → re-hydrate từ
//     httpOnly cookie qua refresh().
//   • refresh token → httpOnly cookie `wakii_rt` (HttpOnly; SameSite=Lax; Secure;
//     Path=/api/auth/v1) do auth-svc Set-Cookie — client KHÔNG đọc/ giữ token này.
//   • Mọi request mang `credentials: 'include'` để cookie đi kèm (gateway
//     same-origin hoặc CORS credentials:true dev-native).
//
// Memory nằm trên globalThis (không phải module-level let): MF copy fe-shared
// PER-BUNDLE (fe-shared không phải shared singleton) — module instance khác nhau
// nhưng cùng JS realm nên globalThis là điểm chia sẻ duy nhất giữa shell + remotes.
// ~~ khi client-contract centralized (§14.1-1, S1) ~~ cơ chế này thay bằng cookie
// presence ở gateway — xem auth-client/README.md.
import { ApiError, decodeErrorEnvelope } from '../../src/error-envelope.js';
import { isExpired } from '../../src/token-storage.js';

/** Key localStorage legacy (token-storage.ts STORAGE_KEY 'bp.jwt' — chỉ ĐỌC rơi vãi
 * của flow cũ khi FE chưa login lại; ghi MỚI không bao giờ vào đây). */
const LEGACY_ACCESS_KEY = 'bp.jwt';

/** Nơi chia sẻ access token in-memory xuyên bundle (xem header). Không dùng Symbol
 * để debug được từ console — giá trị là JWT ngắn hạn 15m, rò qua DevTools được chấp
 * nhận như mọi biến JS khác (điểm của memory-only là KHÔNG persist, không phải ẩn). */
const MEMORY_KEY = '__WAKII_AUTH_ACCESS_TOKEN__';

function readMemoryToken(): string | null {
  return (globalThis as Record<string, unknown>)[MEMORY_KEY] as string | null ?? null;
}

function writeMemoryToken(token: string | null): void {
  if (token === null) {
    delete (globalThis as Record<string, unknown>)[MEMORY_KEY];
  } else {
    (globalThis as Record<string, unknown>)[MEMORY_KEY] = token;
  }
}

/** Mirror UserRef (auth.yaml) — user trả về từ login lẫn refresh (v0.4.0). */
export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export interface AuthClientOptions {
  /** Base URL gateway/auth-svc — '' = same-origin qua gateway (prod/compose). */
  baseUrl?: string;
  /** fetch inject được (test stub / timeout wrapper). Default fetch.bind(globalThis). */
  fetchImpl?: typeof fetch;
}

export interface AuthClient {
  /** POST /api/auth/v1/login — cookie wakii_rt do server set; access token vào memory. */
  login(email: string, password: string): Promise<AuthUser>;
  /** POST /api/auth/v1/refresh (cookie-only, body rỗng) — re-hydrate session khi load
   * app. 401 = không có session (chưa login/hết hạn 30d/reuse) — caller về trang login. */
  refresh(): Promise<AuthUser>;
  /** POST /api/auth/v1/logout (cookie-only) + xoá memory + dọn legacy localStorage —
   * KHÔNG ném khi mạng chết (intent đăng xuất thắng, mirror refresh-client.logout). */
  logout(): Promise<void>;
  /** Access token hiện tại (memory) — null nếu chưa login. */
  accessToken(): string | null;
  /** true nếu có token VÀ chưa hết hạn (exp theo JWT claims). */
  hasValidToken(): boolean;
  /** withRefresh: chạy fn với access token; 401 → refresh đúng 1 lần (single-flight)
   * → retry. Refresh chết → xoá memory + ném 401 (session chết). */
  withRefresh<T>(fn: (token: string) => Promise<T>): Promise<T>;
}

function unauthorized(): ApiError {
  return new ApiError(401, {
    error: { code: 'UNAUTHORIZED', message: 'Phiên đăng nhập đã hết hạn.', requestId: null, details: null },
  });
}

function isUnauthorized(err: unknown): err is ApiError {
  return err instanceof ApiError && err.status === 401;
}

async function readError(res: Response): Promise<ApiError> {
  let raw: unknown = null;
  try {
    raw = await res.json();
  } catch {
    // body không phải JSON — decodeErrorEnvelope fallback envelope chung
  }
  return decodeErrorEnvelope(res.status, raw);
}

/** TokenStorage-compatible adapter (fe-shared ApiClient ăn trực tiếp) — memory-first,
 * KHÔNG BAO GIỜ ghi localStorage. getToken chỉ rơi xuống ĐỌC legacy 'bp.jwt' khi
 * memory rỗng (standalone remote dev / tổng tích chuyển tiếp) — dần vô hại khi legacy
 * decommission (S6). */
export const authTokenStorage = {
  getToken(): string | null {
    const memory = readMemoryToken();
    if (memory && !isExpired(memory)) return memory;
    try {
      return window.localStorage.getItem(LEGACY_ACCESS_KEY);
    } catch {
      return null;
    }
  },
  /** memory-only — cấm persist (§14.1-3). ApiClient hiện tại không gọi setToken. */
  setToken(token: string): void {
    writeMemoryToken(token);
  },
  clearToken(): void {
    writeMemoryToken(null);
    // dọn rác legacy (flow v2 cũ để lại) — logout/login mới phải sạch localStorage
    try {
      window.localStorage.removeItem(LEGACY_ACCESS_KEY);
      window.localStorage.removeItem('bp.rt'); // key pin refresh-client.ts (legacy)
    } catch {
      // storage chặn — memory đã clear, đủ cho memory-only flow
    }
  },
};

export function createAuthClient(opts: AuthClientOptions = {}): AuthClient {
  const baseUrl = (opts.baseUrl ?? '').replace(/\/$/, '');
  const doFetch = opts.fetchImpl ?? fetch.bind(globalThis);

  // Single-flight refresh — mọi 401 đồng thời share 1 promise (rotation strict: call
  // thứ 2 với token cũ = reuse → revoke-all. Mirror refresh-client.ts).
  let refreshInFlight: Promise<AuthUser> | null = null;

  async function post(path: string, body: unknown): Promise<Response> {
    return doFetch(`${baseUrl}${path}`, {
      method: 'POST',
      credentials: 'include', // cookie wakii_rt đi kèm — bắt buộc cho refresh/logout
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function refreshOnce(): Promise<AuthUser> {
    refreshInFlight ??= (async () => {
      // body rỗng {} — token nằm trong cookie (auth.yaml v0.4.0 S2RefreshRequest)
      const res = await post('/api/auth/v1/refresh', {});
      if (!res.ok) {
        writeMemoryToken(null); // 401/4xx — memory token chết sạch, không giữ rác
        throw await readError(res);
      }
      const session = (await res.json()) as { user: AuthUser; accessToken: string };
      writeMemoryToken(session.accessToken);
      return session.user;
    })().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  }

  return {
    async login(email, password) {
      const res = await post('/api/auth/v1/login', { email, password });
      if (!res.ok) {
        throw await readError(res);
      }
      const session = (await res.json()) as { user: AuthUser; accessToken: string; refreshToken?: string };
      // refreshToken trong body BỎ QUA — cookie wakii_rt (httpOnly) là nguồn chuẩn; FE
      // không chạm vào giá trị này (token-contract.md §9).
      writeMemoryToken(session.accessToken);
      return session.user;
    },

    refresh: refreshOnce,

    async logout() {
      try {
        await post('/api/auth/v1/logout', {}); // 204 idempotent — server revoke + xoá cookie
      } catch {
        // mạng/endpoint chết — vẫn clear cục bộ (mirror refresh-client.logout)
      } finally {
        authTokenStorage.clearToken();
      }
    },

    accessToken: readMemoryToken,

    hasValidToken(): boolean {
      const token = readMemoryToken();
      return token !== null && !isExpired(token);
    },

    async withRefresh(fn) {
      const current = readMemoryToken();
      if (current) {
        try {
          return await fn(current);
        } catch (err) {
          if (!isUnauthorized(err)) {
            throw err; // lỗi nghiệp vụ (409…) hay mạng — không phải việc của refresh
          }
        }
      }

      let user: AuthUser;
      try {
        user = await refreshOnce();
      } catch (refreshErr) {
        writeMemoryToken(null);
        throw refreshErr;
      }

      try {
        return await fn(readMemoryToken() ?? '');
      } catch (retryErr) {
        // token mới mà vẫn 401 → session chết thật (revoke ở nơi khác); lỗi khác giữ nguyên
        if (isUnauthorized(retryErr)) {
          writeMemoryToken(null);
        }
        throw retryErr;
      }
    },
  };
}
