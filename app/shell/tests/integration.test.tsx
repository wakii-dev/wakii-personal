import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { makeStore } from '../src/auth/store';

// Integration cross-cutting (plan T6): login → nav → remote-down fallback.
// S2-T4: login đi qua redux thunk loginSession → auth-client surface v1
// (/api/auth/v1/login, access memory + refresh cookie) — mock TẦNG fetch
// (timeoutFetch bind lazy nên vi.stubGlobal có hiệu lực); loadRemoteModule vẫn mock
// (remote down) — không mạng, không remote thật.
const loadRemoteModuleMock = vi.hoisted(() => vi.fn());
vi.mock('@wakii/fe-shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wakii/fe-shared')>();
  return { ...actual, loadRemoteModule: loadRemoteModuleMock };
});

const USER = { id: 'u1', email: 'alice@demo.local', displayName: 'Alice', roles: ['admin'] };

function stubAuthFetch() {
  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (String(input) === '/api/auth/v1/refresh') {
      // không cookie trong jsdom → anonymous (fetch stub không mang cookie jar)
      return Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'no session', requestId: null, details: null } }), { status: 401 }),
      );
    }
    if (String(input) === '/api/auth/v1/login' && body?.email === 'alice@demo.local') {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            user: USER,
            accessToken: `.${btoa(JSON.stringify({ sub: 'u1', roles: ['admin'], exp: Math.floor(Date.now() / 1000) + 900 }))}.sig`,
            refreshToken: 'rt-body-ignored',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    return Promise.resolve(new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'x', requestId: null, details: null } }), { status: 404 }));
  });
}

function renderApp(initialEntries: string[]) {
  return render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </Provider>,
  );
}

afterEach(() => {
  cleanup();
  // memory token trên globalThis phải clear — không thì test kế thừa session cũ
  authTokenStorage.clearToken();
  window.localStorage.clear();
  loadRemoteModuleMock.mockReset();
  vi.unstubAllGlobals();
});

describe('integration: login → nav → remote-down fallback (S2 session flow)', () => {
  it('login xong thấy email trên nav; vào /tasks remote down → fallback, app không crash', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubAuthFetch());
    loadRemoteModuleMock.mockRejectedValue(new Error('Remote "tasks" load failed'));

    renderApp(['/login']);

    // 1) login (booting → anonymous qua refresh 401 trước khi form hiện)
    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText('Email'), 'alice@demo.local');
    await user.type(screen.getByLabelText('Mật khẩu'), 'demo-password');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    // 2) về trang chủ (landing redesign — hero heading mới), nav hiện email từ session redux
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ship full-stack, not tooling' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('nav-user')).toHaveTextContent('alice@demo.local');

    // 3) nav sang /tasks — remote down → error boundary fallback (không trắng trang).
    // Landing thêm footer link cùng tên → nav là link đầu trong DOM.
    await user.click(screen.getAllByRole('link', { name: 'Tasks' })[0]!);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được phần tasks');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();

    // 4) app vẫn sống — nav hoạt động trở lại /activity cũng fallback tương tự
    await user.click(screen.getByRole('link', { name: 'Activity' }));
    const alert2 = await screen.findByRole('alert');
    expect(alert2).toHaveTextContent('Không tải được phần activity');
  });

  it('chưa login vào /tasks → redirect /login (sau khi bootstrap re-hydrate 401)', async () => {
    vi.stubGlobal('fetch', stubAuthFetch());
    renderApp(['/tasks']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Đăng nhập vào Boilerplate' })).toBeInTheDocument();
    });
  });

  it('login xong nav sang /ai-mock-test → slot load remote ai-mock-test (fallback khi remote down)', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubAuthFetch());
    loadRemoteModuleMock.mockRejectedValue(new Error('Remote "ai-mock-test" load failed'));

    renderApp(['/login']);

    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText('Email'), 'alice@demo.local');
    await user.type(screen.getByLabelText('Mật khẩu'), 'demo-password');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => {
      expect(screen.getByTestId('nav-user')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: 'AI Mock Test' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được phần ai-mock-test');
    // retry phải re-register ĐÚNG url build-time (BUG-2) — resolveRemoteUrl nhận tên mới
    expect(loadRemoteModuleMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'ai-mock-test' }),
      './AiMockTestPage',
      undefined,
    );
  });
});
