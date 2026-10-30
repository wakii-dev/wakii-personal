# Evidence — S2-T3 Gateway dual-issuer + auth-bridge (task_e6b1cb59e5e3)

> Ngày: 2026-10-31 · Branch: `s2-t3-bridge` · Master plan §15 Slice 2 Task 3
> Worker: forge (Orca dispatch). Verify CHẠY THẬT — output gốc trong transcript
> dispatch; lệnh tái lập ghi ở mỗi mục. Commit 1: khung brief; Commit 2: ENRICH
> captain (dev-mode firebase, port 3005, token bucket in-app, compose-up DoD,
> tri-issuer fix).

## Phạm vi đã làm

| Brief step | Deliverable |
|---|---|
| Step 1 — gateway dual-issuer | **auth_request → sidecar jwt-check** (`platform/gateway/jwt-check.js`, compose-internal :8092) — biến thể sidecar thay vì njs: `nginx:1.27-alpine` stock đã mang `--with-http_auth_request_module` (verify `nginx -V`), không phải rebuild image gateway. Decode-only issuer+exp (token-contract §6 — gateway vẫn không phải biên bảo mật). **Tất cả presence zones** (`tasks/users/activity` + 3 gen services + `exams` ×2) thêm `auth_request /_jwt_presence`. Fail-closed (ADR-0005): sidecar chết → 503, không request nào lọt. **Issuer chấp nhận (3 — xem §ENRICH mục 1): `auth-mock` (v2 đang sống) + `wakii-auth` (S2) + `securetoken.google.com/*` (firebase, đến S6; strict theo `FB_PROJECT_ID` khi set).** |
| Step 2 — auth-bridge exchange | `services/auth-bridge/` (Fastify+TS+Drizzle, standalone lockfile như auth-svc, port **3005** theo ENRICH): `POST /api/auth/v1/exchange` — Firebase ID token verify RS256 JWKS Google (jose, self-heal khi Google rotate kid) → find-or-create user theo firebase_uid (① theo uid ② adopt theo email ③ tạo SSO-only `password_hash NULL`) → session 30d `auth.sessions` → wakii JWT HS256 `iss=wakii-auth` TTL 15m. **Rate-limit 2 lớp** (ENRICH): gateway `limit_req zone=bridge` 5r/s burst 10 → `@rate_limited_bridge` 429 + **token bucket in-memory** trong bridge (`src/rate-limit.ts`, cùng tham số) cho đường không qua gateway. Audit MỌI attempt vào `auth.audit_events`. Contract-first: `contracts/openapi/auth-bridge.yaml` v0.1.0 (spectral 0 error). |
| Step 3 — tests | Ma trận 4 case 2 tầng: `node --test platform/gateway/` (**19/19 pass**) + vitest auth-bridge (**30 pass**, 4 integration skip khi không DB) + build tsc + docker build image. |

## ENRICH captain — đối chiếu 6 điểm

1. **njs vs sidecar vs extend auth-svc** — ENRICH nghiêng về "ít moving parts:
   extend auth-svc verify path", nhưng tiền đề ("presence-check hiện tại là
   auth_request → auth-svc") KHÔNG đúng thực tế repo (presence-check là `if`
   inline — conventions/08 rule 4; không có auth_request nào trước T3), và
   master plan §3 roster ghi auth-svc "sees only login/refresh" (presence AT
   gateway) + §4 tree đặt file `platform/gateway/jwt-check.js` đúng nơi này.
   → **Giữ sidecar** (tái sử dụng được ý "ít moving parts" vì jwt-check 0-dep,
   không build, mount như gateway mount conf; chết cùng S6 không đụng auth-svc).
2. **Firebase KHÔNG cần project** (JWKS Google là global) — làm đúng: bridge +
   jwt-check **DEV mode khi `FB_PROJECT_ID` unset**: signature-only + warn lúc
   boot; SET env → strict iss/aud (cutover Task 5, CHỜ-BẠN #2). Ghi trong README
   + `.env.example`. Dùng endpoint JWK (`service_accounts/v1/jwk/...`) — cùng
   bộ key với URL x509 trong ENRICH, đúng format cho jose.
3. **Chassis pdf-svc + port 3005** — chassis Fastify theo pattern auth-svc
   (bridge có DB read/write nên auth-svc là template gần nhất); port **3005**
   sweep đủ 4+ nơi (conventions/05 · .env.example · compose · README · Dockerfile
   · nginx upstream · code default).
4. **nginx -t xanh trước commit** — pass (`nginx -V` có auth_request_module;
   `nginx -t` syntax ok trên conf mới + legacy-mirror).
5. **Tests fixture-key** — RS256 keypair sinh lúc test + JWKS fixture qua http
   server cục bộ (không commit key nào); production path (remote JWKS Google)
   chỉ đổi URL env.
6. **DoD a–e** — bảng dưới.

## Verify thật (output gốc 2026-10-31)

### 1. DoD (a)+(c) ma trận qua gateway THẬT trên :8080 (compose 19 container, project `wakii-s2t3` — volume RIÊNG, init chạy đủ role `auth_bridge`; đã `down -v` dọn sạch, KHÔNG đụng `wakii_pgdata` của máy)

| Case | jwt-check `/check` (đích auth_request) | Qua gateway :8080 → node-svc |
|---|---|---|
| **fb-token** (fixture RS256, `iss=…wakii-demo`) | **204** | 401 **từ node-svc** "Missing or invalid JWT" — lớp 2 pin `auth-mock` (token-contract §6/§9: service-side dual-issuer là step riêng sau T3) |
| **wakii-token** (auth-svc `/v1/login` thật) | **204** | 401 lớp-2 như trên |
| **wakii-token từ BRIDGE** (exchange trả ra) | **204** | — |
| **auth-mock** (v2 login shell — hiện trạng) | **204** | **200 `{"items":[],"total":0}`** — legacy KHÔNG break (DoD e) |
| expired | **401** | 401 envelope `UNAUTHORIZED` tại gateway |
| garbage | **401** | 401 envelope tại gateway |

(Đợt 1 chưa có issuer `auth-mock` trong sidecar: v2 token bị gateway chặn 401 →
**tri-issuer fix** — dual-issuer của master plan viết cho thế giới đã có firebase
làm issuer cũ; repo này issuer cũ đang sống là `auth-mock`, bỏ nó = break shell/e2e.)

### 2. DoD (b) exchange QUA :8080 (fixture JWKS container trên network compose)

`POST :8080/api/auth/v1/exchange {"idToken": <fb fixture>}` → **200**
`{"user":{"id":"5147ad0e-…","email":"legacy@dol.vn","displayName":"Legacy User","roles":["user"]}, …}`
— claims: `iss=wakii-auth`, ttl 900s. DB stack: `auth.users` row SSO-only
(`password_hash IS NULL`, firebase_uid đúng) + `audit_events`: exchange ×1,
login ×1. Token bridge trả ra → jwt-check **204** (chuỗi legacy-app khép kín).

### 3. DoD (e) legacy additive

`POST :8080/api/auth/login` alice@demo.local → **200**, claims `iss=auth-mock`,
roles `["admin"]` (v2); `/api/auth/v1/login` cùng account → **200**, `iss=wakii-auth`
ttl 900s (S2) — 2 surface sống song song; route exact exchange không đụng prefix
auth khác (`/api/auth/v1/login` vẫn → auth-svc).

### 4. Rate limit

- Gateway: 15 POST `/api/auth/v1/exchange` liên tiếp (rig) → `200 ×11` rồi `429 ×4`
  envelope `RATE_LIMITED` ("…auth-bridge rate guard (5 r/s)").
- Bridge in-app bucket (lớp 2 — ENRICH): vitest `11 request nhanh → #11+ 429`,
  refill 5/s, bucket theo IP, sweep 10 phút.
  ⚠️ Bài học ghi trong code: Fastify 5 coi hook sync non-done là callback-style →
  treo request; preHandler PHẢI async (bắt được nhờ test timeout 5000ms).

### 5. Config + contract + suites gates

- `nginx -t`: `syntax is ok / test is successful` (conf mới + legacy-mirror).
- `pnpm lint:contracts`: **0 error**. `docker compose config -q`: valid.
- `node --test platform/gateway/`: **19 pass** · `pnpm --filter auth-bridge test`:
  **30 pass** + `build` (tsc) exit 0 · `pnpm --filter auth-svc test`: **46 pass** (không đụng — DoD c).
- `verify:quick` (**2 lần**, trước + sau ENRICH): **9/9 PASS** exit 0.
- `pnpm install --frozen-lockfile` root: green (auth-bridge vào workspace + regen lockfile).
- Docker image auth-bridge build OK (Dockerfile conventions/01, standalone lockfile).

## Files

- `platform/gateway/jwt-check.js` + `jwt-check.test.js` (MỚI — sidecar tri-issuer + matrix)
- `platform/gateway/nginx/nginx.conf` (auth zones + `/_jwt_presence` + route exchange + `@rate_limited_bridge` + zone `bridge`)
- `services/auth-bridge/**` (MỚI — service + tests + Dockerfile + README)
- `contracts/openapi/auth-bridge.yaml` (MỚI — contract)
- `platform/docker-compose.yml` (+jwt-check +auth-bridge +depends_on, header log)
- `platform/postgres/init/02-auth-bridge.sh` (MỚI — role `auth_bridge` DML-only qua default privileges FOR auth_svc)
- `platform/.env.example` (`AUTH_BRIDGE_*`, `FB_PROJECT_ID` DEV-mode semantics, `FIREBASE_JWKS_URL`)
  · `platform/conventions/05-ports.md` (+3005/8092) · `platform/conventions/08-gateway-and-remotes.md`
  (route row + rule 5) · `README.md` (ports)
- `scripts/generators/lib/nginx.mjs` (template gen thêm auth_request — gen lần sau không drift)
  · `pnpm-workspace.yaml` + `pnpm-lock.yaml` (+auth-bridge)

## Ghi chú cho task sau

- **T4 (shell login)**: wakii token ĐÃ qua gateway (matrix trên) nhưng node-svc
  vẫn 401 ở lớp 2 (pin auth-mock) — service-side dual-issuer acceptance là step
  riêng theo token-contract §9/§8 (iss-rename cluster), KHÔNG thuộc T3.
- **CHỜ-BẠN #2**: có project thật → set `FB_PROJECT_ID` trong `platform/.env`
  (jwt-check + bridge strict iss/aud), KHÔNG đổi code. DEV mode đang warn lúc boot.
- **Volume cũ** (`wakii_pgdata` của máy): thiếu role `auth_bridge` (init chạy
  trước khi có 02-auth-bridge.sh) → `docker compose down -v` 1 lần rồi up lại
  (gotcha CLAUDE.md, precedent role `auth_svc` SF-5) — cần owner/chịu mất data
  dev hiện có, worker không tự xoá.
- **S6 xoá bridge**: 1 block nginx (`= /api/auth/v1/exchange`) + entry compose +
  role `auth_bridge` + nhánh issuer Firebase trong `jwt-check.js` (§15 T5 Step 1).
- Câu hỏi mở cho captain (không chặn): nếu muốn gateway ĐẨY issuer đã accept xuống
  service dưới dạng header (`auth_request_set` + `X-Gateway-Issuer`) để node-svc
  chuyển verify theo header — để lại làm cùng step service-side dual-issuer.
