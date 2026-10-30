# scripts/ — Firebase → auth.users migration pipeline (S2, master plan §15 Task 2)

Hai bước, NDJSON là khớp nối (pipe được hoặc qua file):

```
Firebase Auth ──export-firebase.ts──▶ NDJSON (7 field) ──import-firebase.ts──▶ auth.users
```

## 1. Export (`export-firebase.ts`)

```bash
# từ services/auth-svc — cần service account JSON (Identity Platform bật
# "Password hash export", nếu không passwordHash về null cho mọi user)
FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts out.ndjson
# không FIREBASE_SERVICE_ACCOUNT_PATH → dùng ADC (GOOGLE_APPLICATION_CREDENTIALS / metadata)
# không output path → NDJSON ra stdout
```

> ⚠️ **CHỜ-BẠN (goal-state #2):** máy dev CHƯA có credential dev Firebase
> (không sa.json / ADC / gcloud) — live export chưa chạy lần nào. Khi có
> service account JSON chỉ cần chạy lại lệnh trên; **import pipeline không đổi**.
> Shape NDJSON: `uid, email, emailVerified, displayName, passwordHash,
> passwordSalt, customClaims` (thứ tự cố định, 1 user/l dòng).

## 2. Import (`import-firebase.ts`)

```bash
DATABASE_URL="postgres://auth_svc:<pw>@localhost:5432/boilerplate" \
  pnpm exec tsx scripts/import-firebase.ts out.ndjson
# không path → đọc stdin (pipe thẳng):
# FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts - \
#   | DATABASE_URL=... pnpm exec tsx scripts/import-firebase.ts -
```

Mapping NDJSON → `auth.users` (schema thật của epic auth-real — KHÔNG có cột
`firebase_uid`/`email_verified` như sketch master-plan Task 1):

| NDJSON | auth.users | Ghi chú |
|---|---|---|
| `uid` | `id` | uuid v5 deterministic từ uid — re-import giữ nguyên id (FK ổn định) |
| `email` | `email` | lowercase; **upsert key** (`users_email_unique`) |
| `displayName` | `display_name` | null → local-part(email) → uid (cột NOT NULL) |
| `customClaims.roles` | `roles` | khi là string[] non-empty, else default `{user}` |
| `passwordHash` | `password_hash` | blob scrypt NHƯ NGUYÊN (verify scrypt là task sau — login argon2 sẽ từ chối → an toàn); null → placeholder random không-login + đếm |
| `emailVerified` | — | BỎ QUA (bảng không có cột), đếm trong summary |
| `passwordSalt` | — | không lưu riêng (đã nằm trong blob hash của Firebase) |

Idempotent: `ON CONFLICT (email) DO UPDATE`; placeholder (hash null) KHÔNG BAO GIỜ
đè hash sẵn có của row — chỉ hash thật mới overwrite. Cả import chạy trong 1 tx
(all-or-nothing). Summary ra stderr; stdout không dùng.

## 3. Rehearsal (không cần credential)

Fixture đúng shape đầu ra của export:

```bash
DATABASE_URL=... pnpm exec tsx scripts/import-firebase.ts \
  scripts/fixtures/firebase-export-fixture.ndjson
# 5 user synthetic (@rehearsal.invalid): teacher role, multi-role, null displayName,
# null passwordHash — cover mọi nhánh mapping. DoD: SELECT count(*) FROM auth.users > 0.
# Chạy lại lần 2 = 0 INSERT (idempotent). Cleanup: DELETE ... WHERE email LIKE '%@rehearsal.invalid'.
```

Dry-run đã PASS 2026-10-30: INSERT 5 → count 10 → re-run UPDATE 5 → cleanup về 5
(evidence: `docs/superpowers/evidence/s2-firebase-import-dry-run.txt`).
Gates dev lưu ý: native postgres trên máy có thể chiếm `127.0.0.1:5432` trước
publish `*:5432` của Docker — nếu lỗi `role "auth_svc" does not exist` khi nối từ
host, dùng LAN IP (`ipconfig getifaddr en0`) thay cho `localhost`.

## Typecheck

`pnpm typecheck:scripts` (tsconfig.scripts.json quét `scripts/**/*.ts`).
