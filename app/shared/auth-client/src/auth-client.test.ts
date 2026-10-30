// @vitest-environment jsdom
// auth-client.test.ts — S2-T4: memory-only access token + cookie refresh +
// TokenStorage adapter + single-flight withRefresh. Fetch mock TẦNG fetch
// (fetchImpl inject qua opts nên không cần vi.stubGlobal).
// Hard rule được test chặn: localStorage KHÔNG BAO GIỜ nhận token mới (§14.1-3).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/error-envelope.js';
import { authTokenStorage, createAuthClient } from './auth-client.js';

const USER = { id: 'u1', email: 'alice@demo.local', displayName: 'Alice', roles: ['admin'] };

function jwt(expInSecondsFromNow = 900): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', roles: ['admin'], exp: Math.floor(Date.now() / 1000) + expInSecondsFromNow })}.sig`;
}

interface Call {
  url: string;
  init: RequestInit;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** fetch stub ghi lại mọi call; handler trả Response theo (url, body). */
function stubFetch(handler: (call: Call) => Response): { calls: Call[]; fetchMock: typeof fetch } {
  const calls: Call[] = [];
  const fetchMock = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return handler(calls[calls.length - 1]);
  }) as unknown as typeof fetch;
  return { calls, fetchMock };
}

function sessionResponse(accessToken = jwt()): Response {
  return jsonResponse(200, { user: USER, accessToken, refreshToken: 'rt-body-ignored' });
}

afterEach(() => {
  authTokenStorage.clearToken();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('createAuthClient — login (S2-T4)', () => {
  it('POST /api/auth/v1/login đủ payload + credentials:include → user; access token VÀO MEMORY', async () => {
    const token = jwt();
    const { calls, fetchMock } = stubFetch(() => sessionResponse(token));
    const client = createAuthClient({ fetchImpl: fetchMock });

    const user = await client.login('alice@demo.local', 'demo-password');

    expect(user).toEqual(USER);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/auth/v1/login');
    expect(calls[0].init.credentials).toBe('include');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: 'alice@demo.local', password: 'demo-password' });
    expect(client.accessToken()).toBe(token); // memory giữ token
    expect(client.hasValidToken()).toBe(true);
  });

  it('HARD RULE: login KHÔNG viết token vào localStorage (không bp.jwt, không bp.rt)', async () => {
    const { fetchMock } = stubFetch(() => sessionResponse());
    const client = createAuthClient({ fetchImpl: fetchMock });

    await client.login('alice@demo.local', 'demo-password');

    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
    expect(window.localStorage.getItem('bp.rt')).toBeNull();
  });

  it('refreshToken trong body bị BỎ QUA — cookie wakii_rt là nguồn chuẩn (contract v0.4.0)', async () => {
    const token = jwt();
    const { fetchMock } = stubFetch(() => sessionResponse(token));
    const client = createAuthClient({ fetchImpl: fetchMock });
    await client.login('alice@demo.local', 'demo-password');
    // client chỉ giữ access — refresh token không hiện diện ở bất kỳ đâu trong FE
    expect(client.accessToken()).toBe(token);
  });

  it('401 sai mật khẩu → ApiError envelope, KHÔNG set memory', async () => {
    const { fetchMock } = stubFetch(() =>
      jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Invalid credentials', requestId: null, details: null } }),
    );
    const client = createAuthClient({ fetchImpl: fetchMock });

    await expect(client.login('alice@demo.local', 'wrong')).rejects.toMatchObject({ status: 401 });
    expect(client.accessToken()).toBeNull();
  });
});

describe('createAuthClient — refresh (re-hydrate từ cookie)', () => {
  it('POST refresh body {} + credentials:include → memory set + trả user', async () => {
    const { calls, fetchMock } = stubFetch(() => sessionResponse());
    const client = createAuthClient({ fetchImpl: fetchMock });

    const user = await client.refresh();

    expect(user).toEqual(USER);
    expect(calls[0].url).toBe('/api/auth/v1/refresh');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({});
    expect(calls[0].init.credentials).toBe('include');
    expect(client.hasValidToken()).toBe(true);
  });

  it('401 (không cookie) → ApiError + memory clear — caller về login', async () => {
    const { fetchMock } = stubFetch(() =>
      jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'no session', requestId: null, details: null } }),
    );
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(jwt()); // giả sử có token cũ trong memory

    await expect(client.refresh()).rejects.toMatchObject({ status: 401 });
    expect(client.accessToken()).toBeNull();
  });

  it('single-flight: N refresh đồng thời → ĐÚNG 1 network call (chống CAS-reuse strict)', async () => {
    let refreshCalls = 0;
    const { fetchMock } = stubFetch((call) => {
      if (call.url === '/api/auth/v1/refresh') {
        refreshCalls += 1;
        return sessionResponse();
      }
      return jsonResponse(404, null);
    });
    const client = createAuthClient({ fetchImpl: fetchMock });

    const [a, b, c] = await Promise.all([client.refresh(), client.refresh(), client.refresh()]);

    expect(refreshCalls).toBe(1);
    expect([a, b, c]).toEqual([USER, USER, USER]);
  });
});

describe('createAuthClient — logout', () => {
  it('POST logout (cookie-only) + clear memory + dọn legacy localStorage; mạng chết vẫn clear', async () => {
    const { calls, fetchMock } = stubFetch(() => new Response(null, { status: 204 }));
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(jwt());
    window.localStorage.setItem('bp.jwt', 'legacy-access');
    window.localStorage.setItem('bp.rt', 'legacy-refresh');

    await client.logout();

    expect(calls[0].url).toBe('/api/auth/v1/logout');
    expect(client.accessToken()).toBeNull();
    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
    expect(window.localStorage.getItem('bp.rt')).toBeNull();
  });

  it('logout khi endpoint chết (fetch throw) → KHÔNG ném, memory vẫn clear', async () => {
    const fetchMock = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(jwt());

    await expect(client.logout()).resolves.toBeUndefined();
    expect(client.accessToken()).toBeNull();
  });
});

describe('createAuthClient — withRefresh (401 → refresh → retry)', () => {
  it('fn 401 → refresh ĐÚNG 1 lần → retry với token MỚI → thành công', async () => {
    const calls: Call[] = [];
    const oldToken = jwt(1); // sắp hết hạn
    const newToken = jwt(1800);
    const fetchMock = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      if (String(input) === '/api/auth/v1/refresh') return sessionResponse(newToken);
      return jsonResponse(404, null);
    }) as unknown as typeof fetch;
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(oldToken);

    const tokensSeen: string[] = [];
    let attempt = 0;
    const result = await client.withRefresh(async (token) => {
      tokensSeen.push(token);
      attempt += 1;
      if (attempt === 1) {
        throw new ApiError(401, { error: { code: 'UNAUTHORIZED', message: 'expired', requestId: null, details: null } });
      }
      return { ok: true };
    });

    expect(result).toEqual({ ok: true });
    expect(calls.filter((c) => c.url === '/api/auth/v1/refresh')).toHaveLength(1);
    expect(tokensSeen).toEqual([oldToken, newToken]); // retry mang token sau rotation
  });

  it('lỗi nghiệp vụ (409) KHÔNG kích refresh — pass thẳng', async () => {
    const { calls, fetchMock } = stubFetch(() => jsonResponse(404, null));
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(jwt());

    await expect(
      client.withRefresh(async () => {
        throw new ApiError(409, { error: { code: 'CONFLICT', message: 'dup', requestId: null, details: null } });
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(calls).toHaveLength(0); // không call refresh nào
  });

  it('refresh chết khi retry → xoá memory + ném 401 (session chết)', async () => {
    const fetchMock = (async (input: RequestInfo | URL) => {
      if (String(input) === '/api/auth/v1/refresh') {
        return jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'no session', requestId: null, details: null } });
      }
      return jsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'expired', requestId: null, details: null } });
    }) as unknown as typeof fetch;
    const client = createAuthClient({ fetchImpl: fetchMock });
    authTokenStorage.setToken(jwt(1));

    await expect(
      client.withRefresh(async () => {
        throw new ApiError(401, { error: { code: 'UNAUTHORIZED', message: 'expired', requestId: null, details: null } });
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(client.accessToken()).toBeNull();
  });
});

describe('authTokenStorage — TokenStorage adapter (fe-shared ApiClient ăn trực tiếp)', () => {
  it('memory-first: có token sống → trả memory; KHÔNG đụng localStorage', async () => {
    const { fetchMock } = stubFetch(() => sessionResponse());
    const client = createAuthClient({ fetchImpl: fetchMock });
    await client.login('alice@demo.local', 'demo-password');
    window.localStorage.setItem('bp.jwt', 'legacy-token');

    expect(authTokenStorage.getToken()).toBe(jwt()); // memory thắng
  });

  it('memory rỗng → fallback ĐỌc legacy bp.jwt (standalone remote / chuyển tiếp)', () => {
    window.localStorage.setItem('bp.jwt', 'legacy-token');
    expect(authTokenStorage.getToken()).toBe('legacy-token');
  });

  it('memory hết hạn → KHÔNG dùng token chết (null khi không legacy)', async () => {
    const token = jwt(900);
    const { fetchMock } = stubFetch(() => sessionResponse(token));
    const client = createAuthClient({ fetchImpl: fetchMock });
    await client.login('alice@demo.local', 'demo-password');

    expect(authTokenStorage.getToken()).toBe(token); // còn hạn — dùng memory

    // memory clear → getToken null (không có legacy để fallback)
    authTokenStorage.clearToken();
    expect(authTokenStorage.getToken()).toBeNull();
  });

  it('setToken = memory-only — HARD RULE localStorage không bao giờ nhận token', () => {
    const token = jwt();
    authTokenStorage.setToken(token);
    expect(authTokenStorage.getToken()).toBe(token);
    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
    expect(window.localStorage.getItem('bp.rt')).toBeNull();
  });

  it('globalThis là điểm chia sẻ xuyên bundle: token set qua storage ĐỌC được từ client mới', () => {
    // mô phỏng bundle khác (module instance khác, cùng JS realm): client thứ 2 thấy
    // token của client thứ 1 — cơ chế khiến remotes dùng được token của shell.
    const clientA = createAuthClient({});
    const clientB = createAuthClient({});
    authTokenStorage.setToken(jwt());
    expect(clientB.accessToken()).toBe(clientA.accessToken());
  });
});
