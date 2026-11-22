import { Navigate, useLocation } from 'react-router';
import type { ReactElement } from 'react';
import { Spinner } from '@wakii/ui-kit';
import { useAppSelector } from '../auth/store';

/**
 * Gate route theo redux session slice (S2-T4): trạng thái do bootstrapSession
 * (re-hydrate từ refresh cookie) + login/logout thunks quyết định — KHÔNG còn đọc
 * tokenStorage (flow legacy v2). 'booting' → spinner (đợi cookie check xong đã,
 * tránh redirect /login khi F5 trang sâu); 'anonymous' → redirect giữ deep-link;
 * 'authenticated' → render children.
 */
export function RequireAuth({ children }: { children: ReactElement }) {
  const location = useLocation();
  const status = useAppSelector((s) => s.session.status);

  if (status === 'booting') {
    return (
      <section className="flex min-h-[50vh] items-center justify-center">
        <Spinner label="Đang kiểm tra phiên đăng nhập" size="large" />
      </section>
    );
  }
  if (status !== 'authenticated') {
    // giữ cả search + pathname — login xong quay lại đúng deep-link
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
}
