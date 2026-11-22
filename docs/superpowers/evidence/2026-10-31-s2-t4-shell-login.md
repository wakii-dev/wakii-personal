# Evidence — S2-T4 shell login (master plan §15 Slice 2 Task 4) — 2026-10-31

> Branch `s2-t4-shell-login` · commit `5a3d771` · Worker: dispatched (Orca, task_80e5ac111d0c)
> Verify CHẠY THẬT — lệnh tái lập ghi ở mỗi mục. Runbook: `docs/runbooks/s2-t4-shell-login.md`.

## Phạm vi đã làm (đối chiếu brief)

| Brief step | Deliverable |
|---|---|
| Step 1 — auth-client, access memory-only, refresh httpOnly cookie | `app/shared/auth-client/src/` export `@wakii/fe-shared/auth-client` (S0 lib family, subpath precedent `./question` — question cũng export kiểu này). Access token giữ trên **globalThis** (fe-shared KHÔNG phải MF shared singleton → mỗi bundle 1 module copy; globalThis là điểm chia sẻ duy nhất cùng JS realm — remotes đọc được token của shell, 0 đổi config MF). Refresh = cookie `wakii_rt` (`HttpOnly; SameSite=Lax; Secure; Path=/api/auth/v1; Max-Age=2592000`) do auth-svc Set-Cookie; client KHÔNG đọc/luư refresh token — không localStorage ở bất kỳ đường nào. `Secure` env `AUTH_COOKIE_SECURE` (default ĐÚNG spec = bật; tắt chỉ cho staging plain-http ngoài localhost). |
| Step 2 — redux session slice (profile + roles), KHÔNG whitelist persist | `app/shell/src/auth/session-slice.ts` + `store.ts` (`makeStore()` — §14.2 one-store-owned-by-shell; redux-persist CỐ TÌNH chưa cài — whitelist chỉ có ý nghĩa khi prefs/drafts slices xuất hiện ở S3, session không bao giờ vào persist). Re-hydrate: `bootstrapSession()` dispatch 1 lần tại AppRoutes mount → `POST /v1/refresh` (cookie) → `{user, accessToken}` (user là field MỚI v0.4.0 để không phải gọi thứ 2). Status `booting` → RequireAuth spinner thay vì redirect-sớm (bỏ flash login khi F5 deep-link). |
| Step 3 — proof 2 flow cùng account | `scripts/smoke/s2-t4-proof.sh` qua gateway :8080 + screenshots browser — kết quả §3 dưới; runbook §3–§6. |

## Điều chỉn so với chữ brief (có chủ ý)

1. **Path cookie `/api/auth/v1`** (brief viết `Path=/auth/v1/refresh`) — URL space của repo
   là `/api/auth/v1/*` (conventions/08; gateway không strip prefix). Path phủ rộng hơn đúng
   1 đoạn để `/v1/logout` đọc được cookie (Path=/api/auth/v1/refresh thuần thì logout
   cookie-only bất khả thi — logout cần revoke session server-side).
2. **`/v1/refresh` trả thêm `user`** (auth.yaml v0.4.0) — Step 2 re-hydrate cần profile;
   access JWT S2 chỉ có sub/roles (không email/displayName), thiếu field này thì phải thêm
   endpoint /me (mặt bằng API to hơn). Additive — T1 tests chỉ cần cập nhận exact-keys.
3. **Body refreshToken GIỮ (compat) + cookie THẮNG khi cả hai có** — e2e.sh + rehearsal
   smoke + schemathesis không vỡ; FE (`auth-client`) bỏ qua trường body, KHÔNG lưu.
4. **Register không có trên surface v1** — login page mới bỏ tab Đăng ký (S2 = migration
   login-only); API v2 register vẫn sống (legacy untouched).
5. **UI login theo doltech `LmsStudentLogin`** (user directive 2026-10-31): 2 cột ≥1120px
   (info + banner), auto-slider 3.25s + dots, heading "Đăng nhập vào …" + helper — form
   email/password thay Google button (auth-svc v1 là password; SSO Google sẽ qua bridge sau).
   Tokens ui-kit (không hex), Spinner/Field/Input/Button/Alert kit, motion crossfade.

## Sweep ngoài 2 file brief (kiểu T3 — cần thiết để bước nào cũng chạy thật)

- `services/auth-svc/**`: cookie + user-in-refresh (không có thì Step 1 là no-op) — env,
  CORS credentials, sessions.ts, tests; **contracts** auth.yaml v0.4.0 + token-contract §9
  (Nguyên tắc vàng #1 — spec trước, code theo sau, spectral 0 error).
- `app/remotes/{tasks,activity,ai-mock-test}/src/api.ts` + 4 rspack configs (TS include
  auth-client/src): trong-shell remote đọc token từ memory adapter — nếu không, 4 trang
  (tasks/activity/ai-mock-test/exam) mất Authorization sau login mới → 401 (phá demo
  student-flow = mục tiêu program). Legacy localStorage KHÔNG bị ghi bởi flow mới.

## Verify thật (unit — output gốc trong transcript dispatch)

- `bash scripts/verify-quick.sh` — **18/18 PASS** (gitleaks · shell typecheck+test+build ·
  3 remotes typecheck+test+build · fe-shared test · auth-svc test · spectral).
- auth-svc: **52/52** (+6 suite cookie: Set-Cookie attrs, refresh cookie-only, logout
  clear-cookie, cookie-wins-body, AUTH_COOKIE_SECURE=0, thiếu-cả-hai → 401).
- auth-client: **17/17** (memory-only hard-rule localStorage, cookie single-flight N-call→1,
  withRefresh retry-token-mới, globalThis share xuyên bundle, adapter fallback legacy).
- shell: **62/62** — login.test.tsx viết lại S2 (booting spinner / authenticated redirect /
  hard-rule localStorage / banner dots), integration 3 flow qua session redux, shell-chrome
  logout v1, a11y focus giữ contract.
- lint:contracts **0 error** (2 warning cũ ai-grading-svc — ngoài phạm vi, thấy từ T1).

## Proof trên stack compose (Step 3) — **ALL GREEN 17/17**

> Sự cố môi trường: Docker Desktop máy dev swap-thrash (VM kill-loop) — isolated
> project `wakii-s2t4` (đã build đủ 16 service) bị THÁO theo chỉ đạo captain vì nhân
> đôi tải memory. Proof chạy TRỰC TIẾP trên stack chính `wakii` :8080: image
> auth-svc + shell build từ branch này (marker `wakii_rt` / `Đăng nhập vào Boilerplate`
> verify TRONG image trước khi recreate), recreate từ main checkout
> (/Users/hoivu/Documents/wakii) để giữ nguyên secrets của stack. Sau merge captain
> rebuild 2 image từ main là về trạng thái chuẩn.

- `S2T4_PROJECT=wakii bash scripts/smoke/s2-t4-proof.sh` → **PASS=17 FAIL=0**:
  readyz · firebase_uid join alice (`aliceProofUid001`, argon2 GIỮ NGUYÊN) ·
  v2 login 200 `iss=auth-mock` · v1 login 200 `iss=wakii-auth` + cookie `wakii_rt`
  httpOnly (curl jar) · v1 refresh COOKIE-ONLY 200 + `user` · v2 vẫn 200 sau khi v1
  rotate · logout cookie-only 204 + refresh sau logout 401 · audit_events
  (login×2 logout×2 refresh×2 refresh_fail×2).
- Browser (Chromium headless — `app/shared/scripts/s2-t4-screenshots.mjs`): login page
  doltech layout → login → nav chip `alice@demo.local` → **hard rule §14.1-3 PASS**
  (localStorage 0 key, `document.cookie` không lộ gì; cookie `wakii_rt`
  `{httpOnly, SameSite: Lax, Secure, Path: /api/auth/v1}`) → F5 vẫn login (re-hydrate).
  5 PNG trong `docs/superpowers/evidence/s2-t4-*.png` — bảng ở runbook §6.
- ⚠️ Giới hạn môi trường: "legacy lms-student" của doltech KHÔNG chạy được ở đây (repo
  legacy riêng — goal-state CHỜ-OWNER #4 BE repo; app Next + Firebase backend riêng) —
  proof dùng legacy surface v2 của chính repo (auth-mock issuer) làm đại diện "flow cũ
  không vỡ": cùng account (firebase_uid join trên CÙNG row), cùng gateway, cùng thời
  điểm. Production-grade proof cả 2 app là việc Task 5 cutover + staging thật.
- Dữ liệu đã chạm DB demo của stack chính: `auth.users.alice@demo.local.firebase_uid =
  'aliceProofUid001'` (additive, hash không đổi) + audit_events rows từ proof.

## Files

- `contracts/openapi/auth.yaml` (v0.4.0) · `contracts/auth/token-contract.md` (§9)
- `services/auth-svc/src/{env,sessions,app}.ts` + `sessions.test.ts` · `platform/.env.example`
- `app/shared/auth-client/**` (MỚI) · `app/shared/package.json` (exports subpath)
- `app/shell/src/auth/{login.tsx,session-slice.ts,store.ts}` (MỚI) · `api.ts` · `App.tsx` ·
  `components/{RequireAuth,NavBar}.tsx` · `exam-api.ts` · xoá `pages/LoginPage.tsx`
- `app/remotes/*/src/api.ts` + `rspack.config.mjs` ×4 · `app/shell/package.json` (RTK)
- `scripts/smoke/s2-t4-proof.sh` (MỚI) · `app/shared/scripts/s2-t4-screenshots.mjs` (MỚI) ·
  `docs/runbooks/s2-t4-shell-login.md` (MỚI) · `docs/superpowers/evidence/s2-t4-*.png` (5 shot)
- `pnpm-lock.yaml` (@reduxjs/toolkit + react-redux vào shell)
