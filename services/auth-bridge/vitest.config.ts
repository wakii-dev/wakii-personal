// vitest.config.ts — auth-bridge (mirror auth-svc): suite integration
// (store.drizzle.integration) chỉ chạy khi có DB test — không DB → skip,
// unit suite vẫn song song như mặc định (verify:quick).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: !process.env.AUTH_BRIDGE_TEST_DATABASE_URL,
  },
});
