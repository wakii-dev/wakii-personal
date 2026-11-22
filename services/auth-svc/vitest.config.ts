// vitest.config.ts — auth-svc (Slice 2 §15 T1 bổ sung cấu hình, không đổi behavior unit).
// 2 integration suite (repo.drizzle + sessions.drizzle) đều chạy migration lúc
// beforeAll trên CÙNG DB test — song song trên DB mới = race CREATE TABLE
// (0000_init không có IF NOT EXISTS). Khi DB test có mặt
// (AUTH_SVC_TEST_DATABASE_URL — CI services-auth-svc.yml cấp qua service
// container) → chạy tuần tự; không DB → song song như mặc định (verify:quick).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: !process.env.AUTH_SVC_TEST_DATABASE_URL,
  },
});
