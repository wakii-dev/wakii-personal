import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { Layout } from '../src/components/Layout';
import { makeStore } from '../src/auth/store';
import { TEST_USER } from './support-user';

// Shell chrome (SF-2): nav active state + brand + HomePage dashboard.
// S2-T4: nav đọc user từ redux session slice — NavBar cần Provider(store);
// authenticated state qua bootstrap THẬT (stub /v1/refresh 200) — không seed tay.
// A11y baseline (skip link/focus) đã có a11y.test.tsx — file này chỉ surface mới.

/** Stub refresh: 200 session (authenticated) hoặc 401 (anonymous). */
function stubRefresh(authenticated: boolean) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        authenticated
          ? new Response(
              JSON.stringify({
                user: TEST_USER,
                accessToken: `.${btoa(JSON.stringify({ sub: 'u1', roles: ['admin'], exp: Math.floor(Date.now() / 1000) + 900 }))}.sig`,
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            )
          : new Response(
              JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'no session', requestId: null, details: null } }),
              { status: 401 },
            ),
      ),
    ),
  );
}

afterEach(() => {
  cleanup();
  authTokenStorage.clearToken();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('NavBar active state', () => {
  it('link của route đang đứng có aria-current="page", link khác không', () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/tasks']}>
          <Layout />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Activity' })).not.toHaveAttribute('aria-current');
  });

  it('đổi route → active chuyển theo (Trang chủ active ở "/")', () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <Layout />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tasks' })).not.toHaveAttribute('aria-current');
  });

  it('nav hiển thị brand Boilerplate', () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <Layout />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByText('Boilerplate')).toBeInTheDocument();
  });

  it('session authenticated → nav chip email + initial từ profile (S2 — không decode claims)', async () => {
    stubRefresh(true);
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </Provider>,
    );
    // bootstrap re-hydrate từ refresh cookie (stub 200) xong → chip hiện
    await waitFor(() => {
      expect(screen.getByTestId('nav-user')).toBeInTheDocument();
    });
    expect(screen.getByTestId('nav-user')).toHaveTextContent('alice@demo.local');
    expect(screen.getByTestId('nav-user')).toHaveTextContent('A'); // initial avatar
  });
});

describe('HomePage landing', () => {
  it('hero h1 landing + links Tasks/Activity (nav + bento/CTA — ≥2 link mỗi tên)', () => {
    stubRefresh(false);
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByRole('heading', { name: 'Ship full-stack, not tooling' })).toBeInTheDocument();
    // nav + hero CTA + bento + footer = ≥2 link cùng tên (regex gi anchor + footer)
    expect(screen.getAllByRole('link', { name: /Tasks/ }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole('link', { name: /Activity/ }).length).toBeGreaterThanOrEqual(2);
  });

  it('demo hints đọc được: alice@demo.local + fail@demo.local (saga 4b)', () => {
    stubRefresh(false);
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByText(/alice@demo\.local/)).toBeInTheDocument();
    expect(screen.getByText(/fail@demo\.local/)).toBeInTheDocument();
  });
});

describe('NavBar logout S2 (cookie wakii_rt + memory)', () => {
  it('Đăng xuất → POST /api/auth/v1/logout (cookie-only, body {}) + memory/legacy sạch + về login', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('bp.jwt', 'legacy-residue');
    window.localStorage.setItem('bp.rt', 'legacy-rt-residue');
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/v1/logout') {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      void init;
      // bootstrap re-hydrate — session authenticated trước khi logout
      return Promise.resolve(
        new Response(
          JSON.stringify({
            user: TEST_USER,
            accessToken: `.${btoa(JSON.stringify({ sub: 'u1', roles: ['admin'], exp: Math.floor(Date.now() / 1000) + 900 }))}.sig`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </Provider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('nav-user')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/auth/v1/logout', expect.objectContaining({ credentials: 'include' }));
    });
    expect(JSON.parse(String(fetchMock.mock.calls.find(([u]) => String(u) === '/api/auth/v1/logout')?.[1]?.body))).toEqual({});
    // logout dọn CẢ memory LẪN rác legacy trong localStorage
    expect(authTokenStorage.getToken()).toBeNull();
    expect(window.localStorage.getItem('bp.jwt')).toBeNull();
    expect(window.localStorage.getItem('bp.rt')).toBeNull();
    // về login + nav không còn user chip
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Đăng nhập vào Boilerplate' })).toBeInTheDocument();
    });
    expect(screen.queryByTestId('nav-user')).not.toBeInTheDocument();
  });
});
