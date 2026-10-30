import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Windows-safe absolute path (URL.pathname yields /C:/... which is wrong on win32)
const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // stub the build-time env (rspack DefinePlugin) for unit tests — tests mock fetch so base is ''
  define: {
    __API_BASE_URL__: "''",
  },
  resolve: {
    // fe-shared src/ui imports 'react' but the package does not declare it — vitest
    // resolving from the fe-shared file would miss this package's react. Alias to the
    // local node_modules (the app/remotes/tasks/vitest.config.ts pattern).
    alias: {
      react: path.resolve(rootDir, 'node_modules/react'),
      'react-dom': path.resolve(rootDir, 'node_modules/react-dom'),
      'react/jsx-runtime': path.resolve(rootDir, 'node_modules/react/jsx-runtime'),
    },
  },
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
  },
});
