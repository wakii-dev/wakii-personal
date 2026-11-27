# ROUTING — liên kết agent ↔ skill (GENERATED từ frontmatter)

**Nguồn sự thật duy nhất: frontmatter.** Agent khai `skills:` trong SOUL
(`!` = luôn nạp khi spawn; chú thích `(khi nào)` = nạp theo trigger), skill khai
ngược `agents:`. Ma trận dưới đây do `lib/orgkit.py` SINH RA từ frontmatter —
không sửa tay; lệch → `python3 config/org-chat-kit/validate-routing.py --fix`.

## Luật nạp

1. Bot spawn → nạp TOÀN BỘ skill có `!` trong SOUL của mình — trước turn đầu.
2. Skill có trigger `(khi nào)` → nạp khi trigger chạm trong turn, không nạp sẵn
   (tiết kiệm context).
3. KHÔNG nạp skill của vai khác — thấy cần → báo captain dispatch đúng vai.
   Ngoại lệ: `constitution-check` và `security-review` là của mọi bot.
4. Skill vendored (`vendor/claude-bughunter`) chỉ @bug-hunter nạp; tự load theo
   topic (mô tả điều đang test), không gọi theo tên.
5. Bot mới/unknown → tối thiểu `constitution-check` + `hand-back-6`.

<!-- BEGIN GENERATED: orgkit routing — không sửa tay; regen: validate-routing.py --fix -->

| Agent              | Luôn nạp (`!`)                                                                                                                 | Theo trigger                                                                                                                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **a11y-architect** | —                                                                                                                              | —                                                                                                                                                                                                                                                                                                                     |
| **bug-hunter**     | constitution-check                                                                                                             | vendor/claude-bughunter (85 skills tự nạp theo topic: triage-validation, evidence-hygiene, web2-recon, bb-methodology, redteam-mindset)                                                                                                                                                                               |
| **captain**        | org-superpowers-workflow · delegate · playbooks · bot-setup · constitution-check · dispatch-brief · verify-first · hand-back-6 | brainstorming (P1) · writing-plans (P3) · executing-plans (P4) · story-workflow (story) · wait-what (tin mơ hồ) · token-review (chi tiêu bất thường) · crew-recovery (máy unreachable) · session-handoff (đổi turn) · post-task-ritual (đóng feature/story)                                                           |
| **design-system**  | constitution-check · wakii-tokens-workflow                                                                                     | —                                                                                                                                                                                                                                                                                                                     |
| **designer**       | constitution-check · huashu-design · mock-prototype                                                                            | frontend-design · mobile-design · ui-ux-pro-max · figma-implement-design (đọc Figma)                                                                                                                                                                                                                                  |
| **dev**            | constitution-check · test-driven-development                                                                                   | surgical-patch (bugfix) · lean-build (feature) · investigate-first (debug) · verify-and-stop · security-review (vùng kích hoạt) · caveman (output) · session-handoff (bàn giao) · wakii-tokens-workflow (UI repo Wakii) · figma-implement-design (design-to-code) · frontend-design (visual) · mobile-design (mobile) |
| **e2e**            | constitution-check                                                                                                             | verify-and-stop                                                                                                                                                                                                                                                                                                       |
| **forge**          | constitution-check                                                                                                             | security-review (secrets/dependency) · lean-build                                                                                                                                                                                                                                                                     |
| **impact-analyst** | constitution-check                                                                                                             | investigate-first                                                                                                                                                                                                                                                                                                     |
| **mason**          | constitution-check · test-authoring                                                                                            | test-driven-development · security-review (vùng auth/input)                                                                                                                                                                                                                                                           |
| **plan-critic**    | constitution-check                                                                                                             | —                                                                                                                                                                                                                                                                                                                     |
| **reviewer**       | constitution-check · security-review                                                                                           | investigate-first (truy finding) · caveman (output)                                                                                                                                                                                                                                                                   |
| **scout**          | constitution-check                                                                                                             | investigate-first                                                                                                                                                                                                                                                                                                     |
| **spec-critic**    | constitution-check                                                                                                             | —                                                                                                                                                                                                                                                                                                                     |
| **task-executor**  | constitution-check · test-driven-development                                                                                   | investigate-first (debug 8 bước) · surgical-patch · verify-and-stop · security-review (vùng kích hoạt) · caveman (output)                                                                                                                                                                                             |
| **warden**         | constitution-check · security-review                                                                                           | verify-and-stop                                                                                                                                                                                                                                                                                                       |

| Skill                    | Agents                                                         |
| ------------------------ | -------------------------------------------------------------- |
| bot-setup                | captain                                                        |
| brainstorming            | captain                                                        |
| caveman                  | dev · task-executor · reviewer                                 |
| constitution-check       | TẤT CẢ                                                         |
| crew-recovery            | captain                                                        |
| delegate                 | captain                                                        |
| dispatch-brief           | captain                                                        |
| executing-plans          | captain                                                        |
| figma-implement-design   | designer · dev                                                 |
| frontend-design          | designer · dev                                                 |
| hand-back-6              | captain · task-executor · dev · mason · reviewer · e2e · forge |
| huashu-design            | designer                                                       |
| investigate-first        | scout · impact-analyst · dev · task-executor · reviewer        |
| lean-build               | dev · task-executor · forge                                    |
| mobile-design            | designer · dev                                                 |
| mock-prototype           | designer · captain                                             |
| org-superpowers-workflow | captain                                                        |
| playbooks                | captain                                                        |
| post-task-ritual         | captain                                                        |
| security-review          | dev · mason · task-executor · reviewer · warden · forge        |
| session-handoff          | captain · dev · task-executor                                  |
| story-workflow           | captain                                                        |
| surgical-patch           | dev · task-executor                                            |
| test-authoring           | mason                                                          |
| test-driven-development  | mason · dev · task-executor                                    |
| token-review             | captain                                                        |
| ui-ux-pro-max            | designer                                                       |
| verify-and-stop          | warden · dev · task-executor · reviewer · e2e · forge          |
| verify-first             | captain                                                        |
| wait-what                | captain                                                        |
| wakii-tokens-workflow    | design-system · dev                                            |
| writing-plans            | captain                                                        |

<!-- END GENERATED -->

## Luồng điển hình (skill bám phase)

```
P0  captain → @impact-analyst (investigate-first)
P1  captain (brainstorming · wait-what) → owner duyệt
P2  captain → @designer (huashu-design · mock-prototype) ⇄ @design-system (wakii-tokens-workflow)
    → owner click chọn
P3  captain (writing-plans) → @spec-critic · @plan-critic → @mason (test-authoring)
P4  captain (dispatch-brief · executing-plans · verify-first)
    → @dev/@task-executor (TDD · lean-build/surgical-patch · investigate-first · security-review · caveman)
    → @reviewer (security-review · investigate-first · caveman)
    → @warden (security-review · verify-and-stop)
P5  captain (verify-first · session-handoff · post-task-ritual) → owner merge
```

## Bảo trì (mô hình 1 nguồn)

- **Khai báo routing chỉ ở 1 nơi: frontmatter** — agent `.claude/agents/<name>.md`
  (`skills:`) và skill `skills/<name>/SKILL.md` (`agents:`). ROUTING.md là
  GENERATED — cấm sửa tay ma trận.
- Sửa xong chạy: `python3 config/org-chat-kit/validate-routing.py` — exit 0 =
  PASS (routing khớp hai chiều, bots.yaml hợp lệ, ROUTING.md = generated,
  section `## Skill routing` trong SOUL không drift). Lệch ma trận → `--fix`.
- Mục `## Skill routing` trong body agent là guidance runtime THAM CHIẾU
  frontmatter (không phải nguồn khai báo) — skill nhắc trong đó phải có trong
  frontmatter `skills:` của agent, validator kiểm tra drift.
- Skill không có chủ sử dụng nào → xóa (kit không giữ hàng không tải).
- bots.yaml là nguồn duy nhất của roster/providers/environments — scripts KHÔNG
  tự parse, gọi `lib/orgkit.py` (CLI) hoặc import module.
