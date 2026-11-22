# Runbook — S3a exams cutover (T6 dual-write soak → T7 real exam → exit gate)

> **Trạng thái (2026-10-31):** mechanism ĐÃ LANDED local (flags default-off, mirror
> consumer, reconciliation job, unit tests PASS) — **cutover thật CHỜ-BẠN** theo
> R5 gate + captain brief: KHÔNG chạy thật trước khi có exam cycle hoàn tất +
> on-call + legacy bridge đứng lên. Mọi ô `[VERDICT: ___]` để trống cho ngày
> cutover thật — không tự điền.

Master plan §16 T6–T7 · conventions/06 (env) · 09 (outbox/consumer/DLQ) ·
ADR-0008 (legacy access seam). Code: `services/exams-svc/src/sync/` +
`scripts/reconciliation/exams-diff.ts`.

---

## 0. Flags + env (mặc định OFF — bật dần theo đúng thứ tự runbook này)

| Env | Mặc định | Ý nghĩa |
|---|---|---|
| `EXAMS_DUAL_WRITE` | `false` | Mirror consumer ghi attempt sang legacy (qua bridge). `true` BẮT BUỘC có `EXAMS_LEGACY_BRIDGE_URL` (boot fail-fast nếu thiếu). |
| `EXAMS_PILOT_STAGE` | `off` | Thang widen: `off → staff → one-percent → cohort → vertical` — KHÔNG nhảy cóc. |
| `EXAMS_PILOT_STAFF` | — | csv userId cho stage `staff`. |
| `EXAMS_PILOT_COHORT` | — | csv cohort id cho stage `cohort` (class/school). |
| `EXAMS_READ_SOURCE` | `legacy` | Nguồn đọc attempts: `legacy` trong soak; `new` chỉ khi vertical-wide (real exam). |
| `EXAMS_LEGACY_BRIDGE_URL` / `_TOKEN` | — | Bridge sang legacy doltech (**SEAM ADR-0008** — svc riêng pattern auth-bridge, legacy chưa có endpoint; `src/sync/legacy-bridge.ts` là contract). |

Flag flip = đổi env + restart exams-svc (local). Compose đã wire đủ 7 flag env
`platform/docker-compose.yml` (exams-svc environment, default-off) → flip bằng
biến lúc bấm lệnh, KHÔNG sửa .env:

```bash
EXAMS_DUAL_WRITE=true EXAMS_LEGACY_BRIDGE_URL=http://host.docker.internal:3099 \
  docker compose -f platform/docker-compose.yml --env-file platform/.env up -d exams-svc
```

Production: flag service — interface `CutoverFlags` giữ seam; mirror check flag
PER-MESSAGE nên off = instant (không rewind offset — `legacy-mirror.ts`).

## 1. Dual-write soak (T6 Step 2–3)

1. Bridge live → `EXAMS_DUAL_WRITE=true` + `EXAMS_LEGACY_BRIDGE_URL=…` → restart.
2. Smoke: submit 1 attempt (§3.5 flow) → `SELECT * FROM exams.legacy_mirror_log;`
   có row `mirrored`; legacy side có attempt tương ứng.
3. Mirror lỗi tạm → retry ×3 → `task-events.dlq` (`mirror_failed_after_retries`).
   Alert = log error JSON + DLQ consumer (wiring Sentry ở staging).
4. **Reconciliation nightly**: `pnpm --filter exams-svc reconcile` (cron ví dụ
   `0 2 * * *`). Exit `0` = ok/skipped · `1` = drift (ALERT) · `2` = error.
   Kết quả nằm ở `exams.reconciliation_results` — 1 row/lượt.
5. **Soak calendar floor (T6 Step 3): ≥ 6 tuần (exam cycles) HOẶC 2 tuần liên
   tiếp zero-diff — whichever LONGER.** Không rush: đây là điều kiện KHÔNG thể
   nén của slice. [VERDICT soak: ___ — CHỜ-BẠN]
6. ⚠️ Cửa sổ flag-off: attempt sinh lúc `EXAMS_DUAL_WRITE=false` KHÔNG mirror
   lùi (consumer no-op + commit — xem `contracts/events/exam-events.md`). Sau
   rollback muốn mirror lùi phải replay outbox — quyết định theo Incident, không
   làm mặc định.

## 2. Cohort widening (T7 Step 1)

Mỗi bước PHẢI qua **error-budget check** (Sentry error rate + p95 theo §12.4
paths) trước khi widen tiếp:

```
off → staff (EXAMS_PILOT_STAFF=…) → one-percent (hash bucket <100bp)
    → cohort (EXAMS_PILOT_COHORT=…) → vertical
```

Reads giữ `legacy` ở mọi bước này (soak). Ví dụ bước staff:
`EXAMS_PILOT_STAGE=staff EXAMS_PILOT_STAFF=qa-1,qa-2`.

## 3. First real exam on new stack (T7 Step 2) — **R5 GATE — CHỜ-BẠN**

> **Never before an exam cycle completes.** Cụm đề thật tiếp theo phải CHẠY
> XONG legacy bình thường rồi mới cutover cohort cho kỳ sau.
>
> **Điều kiện mở R5 (tất cả phải XANH mới được điền verdict)**: soak §1 đạt
> zero-diff · bridge legacy live + mirror lag ~0 (ADR-0008 mở endpoint) ·
> on-call staffed cả ngày kỳ thi + escalation path · Sentry error budget xanh
> 48h · drill §4 đã timed trên staging · `EXAMS_PILOT_STAGE=vertical` +
> `EXAMS_READ_SOURCE=new` đúng scope cohort kỳ thi. Verdict do captain +
> on-call ký cùng lúc, không tự điền.

Checklist ngày G (điền khi cutover thật):

- [ ] Soak đạt theo §1 (zero-diff 2 tuần liên tiếp) — [CHỜ-BẠN]
- [ ] Legacy bridge live + mirror lag ~0 — [CHỜ-BẠN]
- [ ] On-call staffed cả ngày kỳ thi + escalation path — [CHỜ-BẠN]
- [ ] Sentry error budget xanh 48h trước G — [CHỜ-BẠN]
- [ ] Rollback drill §4 đã rehearse + timed — [CHỜ-BẠN]
- [ ] `EXAMS_PILOT_STAGE=vertical EXAMS_READ_SOURCE=new` ĐÚNG scope cohort kỳ thi — [CHỜ-BẠN]

Trong kỳ: theo dõi p95 submit + score, mirror log/DLQ, reconciliation ad-hoc
(`pnpm --filter exams-svc reconcile`).

**[VERDICT first real exam: ___ — CHỜ-BẠN]**

## 4. Rollback = flag off + drill

Rollback luôn an toàn vì reads quay `legacy` — data consistent nhờ mirror đã
ghi legacy suốt soak:

1. `EXAMS_PILOT_STAGE=off EXAMS_READ_SOURCE=legacy EXAMS_DUAL_WRITE=false` → restart.
2. Verify: GET attempt trả từ legacy; mirror consumer no-op (log không tăng,
   offset vẫn commit); scoring vẫn chạy new-stack (không ảnh hưởng).
3. Reverse-writes (mirror) **giữ ON ≥ 4 tuần** sau cutover (T7 Step 3) — flag
   `EXAMS_DUAL_WRITE` KHÔNG tắt ở bước này. [VERDICT 4-week reverse-writes: ___ — CHỜ-BẠN]

**Drill rehearse được local** (không cần legacy thật) — TỰ ĐỘNG trong 1 lệnh:

```bash
bash scripts/smoke/s3a-rollback-drill.sh [--passes 3] [--skip-build]
```

Script làm trọn chuỗi mỗi pass: flag ON (dual-write + bridge URL) → recreate
exams-svc → submit → assert mirror đến stub + `legacy_mirror_log` → flag OFF
(bridge VẪN live — đúng trạng thái rollback thật, reads quay legacy) → submit →
assert zero mirror mới + zero DLQ `mirror_failed_after_retries` + reads legacy
(stub view) + fall-through local (attempt lạ) → bấm giờ từng phase. Stub bridge
đã materialize thành file committed: `scripts/dev/stub-legacy-bridge.mjs`
(KHÔNG dùng ngoài local drill — legacy chưa có endpoint thật, ADR-0008).

**Kết quả drill local ×3 — 2026-10-31** (stack compose chính :8080, exams-svc
build từ source branch; số chi tiết `docs/superpowers/evidence/2026-10-31-s3a-t7-cutover-prep.md`):

| Pass | APPLY-ON (ms) | VERIFY-ON (ms) | APPLY-OFF (ms) | VERIFY-OFF (ms) | TOTAL (ms) | Gate <5m |
|---|---|---|---|---|---|---|
| 1 | 9757 | 20663 | 9626 | 12318 | 52364 | ĐẠT |
| 2 | 9872 | 941 | 9601 | 12806 | 33220 | ĐẠT |
| 3 | 9681 | 28179 | 9645 | 12644 | 60149 | ĐẠT |

APPLY (flip + recreate + healthy) ổn định ≈9.7s — flag-off rollback cơ chế
per-message nên KHÔNG cần bước nào khác. VERIFY-ON dao động do consumer group
rebalance sau restart (0.9–28.2s). VERIFY-OFF bao gồm assert reads 2 chiều +
DLQ scan (≈12–13s). Restore về default-off sau từng pass, regression submit
202 xanh. **[VERDICT drill: ___ — CHỜ-BẠN: re-drill trên staging thật trước
ngày G, điền số phút.]**

## 4b. Load-gen 10k (staging-only — S3a-T7 prep, KHÔNG chạy kèm exam thật)

Hai harness song hành cùng model exam-day (Appendix C: start-herd ≈28
handshakes/s → 10k conns; steady 1 draft.diff/60s/conn ≈ 167 msg/s):

| Harness | Lệnh | Ghi chú |
|---|---|---|
| k6 | `k6 run scripts/load/s3a-exam-session.k6.js` (env `VUS/RAMP_HERD/SOAK_SECS/DRAFT_INTERVAL/TOKEN_MODE`) | summary markdown in sẵn ra stdout; thresholds: zero connect-fail · zero error-frame · ack-rate >90% · ready p95 <500ms |
| Go (trong service T5) | `go run ./cmd/loadtest -secret <JWT_SECRET> -n 10000 -ramp 28 -interval 60s` | exit 1 nếu errorRate >1% hoặc ackRate <90% |

Trước khi bấm: **nới handshake guard** (10/s/IP burst 40 là guard exam-day —
load-gen từ ít IP sẽ 429):

```bash
HANDSHAKE_RATE=50 HANDSHAKE_BURST=200 docker compose -f platform/docker-compose.yml \
  --env-file platform/.env up -d exam-session-svc   # xong trả default khi hết load-gen
```

TOKEN_MODE: `login` (mặc định — e2e qua auth-svc thật; scrypt ≈100ms/login CPU
sẽ thành nút cổ chai trước WS ở ramp cao → `mint` cho full 10k, cần JWT_SECRET,
KHÔNG dùng secret thật ngoài staging).

Smoke đã chạy local 2026-10-31 (VUS=5, DRAFT=2s): 13/13 connects, 91/91
draft→ack (100%), ready p50 2ms / ack p50 1ms, service đếm khớp
`flushedEvents=91` → topic `session-events`. Full 10k chỉ chạy trên staging
khi khoá scope — **kết quả KHÔNG thay thế soak §1**.

## 5. EXIT GATE (T7 Step 4) — verdict CHỜ-BẠN, không tự điền

- [ ] Real exam cycle green — [VERDICT: ___]
- [ ] Reconciliation zero-diff **2 tuần liên tiếp** — đo:
      `SELECT ran_at, status FROM exams.reconciliation_results ORDER BY ran_at DESC;`
      14 ngày gần nhất tất cả `ok`. [VERDICT: ___]
- [ ] Rollback drill **timed** — [VERDICT: ___ (điền số phút)]
- [ ] Characterization snapshots VẪN green so với legacy (S0.5 suite — giữ
      chạy tới S6): suite S0.5 (legacy `doltech/characterization` + fixtures
      golden trong repo) PASS. [VERDICT: ___]
- [ ] Tag **`slice-3a-done`** — chỉ đánh sau khi 4 mục trên có verdict. [CHỜ-BẠN]

## 6. T6 Step 1 — replicate (legacy export → shadow import): CHỜ-BẠN

Block trên ADR-0008 (legacy access: AppSync resolvers/BE endpoints) — đã flag
trong plan. Khi access mở: export per-table → checksum report → shadow import
vào `exams.*` TRƯỚC khi bật dual-write (mirror giả định legacy đã có data gốc).
Seam: `src/sync/legacy-bridge.ts` (bridge svc chịu export/import batch).

## 7. Open Questions — subjects config (S3a-T7, nguồn: S3b-T1 + plan §17)

Config schema + data grade-bank đã landed ở S3b-T1 — contract
`contracts/exams/schemas/thpt-grade.schema.json` + zod mirror
`app/remotes/exams/src/verticals/thpt/definition.ts`, 4 grade configs
evidence-based từ legacy tree (`grades/{k10,k12,g12,hsa}.ts`). Phần CHƯA biết
không tự chế — chờ chủ sở hữu, khi có thì sửa definition + golden tests là code
theo sau (schema đã có chỗ cho sẵn):

| # | Open Question | Ảnh hưởng | Ai mở |
|---|---|---|---|
| OQ-1 | **k10 per-province variants** — danh sách tỉnh + rule nào theo tỉnh (vd Ngoại ngữ chỉ áp Hà Nội?). Field `provinces` có sẵn trong contract, đang để trống. | k10 entry exam: variant per-province không sinh được đề | owner kỳ thi |
| OQ-2 | **g12 subject count** — plan ghi "13 subjects" nhưng legacy tree đếm được 11 môn flat (grades/g12.ts). Cần characterization S3b-T3 confirm trước khi chốt. | g12 graduation: số môn + taxonomy wizard content | characterization S3b-T3 |
| OQ-3 | **hsa per-university dimension** — cây `marketer/{university}` legacy → field `universities` đối xứng `provinces` của k10; list trường chưa extract được toàn bộ. | hsa aptitude: SEO surface per-trường | owner marketer + legacy access (ADR-0008) |
| OQ-4 | **wizard.api** — placeholder trong WizardConfig chờ authoring contract (excelImport endpoint). | excelImport step wizard không wire được API | epic authoring (kế S3b) |
| OQ-5 | **k10/g12 excelImport drift** — 2 grade dùng import khác nhau trong legacy; quyết định 1 wizard SAME-config hay per-grade đã flag chờ ADR reconcile. | wizard config per-grade | ADR reconcile |
| OQ-6 | **Legacy bridge endpoints** — mirror/reads/counts/sample chưa tồn tại bên legacy doltech (seam ADR-0008); drill local dùng stub `scripts/dev/stub-legacy-bridge.mjs`. | MỌI cutover thật: dual-write + reads legacy + reconciliation đều block | legacy team (ADR-0008) |

Điều kiện đóng OQ: cập nhật definition + golden tests (7/7) xanh lại + ghi tên
người đóng trong commit — KHÔNG sửa runbook dòng verdict.
