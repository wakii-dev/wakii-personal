# ADR-0015 — Self-hosted CDN topology (Slice 0)

**Status: ACCEPTED (auto-default per full delegation 2026-10-30 — PENDING OWNER REVIEW)**
**Context:** Spec D2/C3 — tự host CDN (không thuê); bandwidth là cost driver (R1).
**Decision (default):** **1 POP tại HCM** (nginx cache node, ~800GB SSD) + MinIO origin single-site; cache hit mục tiêu ≥85% cho media-public trước khi thêm POP thứ 2 (HN). Áp dụng từ S3 (media thật mới có traffic); đo bằng alert cdn.origin.bandwidth (§37).
**Consequences:** Người dùng Bắc ViệtNam chịu latency ~25-40ms thêm — chấp nhận được với nội dung cacheable. POP 2 = bằng chứng traffic, không phải cảm tính.
