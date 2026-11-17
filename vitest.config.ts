// HOI-59 SF-2 REDO — wt-local vitest config: chỉ chạy team-chat renderer tests trong worktree.
// Node_modules symlink từ repo chính; setup files + dark switches từ repo chính (đường tuyệt đối).
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

const MAIN_REPO = '/Users/hoivu/Desktop/projects/orca'
const root = import.meta.dirname

export default defineConfig({
  resolve: {
    alias: [
      { find: '@renderer', replacement: resolve(root, 'src/renderer/src') },
      { find: '@', replacement: resolve(root, 'src/renderer/src') },
      { find: 'fs/promises', replacement: 'node:fs/promises' },
      { find: 'fs', replacement: 'node:fs' },
      { find: 'os', replacement: 'node:os' }
    ]
  },
  define: {
    ORCA_FEATURE_WALL_ENABLED: 'true',
    ORCA_BUILD_COMMIT: JSON.stringify('0'.repeat(40)),
    ...createRequire(import.meta.url)(
      resolve(MAIN_REPO, 'config/dark-build-switches.cjs')
    ).turnedOnDarkBuildDefines()
  },
  test: {
    environment: 'happy-dom',
    setupFiles: [resolve(root, 'config/scripts/test-runtime/dom/vitest-dom-setup.ts')],
    include: [
      'src/renderer/src/components/right-sidebar/team-chat/**/*.test.tsx',
      'src/renderer/src/components/right-sidebar/team-chat/**/*.test.ts',
      'src/main/ipc/team-chat.test.ts'
    ],
    server: { deps: { inline: ['zod'] } },
    execArgv: ['--no-experimental-webstorage', '--expose-gc'],
    hookTimeout: 60_000,
    testTimeout: 30_000
  }
})
