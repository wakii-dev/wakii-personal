import { defineConfig } from 'vitest/config';

// Package config/logic thuần (chưa có UI) — environment node, không setup file.
// fe-shared/question là workspace-linked dep → Vite tự inline linked packages
// (transform TS source trực tiếp, như remotes/tasks import fe-shared).
// HOI-7: thêm `.spec.tsx` — vertical TOEIC mang contract test trong file .tsx
// (environment vẫn node: spec chỉ assert pure model, không mount React).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'src/**/*.spec.tsx'],
  },
});
