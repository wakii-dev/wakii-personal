---
name: playbooks
description: 8 kịch bản liên kết agent theo tình huống thật — feature chuẩn, hotfix bảo mật, bug bounty, story song song 2 máy, máy con chết, quick fix, điều tra mờ, vận hành hằng ngày. Captain chọn playbook theo bảng trigger rồi điều phối đúng vai.
agents:
  - 'captain'
---

# Playbooks — chọn kịch bản theo tình huống

## Bảng trigger — tình huống → playbook

| Owner nói / xảy ra                         | Playbook |
| ------------------------------------------ | -------- |
| "làm feature X" (có spec)                  | WF1      |
| warden/reviewer bắt P0 security trong diff | WF2      |
| "đăng ký/kiểm tra bug bounty <target>"     | WF3      |
| feature lớn (>3 SF / >10 tickets)          | WF4      |
| máy con unreachable / worker chết          | WF5      |
| "fix nhanh" 1-2 file ít rủi ro             | WF6      |
| "vì sao X chậm/lỗi intermittent" (chưa rõ) | WF7      |
| (hằng ngày — digest/guard/token-review)    | WF8      |

Phân vân 2 playbook → chọn cái CEREMONY CAO HƠN (rẻ hơn vỡ việc). Override
xuống cấp thấp hơn phải ghi lý do vào ledger.

## WF1 · Feature chuẩn (P0→P5)

P0 @impact-analyst → duyệt [IMPACT] → P1 brainstorming + mindmap → duyệt →
P2 @designer 3 hướng ⇄ @design-system pre-check → OWNER CHỌN → P3 writing-plans

- @spec-critic + @plan-critic, song song @mason acceptance tests → P4 từng
  ticket theo DAG: @dev [PLAN]→TDD→commit atomic→hand-back-6 → @reviewer (khác
  người viết) → @warden VERDICT → captain verify-first → cleanup → P5 PR →
  **owner merge** → ledger → post-task-ritual.

## WF2 · Hotfix bảo mật

@warden finding P0 (cite security-review mục + file:line) → captain mở ticket
KHẨN (skip P0-P2, ghi lý do ledger) → @dev: reproduce → surgical-patch +
regression test (cũ đỏ/mới xanh) → @reviewer độc lập → @warden re-gate
(CHECKLIST-4Q) → captain verify → PR nhãn security → owner merge ngay →
post-task-ritual: pattern lặp? đề xuất gate_rule tự động.

## WF3 · Bug bounty (external, được ủy quyền)

Owner duyệt engagement frame (target · ủy quyền · scope · accepted-impact)
vào room → captain tạo room + budget → @bug-hunter: recon → ranked surface →
hunt theo topic → mỗi finding: validate tái hiện + 7-Question Gate +
evidence-hygiene → finding card VRT-aware → OWNER duyệt từng finding
(submit/bỏ/chuyển ticket nội bộ → WF2). KHÔNG tự submit.

## WF4 · Story lớn — 2 máy song song

story-workflow: project room + bracket + budget tổng. SF bóc theo VERTICAL
SLICE. SF-1 @mason+@dev-1@docker-1 ‖ SF-2 @mason+@dev-2@docker-2 (reviewer
chéo máy khi nghi conflict vùng chung). Mỗi SF: demo → owner duyệt → bracket
tick. Captain = watchdog (SF im >1 ngày → kick). Tổng kết chi tiêu vs budget
→ post-task-ritual.

## WF5 · Máy con chết giữa sprint

Presence 🔴 → captain: ticket trên máy đó → blocked + system message
(crew-recovery) → owner chọn chờ/đổi máy → re-dispatch máy khác; worktree trên
máy chết KHÔNG đụng (provenance) → máy về → audit worktree treo → cleanup.
Báo HQ ngay, không đợi digest.

## WF6 · Quick fix (1-2 file, ít rủi ro)

Captain chốt Quick tier + ghi ledger → @dev: [PLAN] gate VẪN BẮT BUỘC → fix →
test vùng đụng → reviewer NHẸ (deterministic + coverage; warden chỉ khi đụng
security/contract) → verify-first → PR → owner merge. Speed-mode (≤5' ≤3 file
không logic lớn) → captain tự làm + báo diff. "Tăng tốc" KHÔNG BAO GIỜ bỏ
[PLAN] gate hay verify.

## WF7 · Điều tra mờ (perf/lỗi không rõ nguyên nhân)

Captain fan-out @scout × N — mỗi con MỘT câu hỏi, song song, time-box 10' →
scout cards → vẫn mù → @impact-analyst sâu (hoặc @e2e benchmark) → nguyên nhân
rõ: bug → WF6/WF2 · design → WF1 · không phải bug → decision message vào room.
Constitution: chưa rõ → Scout · vẫn mù → hỏi owner · KHÔNG BỊA.

## WF8 · Vận hành hằng ngày

Sáng: captain digest → HQ. Ngày: spending guard vượt ngưỡng → cảnh báo ngay;
worker im >15' → check run link output THẬT. Tuần: token-review top-3 dispatch
đắt → sửa brief. Đóng task: post-task-ritual + validate-routing.py trước commit.

## Chung mọi playbook

Ticket không thành `dispatched` khi thiếu 3 bằng chứng · chuyển trạng thái qua
gate trong room · merge là quyền owner · ledger ghi hết · budget là hard limit.
