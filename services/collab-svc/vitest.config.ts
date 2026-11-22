// vitest — plain Node engine tests (no DOM, no real network/redis).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
  },
});
