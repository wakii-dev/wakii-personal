import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Windows-safe absolute path (URL.pathname cho ra /C:/... sai trên win32)
const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    // Renderers (question/src/renderers) import react + @wakii/ui-kit — alias
    // về node_modules của fe-shared (devDeps catalog-pinned 19.3.0, cùng pin
    // với shell/remotes nên runtime không duplicate React singleton).
    alias: {
      react: path.resolve(rootDir, 'node_modules/react'),
      'react-dom': path.resolve(rootDir, 'node_modules/react-dom'),
      'react/jsx-runtime': path.resolve(rootDir, 'node_modules/react/jsx-runtime'),
    },
  },
  // JSX renderers (không tsconfig jsx cũ cho schema specs) — automatic runtime,
  // không thì esbuild rơi về classic "React.createElement" → "React is not defined"
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    globals: true,
    // Schema/legacy-map specs = node thuần; specs .tsx (renderers) = jsdom
    environment: 'node',
    environmentMatchGlobs: [['question/**/*.spec.tsx', 'jsdom'], ['question-editor/**/*.spec.tsx', 'jsdom']],
    setupFiles: ['./tests/setup.ts'],
  },
});
