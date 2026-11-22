import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { makeStore } from '../src/auth/store';
import { TEST_USER } from './support-user';

// A11y baseline (spec slice mục 6 — CÓ TEST): skip link + route focus management.
// S2-T4: AppRoutes có SessionBootstrap (re-hydrate từ refresh cookie) + RequireAuth
// đọc redux session — mọi mount đều Provider(store mới) + stub fetch.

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
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('a11y baseline', () => {
  it('có skip link trỏ tới #main-content', () => {
    stubRefresh(false);
    renderApp(['/']);
    const skipLink = screen.getByRole('link', { name: 'Tới nội dung chính' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
  });

  it('main content tồn tại với id khớp skip link', () => {
    stubRefresh(false);
    renderApp(['/']);
    expect(document.getElementById('main-content')).toBeInTheDocument();
  });

  it('đổi route → focus chuyển vào main content (route focus management)', async () => {
    stubRefresh(true); // session authenticated — /tasks cho qua RequireAuth
    const user = userEvent.setup();
    renderApp(['/']);
    // đợi bootstrap re-hydrate xong (nav chip hiện) trước khi điều hướng
    await waitFor(() => {
      expect(screen.getByTestId('nav-user')).toBeInTheDocument();
    });
    // Landing có footer + nav cùng tên link → nav là link đầu trong DOM.
    const [tasksLink] = screen.getAllByRole('link', { name: 'Tasks' });
    await user.click(tasksLink!);
    await expect.poll(() => document.activeElement?.id, { timeout: 2000 }).toBe('main-content');
  });
});
