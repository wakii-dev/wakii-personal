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

Flag flip = đổi env + restart exams-svc (local). Production: flag service —
interface `CutoverFlags` giữ seam; mirror check flag PER-MESSAGE nên off = instant.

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

**Drill rehearse được local** (không cần legacy thật):

```bash
# 1) stack + submit attempt qua gateway :8080 (xem orca.yaml run.compose)
# 2) flag ON + stub bridge → submit → assert mirror_log có row
# 3) flag OFF → submit → assert KHÔNG row mới + KHÔNG DLQ + reads quay legacy
# 4) bấm giờ toàn chuỗi → điền vào [VERDICT drill: ___] khi chạy staging thật
```

Stub bridge tối thiểu cho drill (node one-file, chỉ để local):

```js
// stub-legacy-bridge.mjs — KHÔNG dùng ngoài local drill
import { createServer } from 'node:http';
const attempts = new Map();
createServer((req, res) => {
  const ok = (b) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); };
  if (req.method === 'POST' && req.url === '/v1/legacy/exams/mirror-submissions') {
    let b = ''; req.on('data', (c) => (b += c));
    req.on('end', () => { const p = JSON.parse(b); attempts.set(p.attemptId, p); ok({ mirrored: true }); });
  } else if (req.url === '/v1/legacy/exams/counts') {
    ok({ attempts: attempts.size, results: attempts.size });
  } else if (req.url?.startsWith('/v1/legacy/exams/attempts?')) {
    ok([...attempts.values()].map((p) => ({ attemptId: p.attemptId, status: 'scored', submittedAt: p.submittedAt ?? null, rawScore: 0 })));
  } else if (req.url?.startsWith('/v1/legacy/exams/attempts/')) {
    const a = attempts.get(req.url.split('/').pop());
    res.statusCode = a ? 200 : 404; ok(a ?? { error: 'NOT_FOUND' });
  } else { res.statusCode = 404; ok({ error: 'NOT_FOUND' }); }
}).listen(3099, () => console.log('stub legacy bridge :3099'));
```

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
