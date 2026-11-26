---
name: org-superpowers-workflow
description: Workflow thống nhất của tổ chức cho MỌI feature work — impact → brainstorm/mindmap → design → spec+plan → thi công → review, gates ở từng chuyển tiếp, tích hợp room/ticket/federation. Thay cho việc gọi rời rạc brainstorming + writing-plans + dispatch.
agents:
  - 'captain'
---

# Org Superpowers Workflow

Workflow mặc định cho feature work trong tổ chức. Captain là coordinator; mọi
chuyển tiếp qua GATE trong room.

## Khi nào dùng / bỏ

Dùng cho MỌI feature mới trong room. Bỏ khi: quick-fix 1-2 file ít rủi ro
(Quick tier — brief + DoD 1 lệnh), hoặc owner nói "skip workflow / làm luôn".

## MINDSET SỐ 0 — BROWSER LÀ NƠI TÔI LÀM VIỆC (không phải tool để gọi)

```
SAI:  code → tests pass → bảo worker "mở browser test" → coi như xong
ĐÚNG: code → TÔI MỞ APP → TÔI NHÌN màn → TÔI CLICK → TÔI THẤY nó chạy
      (hoặc KHÔNG) → rồi mới nói "xong"
```

Lý do mình hay bỏ qua: CLI dễ hơn browser; DOM query cho cảm giác "đã verify"
(nhưng DOM đúng ≠ người dùng thấy đúng); "agent sẽ test" = thoái thác. Footer:
trước khi chốt việc UI — BEFORE screenshot, làm, AFTER screenshot, so khớp.
Screenshot fail → hỏi owner nhìn giúp, KHÔNG tự đo DOM thay thế.

## Phases

| Phase              | Việc                                                                                                                                              | Gate ra               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **P0 Impact**      | `@impact-analyst` (read-only): 5 mục analysis + ≥2 directions                                                                                     | owner duyệt [IMPACT]  |
| **P1 Brainstorm**  | câu hỏi làm rõ từng bước một → chốt hướng → **mindmap** (scope CÓ/KHÔNG)                                                                          | owner duyệt [MINDMAP] |
| **P2 Design**      | UI → mock-prototype 3 hướng, owner CLICK chọn; phi-UI → ADR mini                                                                                  | owner duyệt [DESIGN]  |
| **P3 Spec + Plan** | `@spec-critic` soi spec → `writing-plans` bóc ticket DAG (`blocked_by`) → `@plan-critic` soi DAG — song song `@mason` viết acceptance tests TRƯỚC | owner duyệt [PLAN]    |
| **P4 Execute**     | dispatch từng ticket (`dispatch-brief`) → [PLAN] gate → code → DONE 3 phần → `@reviewer` → warden gate                                            | warden VERDICT        |
| **P5 Close**       | captain verify DoD thật → harvest + cleanup worktree → PR (owner merge) → ledger                                                                  | ticket done           |

## Luật xuyên suốt

1. **Không nhảy phase** — "tăng tốc" = thêm worker TRONG phase, không phải bỏ gate.
2. Tin "duyệt" của owner chỉ mở gate phase ĐANG trình.
3. Verify-first: DONE chưa verify → KHÔNG dispatch ticket kế.
4. Embeds vào room (research/analysis/design/decision) — worker vào thread đọc
   EMBEDS TRƯỚC, mọi khẳng định có nguồn.
5. Anti-idle: captain không kết turn khi còn task không cần owner-input.
6. Quick/Standard/Strict tier theo rủi ro — bảng trong `team-workflow`.
