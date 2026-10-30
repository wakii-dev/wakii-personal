# Runbook — S2-T4 Shell login qua auth-svc + legacy untouched proof (master plan §15 Slice 2 Task 4)

> Trạng thái 2026-10-31: code + unit suites xanh (auth-svc 52 · auth-client 17 · shell 62 ·
> 3 remotes 41/22/10 · shell build OK). Proof trên stack compose — số liệu ở §5.
> Production cutover là **Slice 2 Task 5** (runbook riêng `s2-cutover.md`, WAVE 4).

## 1. Những gì S2-T4 thay đổi

| Layer | Trước (legacy v2 — GIỮ NGUYÊN) | Sau (S2-T4, surface `/v1/*`) |
|---|---|---|
| Login FE | `pages/LoginPage.tsx` → fe-shared refresh-client → `POST /api/auth/login` | `src/auth/login.tsx` (UI theo doltech `LmsStudentLogin`) → `@wakii/fe-shared/auth-client` → `POST /api/auth/v1/login` |
| Access token FE | `localStorage['bp.jwt']` (TTL 30m) | **memory** (`globalThis`, chia sẻ shell↔remotes — §14.1-3) |
| Refresh token FE | `localStorage['bp.rt']` | **httpOnly cookie `wakii_rt`** (`HttpOnly; SameSite=Lax; Secure; Path=/api/auth/v1; Max-Age=2592000`) — auth-svc Set-Cookie, FE không chạm |
| Session state | decode JWT claims mỗi render | redux `session-slice` (profile + roles từ auth-svc), KHÔNG persist — re-hydrate từ cookie qua `bootstrapSession()` khi load app |
| Contract | auth.yaml v0.3.0 | **v0.4.0** — Set-Cookie + `/v1/refresh` nhận cookie HOẶC body + trả thêm `user` (additive, v2 không đổi) |

Client rule (token-contract.md §9): **không token nào vào localStorage** — access
chỉ sống trong RAM của tab (mất khi đóng tab, sống lại nhờ refresh cookie 30d);
refresh chỉ đi trong cookie httpOnly (JS không đọc được).

## 2. Firewall / cookie — điều kiện chạy

- Cookie `Secure` default BẬT. Browser tin `http://localhost` (trustworthy origin)
  nên compose proof :8080 chạy được không cần TLS; **Safari** thì không — staging
  plain-http ngoài localhost set `AUTH_COOKIE_SECURE=0` (platform/.env.example).
- CORS dev-native (:3000 → :8090): auth-svc bật `credentials: true` (origin vẫn
  danh sách tường minh — conventions/07 giữ deny-by-default).
- Không đổi nginx: `/api/auth` là route MỞ (entry login), cookie pass-through tự nhiên.

## 3. Chạy proof (stack compose, project riêng không đụng `wakii_pgdata` của máy)

```bash
cd platform && cp -n .env.example .env   # điền JWT_SECRET (đã làm — secret KHÔNG commit)
docker compose -p wakii-s2t4 --env-file .env up -d postgres kafka
# đợi kafka healthy rồi tạo topic TRƯỚC (orca.yaml run.compose.prep):
for topic in task-events task-events.dlq; do
  docker compose -p wakii-s2t4 --env-file .env exec -T kafka /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server localhost:9092 --create --if-not-exists --topic "$topic" \
    --partitions 1 --replication-factor 1
done
docker compose -p wakii-s2t4 --env-file .env up -d --build

# proof ma trận 2 surface + cookie rotation + audit (script mới S2-T4):
S2T4_PROJECT=wakii-s2t4 bash scripts/smoke/s2-t4-proof.sh
```

`firebase_uid` join trong proof: compose postgres là DB demo (users.json seed argon2),
nên script chạy ĐÚNG mệnh đề backfill của `import-firebase.ts` (`UPDATE … SET
firebase_uid … WHERE email = … AND firebase_uid IS NULL`, không đụng password_hash —
như nhánh "placeholder không đè hash sẵn có"). Đường production (NDJSON export →
import, sample-verify 100) đã gate ở rehearsal #1 (`docs/runbooks/s2-auth-rehearsal.md`)
và sẽ chạy lại ở Task 5 cutover.

## 4. Proof trên browser (screenshots §6)

1. Mở `http://localhost:8080` → điều hướng `/tasks` khi chưa login → redirect `/login`
   (spinner 'booting' trong lúc re-hydrate — không flash form).
2. Login `alice@demo.local` / `demo-password` → về trang đích, nav hiện email chip.
3. DevTools → Application:
   - **Cookies**: `wakii_rt` — HttpOnly ✓ SameSite=Lax ✓ Secure ✓ Path=/api/auth/v1 ✓
   - **Local Storage**: KHÔNG có `bp.jwt` / `bp.rt` (hard rule §14.1-3).
4. F5 → vẫn login (bootstrap re-hydrate từ cookie — session KHÔNG persist).
5. Đăng xuất → cookie bị xoá (Max-Age=0), về /login.

## 5. Kết quả proof (output thật — §3 + §4)

> Điền sau khi chạy — xem phần "Kết quả" trong evidence
> `docs/superpowers/evidence/2026-10-31-s2-t4-shell-login.md`.

## 6. Screenshots

| File | Nội dung |
|---|---|
| `docs/superpowers/evidence/s2-t4-login-page.png` | Trang login mới (layout doltech: info + banner slider dots) |
| `docs/superpowers/evidence/s2-t4-logged-in.png` | Sau login — nav chip email (session redux), trang chủ |
| `docs/superpowers/evidence/s2-t4-devtools-cookies.png` | DevTools: cookie `wakii_rt` httpOnly + localStorage TRỐNG token |
| `docs/superpowers/evidence/s2-t4-proof-matrix.png` | Terminal: `s2-t4-proof.sh` ALL GREEN (legacy v2 + v1 cùng account) |

## 7. Biết trước (out-of-scope có chủ ý — không phải bug)

- **In-shell remotes đọc token qua `authTokenStorage`** (memory-first, fallback ĐỌC
  legacy `bp.jwt`) — token chỉ sống 15m trong RAM; khi hết hạn mid-session, API call
  401 → shell pages dùng `withRefresh` single-flight tự nghỉ; remote pages hiện lỗi
  đến khi F5 (bootstrap re-hydrate). Client-contract centralized (§14.1-1) sẽ bỏ hẳn
  per-bundle token khi S1 làm generated clients.
- **Register không có trên surface v1** (S2 = migration login-only; auth.yaml v0.4.0
  định nghĩa login/refresh/logout). User demo mới tạo qua API v2 legacy (`/register`)
  — flow cũ giữ nguyên cho mục đích này đến S6.
- **node-svc layer-2 vẫn pin issuer `auth-mock`** (T3 evidence "Ghi chú cho task sau"):
  wakii token qua gateway nhưng call xuống node-svc bằng wakii JWT sẽ 401 ở lớp service
  — service-side dual-issuer là step riêng (token-contract §9/§8), KHÔNG thuộc T4.
