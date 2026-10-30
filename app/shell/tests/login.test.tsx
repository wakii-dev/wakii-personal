import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../src/auth/login';
import { bootstrapSession } from '../src/auth/session-slice';
import { makeStore } from '../src/auth/store';
import { TEST_USER } from './support-user';

// S2-T4: LoginPage đi qua redux thunk loginSession → auth-client (surface v1
// /api/auth/v1/login) — access token MEMORY-ONLY, refresh token là httpOnly cookie
// do SERVER set (fetch mock không cần làm gì cho cookie). Hard rule được test chặn:
// localStorage KHÔNG BAO GIỜ nhận token (§14.1-3).

const USER = TEST_USER;

function jwt(): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', roles: ['admin'], exp: Math.floor(Date.now() / 1000) + 900 })}.sig`;
}

const ENVELOPE_401 = {
  error: { code: 'UNAUTHORIZED', message: 'bad credentials', requestId: null, details: null },
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Stub fetch tầng global (timeoutFetch của api.ts bind lazy nên có hiệu lực).
 * Mặc định: /v1/login → 200 session, /v1/refresh → 401 (anonymous). */
function stubAuthFetch(loginHandler?: () => Response) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/auth/v1/login') {
      return Promise.resolve(loginHandler ? loginHandler() : jsonResponse(200, { user: USER, accessToken: jwt(), refreshToken: 'rt-body-ignored' }));
    }
    if (url === '/api/auth/v1/refresh') {
      return Promise.resolve(jsonResponse(401, ENVELOPE_401));
    }
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'x', requestId: null, details: null } }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Store 'anonymous' (đã boot — refresh 401) + LoginPage mount tại /login. */
async function renderAnonymous() {
  const store = makeStore();
  await store.dispatch(bootstrapSession()); // fetch phải được stub trước
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Mật khẩu'), password);
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

afterEach(() => {
  cleanup();
  // auth-client giữ token trên globalThis — clear đủ (kèm legacy keys) cho test kế
  authTokenStorage.clearToken();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('LoginPage S2 — render các trạng thái session', () => {
  it("'booting' (chưa re-hydrate xong) → spinner, KHÔNG render form/redirect sớm", () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument(); // Spinner (role=status, label bắt buộc)
  });

  it("'anonymous' → form + heading + demo hint + banner slider (doltech layout)", async () => {
    stubAuthFetch();
    await renderAnonymous();
    expect(screen.getByRole('heading', { name: 'Đăng nhập vào Boilerplate' })).toBeInTheDocument();
    expect(screen.getByText(/alice@demo\.local/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Giới thiệu' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Form đăng nhập' })).toBeInTheDocument();
  });

  it("'authenticated' (cookie re-hydrate được) → redirect về đích, không form", async () => {
    // refresh 200 — cookie còn sống, bootstrap session thành công
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) =>
        String(input) === '/api/auth/v1/refresh'
          ? Promise.resolve(jsonResponse(200, { user: USER, accessToken: jwt() }))
          : Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'x', requestId: null, details: null } })),
      ),
    );
    const store = makeStore();
    await store.dispatch(bootstrapSession()); // refresh 200 → authenticated
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </Provider>,
    );
    await waitFor(() => {
      expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    });
  });
});

describe('LoginPage S2 — login qua /api/auth/v1/login (cookie + memory)', () => {
  it('login thành công → POST đúng endpoint/payload/credentials; session redux + memory token', async () => {
    const token = jwt();
    const fetchMock = stubAuthFetch(() => jsonResponse(200, { user: USER, accessToken: token, refreshToken: 'rt-body-ignored' }));
    await renderAnonymous();

    await fillAndSubmit('alice@demo.local', 'demo-password');

    await waitFor(() => {
      expect(screen.queryByLabelText('Email')).not.toBeInTheDocument(); // Navigate home
    });
    // call 1 = bootstrap refresh (401 trong renderAnonymous), call 2 = login
    const loginCallIndex = fetchMock.mock.calls.findIndex(([u]) => String(u) === '/api/auth/v1/login');
    expect(loginCallIndex).toBeGreaterThanOrEqual(0);
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/auth/v1/login')).toHaveLength(1);
    const [, init] = fetchMock.mock.calls[loginCallIndex]!;
    expect(init?.credentials).toBe('include'); // cookie wakii_rt đi kèm
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'alice@demo.local', password: 'demo-password' });
    // token vào MEMORY (adapter) — không localStorage
    expect(authTokenStorage.getToken()).toBe(token);
  });

  it('HARD RULE §14.1-3: sau login localStorage KHÔNG có bp.jwt/bp.rt (refresh là cookie httpOnly)', async () => {
    stubAuthFetch();
    await renderAnonymous();

    await fillAndSubmit('alice@demo.local', 'demo-password');

    await waitFor(() => {
      expect(authTokenStorage.getToken()).not.toBeNull();
    });
    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
    expect(window.localStorage.getItem('bp.rt')).toBeNull();
  });

  it('sai mật khẩu (401) → Alert lỗi, KHÔNG có token ở memory lẫn localStorage', async () => {
    stubAuthFetch(() => jsonResponse(401, ENVELOPE_401));
    await renderAnonymous();

    await fillAndSubmit('alice@demo.local', 'wrong');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng.');
    });
    expect(authTokenStorage.getToken()).toBeNull();
    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
  });

  it('lỗi server khác (500) → message từ error envelope', async () => {
    stubAuthFetch(() =>
      jsonResponse(500, { error: { code: 'INTERNAL', message: 'Máy chủ bận.', requestId: null, details: null } }),
    );
    await renderAnonymous();

    await fillAndSubmit('alice@demo.local', 'demo-password');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Máy chủ bận.');
    });
  });

  it('lỗi mạng → thông báo không kết nối được', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await renderAnonymous();

    await fillAndSubmit('alice@demo.local', 'demo-password');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Không kết nối được máy chủ đăng nhập.');
    });
  });

  it('validation FE: email rỗng → chặn ở form, KHÔNG gọi mạng', async () => {
    const fetchMock = stubAuthFetch();
    await renderAnonymous();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    // Field error render role=alert (email + password đều lỗi khi submit rỗng)
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((a) => a.textContent)).toContain('Email bắt buộc');
    // chỉ có call bootstrap refresh (từ renderAnonymous) — KHÔNG có call login
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/auth/v1/login')).toHaveLength(0);
  });
});

describe('LoginPage S2 — banner slider (doltech parity)', () => {
  it('3 banner slides + 3 dots, dot đầu active (accent)', async () => {
    stubAuthFetch();
    await renderAnonymous();

    const banner = screen.getByRole('region', { name: 'Giới thiệu' });
    expect(banner).toBeInTheDocument();
    const dots = banner.querySelectorAll('span.size-2');
    expect(dots).toHaveLength(3);
    expect(dots[0]).toHaveClass('bg-accent');
  });
});
