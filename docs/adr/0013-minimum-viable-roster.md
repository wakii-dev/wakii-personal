# ADR-0013 — Minimum viable service roster (Slice 0)

**Status: ACCEPTED (auto-default per full delegation 2026-10-30 — PENDING OWNER REVIEW)**
**Context:** 13 service trong spec §3.3 vs đội chưa vận hành bao giờ. Master plan §11 ADR-0004 worksheet.
**Decision (default):** Khởi đầu với **9 service**: giữ auth, exams, exam-session(go), ai-grading, lms, content, media, referral + **gộp tạm pdf+report+notify → `ops-svc`** (một service ba job-queue, ba schema tách riêng — tách ra thành 3 service riêng khi queue depth/CPU chứng minh, đúng luật EVIDENCE). personalization-svc sinh ở S4 (như plan).
**Consequences:** Roster spec vẫn là đích; đây là pha 1. Việc tách ops-svc có sẵn tiền lệ tách schema→service (§12.4).
