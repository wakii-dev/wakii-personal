# S3a-T5 — exam-session-svc (Go) verification evidence

Task: master plan §16 T5 (speech WS + presence + autosave buffer) · branch
`s3a-t5-gosession` · date 2026-10-31 · stack: compose `wakii` @ :8080
(shared stack — reconciled với runtime env `/Users/hoivu/Documents/wakii/platform/.env`
sau khi các container được session khác khởi tạo từ env khác)

## 1. Code quality gates

| Gate | Kết quả |
|---|---|
| `go vet ./...` (golang:1.24) | PASS |
| `go test ./...` | PASS — 14 tests (buffer 5s/50, envelope shape, JWT 10 cases, WS e2e-in-process, presence REST, handshake guard) |
| `go test -race .` (golang:1.24 debian, CGO) | PASS — race detector clean |
| `pnpm --filter exams-svc test` | PASS — 87 tests + 8 mới (autosave consumer) |
| `pnpm --filter exams-svc build` (tsc) | PASS |
| `pnpm lint:contracts` (spectral) | 0 errors (3 warnings — cùng loại spec cũ) |
| compose `config -q` | PASS |
| nginx `nginx -t` | PASS |

## 2. Runtime verify trên stack thật (:8080 gateway)

```
healthz/readyz naked :8082            → {"status":"ok"}
health mirror /api/exam-session/*     → {"status":"ok"} (qua gateway + presence-check)
WS không token (service-side)         → 401
REST presence không token (gateway)   → 401 envelope conventions/04
WS qua gateway (nginx upgrade):
  ready → draft.diff → ack{count:1} → speech.start
  → speech.ready {mode:"fake", token:"dev-…", expiresIn:600} (ai-grading S1 token)
  → binary chunk → consume im lặng (ĐÚNG — stream-through, không persist)
Presence (Redis):
  session mở   → {"online":true,"instances":1,"ttlSeconds":27}
  redis keys   → presence:{attemptId} + presence-idx:{attemptId} (TTL 27s)
  sau disconnect → {"online":false} (Release ngay, không đợi TTL)
```

## 3. End-to-end autosave pipeline (e2e.sh step-16 verbatim)

```
[smoke] 16/16 exam-session: WS draft.diff → buffer ≤5s → Kafka session-events
        → exams-autosave upsert → exams.answers (1 row)      STEP16_EXIT=0
```
DB proof — fresh insert timestamped đúng lượt chạy:
```
q-smoke-e2e | unknown | "B" | 2026-10-30 22:21:07.306416+00
```
(seeded attempt `a0000000-…-fec001202610`; semantic `unknown` ĐÚNG hợp đồng —
client gửi questionUuid tự chế, server resolve từ form)

Guard behavior với 56,399 batches của loadtest (attempt không tồn tại):
`"result":"skipped_missing"` ×56,399 — KHÔNG ai đè dữ liệu thật, KHÔNG DLQ.

## 4. Load test (Appendix C numbers — cmd/loadtest, local sandbox)

| Run | Conns | Connects | Msgs sent | Acks | msg/s | ack p99 |
|---|---|---|---|---|---|---|
| warmup | 2,000 | 2000/2000 | 44,000 | 44,000 (100%) | 929 | 1ms |
| **headline** | **10,000** | **10000/10000 (0 fail)** | **119,868** | **119,868 (100%)** | **1,634** | **3ms** |

Target brief: 10k conns + 170 msg/s sustained → **đạt 9.6× target**, ack p95 < 1ms.
Pipeline sau run: flushed 119,574 events (99.75% khi chốt số, phần còn lại drain
Ở tick kế) · dropped batches = 0 · consumer lag 4,929 → **0 trong 20s**
(~250 batch/s apply). `HANDSHAKE_RATE/HANDSHAKE_BURST` nới cho load-gen (một IP),
đã trả về default 10/40 sau verify.

Perf fix during verify: flush tuần tự (~30 batch/s) → **worker pool 32** chung
1 kafka.Writer (~650 batch/s) — không đủ nhanh thì buffer 10k×5s sẽ phình vô
hạn trong bài thi 2 giờ (Appendix C: "Kafka buffers autosave bursts (batch writes)").

## 5. Findings ngoài scope (đã xử lý / báo coordinator)

1. **FIXED (drive-by, cần review):** gateway `@rate_limited` named location
   THIẾU từ T3-exams cutover — exams blocks trỏ `error_page 429 = @rate_limited`
   nhưng location không tồn tại (storm thật → 429 không ra envelope). Thêm block
   chung khi wire route WS mới (cùng error_page target).
2. **PRE-EXISTING (ngoài scope T5):** e2e.sh bước 3–6 (go-svc `/api/activity`,
   spring-svc `/api/users`) 502 — 2 service đã bị purge khỏi roster (S1–S3
   replacement) nhưng script boilerplate chưa cập nhật; e2e đầy đủ FAIL ở bước 4.
   Step-16 của T5 chạy standalone PASS verbatim (xem §3).
3. **OPS:** shared-stack compose reconcile race — container postgres/ai-grading/
   report được session khác tạo từ env khác → recreate bằng `.env.example` làm
   sai mật khẩu role (FATAL password authentication). Khôi phục bằng runtime env
   của primary checkout. Worktree KHÔNG có `platform/.env` (gitignored) —
   worker cần biết env nguồn của stack trước khi `up -d` toàn stack.

## 6. Commit HEAD

Xem commit S3a-T5 trên branch `s3a-t5-gosession` (feat: exam-session-svc Go —
speech WS stream-through + Redis presence + autosave buffer → session-events).
