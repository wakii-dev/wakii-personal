---
paths:
  - 'team-ops/**'
  - 'targeted-testing'
---

# Targeted Testing — map path-group → lệnh test nhanh (team-ops)

> Nguồn: QA sweep mason 29/11 — mọi con số đo thật trên máy dev (HEAD `dd1f8017fc5`),
> CEO duyệt commit thành rule cùng ngày. Script trợ giúp: `scripts/test-targeted.mjs`.

1. Trước khi chạy test, kiểm load máy: load > 10 thì mọi con thời gian dưới đây nhân thêm
   vài lần — chờ hoặc báo room, đừng kết luận test chậm.
2. Chọn lệnh theo path-group của file vừa sửa (script tự map: `node scripts/test-targeted.mjs`):

| Path-group                                                         | Lệnh                                                                 | Thời gian (load < 10)                       |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------- |
| Bất kỳ diff nhỏ                                                    | `pnpm test:changed`                                                  | 1–3 phút                                    |
| `src/main/bots/**`                                                 | `npx vitest run --config config/vitest.config.ts src/main/bots`      | ~6–7 phút (1169 tests / 130 files, đo 403s) |
| `src/main/team-chat/**`                                            | `npx vitest run --config config/vitest.config.ts src/main/team-chat` | vài phút                                    |
| `src/renderer/**` logic thuần                                      | `npx vitest run --config config/vitest.config.ts src/renderer/<dir>` | tuỳ dir                                     |
| Typecheck toàn project                                             | `pnpm typecheck`                                                     | vài phút (song song project)                |
| Lint vùng vừa sửa                                                  | `pnpm lint` (chỉ changed-checks)                                     | ~1 phút                                     |
| Golden journey UI (source-control / worktree / editor / agent-tui) | xem điều 3                                                           | 35.8s / 3 suite (sau khi có build)          |
| i18n en/vi parity                                                  | `pnpm verify:localization-catalogs`                                  | giây                                        |
| kit.json rehash                                                    | `pnpm kit:rehash-check`                                              | giây                                        |
| Smoke runtime daemon                                               | `pnpm smoke:serve-terminal` / `pnpm smoke:orcad-terminal`            | chưa đo chuẩn                               |

3. E2E golden PHẢI build riêng mode e2e trước: `npx electron-vite build --mode e2e`
   (~10–20 phút, 1 lần). Sau đó `SKIP_BUILD=1 npx playwright test <spec>
   --config tests/playwright.config.ts --project electron-headless --workers=1`.
   TUYỆT ĐỐI không chạy e2e trên output của `pnpm build:electron-vite` thường —
   preload không expose `window.__store`, mọi golden suite chết cùng một seam ở
   `tests/e2e/desktop/electron-fixtures/orca-app.ts:225` (6 suite false-fail ngày 29/11).

4. Thứ tự chuẩn cho mỗi dispatch: (1) `pnpm lint` + `pnpm test:changed` → (2) vitest
   path-group cụ thể → (3) `pnpm typecheck` → (4) e2e golden chỉ khi đụng renderer/runtime lớn.
   Đổi file i18n hoặc kit thì thêm 2 lệnh giây-level ở bảng.

5. Chạy test từ worktree copy, không đụng tree chính (xem [single-writer](single-writer.md)).

Ví dụ:

- WRONG: sửa 2 file trong `src/main/bots/`, chạy `pnpm test` full suite 30+ phút, hoặc chạy
  e2e golden trên build thường rồi kết luận "6 suite fail = bug sản phẩm".
- CORRECT: `node scripts/test-targeted.mjs` → ra đúng lệnh vitest scoped ~6 phút; đụng renderer
  mới build `--mode e2e` rồi chạy golden 35s.
