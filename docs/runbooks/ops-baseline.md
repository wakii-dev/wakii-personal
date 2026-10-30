# Ops baseline (Slice 0 Task 10)

## Postgres backup/PITR
- Local/dev: volume `pgdata` — không backup (throwaway).
- Staging/prod (compose phase): `pg_basebackup` nightly → MinIO bucket `archives` + WAL
  archiving liên tục; PITR window 7 ngày. Restore drill: MỖI THÁNG, restore một
  điểm ngẫu nhiên + checksum + smoke — drill fail = P1 ("chưa drill = chưa backup").

## pgbouncer (khi có >1 service thật, S3)
- transaction pooling, max_client_conn 1000, default_pool_size 25/service.
- App connect qua pgbouncer:6432, KHÔNG qua postgres trực tiếp (alert nếu bắt được).

## Alert thresholds (khởi động — tinh chỉnh bằng baseline S1/S3)
| Alert | Ngưỡng | Severity |
|---|---|---|
| gateway 5xx rate | >0.5% 5m | page |
| submit p95 (khi S3) | >500ms | page |
| kafka consumer lag | >10k | page |
| DLQ nonempty | >0 trong 10m | ticket |
| postgres replica lag | >16MB | page |
| redaction canary | token xuất hiện trong log = 1 | PAGE + security review |
| cdn origin bandwidth | >80% dự toán (ADR-0016) | ticket |

## On-call (S0–S2: chưa cần rotation)
Từ S3 (exam thật): rotation 1 người/tuần, runbook s3-exam-day là cây quyết định.
Pager = Grafana alerting (đã có stack, cần webhook khi tới S3).

## Trace-id
Gateway mint `X-Request-Id` (đã sống — T3); service template phải pass-through
(conventions/03-logging). 1 query Loki = toàn journey (F63).
