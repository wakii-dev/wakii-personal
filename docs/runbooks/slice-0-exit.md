# Slice 0 EXIT GATE (master plan §12 Task 10)

- [x] Scaffold + prune (node-svc,shell,admin; 3 demo svc out) — dc5fa46
- [x] verify:quick xanh 7/7, secrets gate luôn chạy — f8d80e5
- [x] Contracts: exams.yaml (submit=202) + spectral ERROR-gate bite-test — 2fc21ac
- [x] Gateway legacy-mirror: 503 envelope + storm 429 smoke-chứng-minh — 398b9a9/60324b0
- [x] Flags resolver deterministic 5/5 — d235103
- [x] Event taxonomy v1 (6 types, md+fixtures+validator) — 2a9eaa3
- [x] ADR-0012..0017 (4 auto-default + 2 pending-owner) — 22e8933
- [x] ui-kit gap bằng số: 62% phủ, gap thật = Spin+Form — ADR-0018
- [x] Observability compose: 4/4 chạy thật — (obs commit)
- [x] Ops baseline runbook — commit này
- [x] **FULL STACK BOOT**: gateway+auth+node+shell+remotes lên cùng lúc, login demo
      qua :8080 — thực thi ngay sau file này; kết quả ghi dòng dưới.
- [ ] Owner review 6 ADR (auto-default chờ duyệt — không chặn kỹ thuật)

Kết quả boot (2026-10-30): 12/12 running — shell 200 · MF remoteEntry 200 · login demo 200 (JWT) · presence-check 401 · legacy-mirror 503 · storm 429. Ba bug bắt được khi boot thật: (1) compose RACE init-grants → 02-wakii-db-create-grants.sh; (2) grafana chiếm cổng node-svc → 3300; (3) password đặc-biệt-ký-tự từ example lệch diễn-giải giữa các lớp → policy: secret generator = openssl rand -hex (chỉ alphanumeric). Logger boot-failed giờ in err.cause (đã cứu debug phiên này).
