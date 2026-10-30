// Standalone render (split from index.tsx — async boundary RUNTIME-006). Debugging
// the remote standalone only (:4003). In-shell: the shell owns global styles/providers.
import '@wakii/ui-kit/styles/tokens.css';
import '@wakii/ui-kit/styles/base.css';
import './app.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AiMockTestPage } from './AiMockTestPage';

const container = document.getElementById('root');
if (!container) {
  throw new Error('#root is missing from index.html');
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

createRoot(container).render(
  // standalone has no host provider — wrap locally (in-shell the shell provides it, singletons shared)
  <StrictMode>
    <aside className="m-4 max-w-[720px] rounded-2 border border-line border-l-[3px] border-l-accent bg-s2 p-3 px-4 text-label text-ink2">
      <strong className="font-mono text-ink">Standalone debug — remote `ai-mock-test`</strong>
      <p className="mt-1">
        The real UI runs inside the shell (compose :8080, dev :3000). Add the slot for this
        remote in app/shell (Route + RemoteSlot + NavBar — registry conventions/08).
      </p>
    </aside>
    <QueryClientProvider client={queryClient}>
      <AiMockTestPage />
    </QueryClientProvider>
  </StrictMode>,
);
