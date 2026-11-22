# ADR-0014 — Production orchestration (Slice 0)

**Status: ACCEPTED (auto-default per full delegation 2026-10-30 — PENDING OWNER REVIEW)**
**Context:** Starter vận hành bằng docker compose; 13 service + kafka/postgres/redis/minio cần quyết định prod.
**Decision (default):** **Docker compose trên VM** cho S0–S2 (team quen, ops nhẹ, đủ cho <10 node). Đánh giá lại K8s tại gate S3 (khi exams cần scale worker theo queue-lag + roll upgrade không gián đoạn). Tiêu chí nâng cấp: ≥3-node thường trực HOẶC autoscale thật sự cần thiết — ai đề nghị sớm hơn phải mang số liệu.
**Consequences:** CI/CD deploy = compose pull + up -d + health gate (đủ cho giai đoạn này); khối lượng YAML K8s hoãn.
