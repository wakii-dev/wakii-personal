// Test utils — wrapper QueryClientProvider cho component dùng useQuery/useMutation
// (mirror app/remotes/activity/tests/test-utils.tsx). retry:false — test fail hiển thị
// tức thì, không chờ retry.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

export function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}
