# ROUTING — liên kết agent ↔ skill (bản đồ chuẩn)

Nguồn sự thật về ai nạp skill nào, khi nào. Frontmatter `skills:` trong mỗi
agent SOUL khai báo cùng nội dung này (máy đọc được — `!` = luôn nạp khi spawn;
chú thích `(khi nào)` = nạp theo trigger). Skill khai báo ngược qua frontmatter
`agents:`. **Hai nơi phải khớp nhau** — lệch nhau là bug của kit.

## Luật nạp

1. Bot spawn → nạp TOÀN BỘ skill có `!` trong SOUL của mình — trước turn đầu.
2. Skill có trigger `(khi nào)` → nạp khi trigger chạm trong turn, không nạp sẵn
   (tiết kiệm context).
3. KHÔNG nạp skill của vai khác — thấy cần → báo captain dispatch đúng vai.
   Ngoại lệ: `constitution-check` và `security-review` là của mọi bot.
4. Skill vendored (`vendor/claude-bughunter`) chỉ @bug-hunter nạp; tự load theo
   topic (mô tả điều đang test), không gọi theo tên.
5. Bot mới/unknown → tối thiểu `constitution-check` + `hand-back-6`.

## Ma trận agent → skills

| Agent              | Luôn nạp (`!`)                                                                                                      | Theo trigger                                                                                                                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **captain**        | org-superpowers-workflow · playbooks · bot-setup · constitution-check · dispatch-brief · verify-first · hand-back-6 | brainstorming (P1) · writing-plans (P3) · executing-plans (P4) · story-workflow (story) · wait-what (tin mơ hồ) · token-review (chi tiêu bất thường) · crew-recovery (máy unreachable) · session-handoff (đổi turn) · post-task-ritual (đóng feature) · mock-prototype (đăng hướng duyệt)                             |
| **warden**         | constitution-check · security-review                                                                                | verify-and-stop                                                                                                                                                                                                                                                                                                       |
| **scout**          | constitution-check                                                                                                  | investigate-first                                                                                                                                                                                                                                                                                                     |
| **impact-analyst** | constitution-check                                                                                                  | investigate-first                                                                                                                                                                                                                                                                                                     |
| **spec-critic**    | constitution-check                                                                                                  | —                                                                                                                                                                                                                                                                                                                     |
| **plan-critic**    | constitution-check                                                                                                  | —                                                                                                                                                                                                                                                                                                                     |
| **mason**          | constitution-check · test-authoring                                                                                 | test-driven-development · security-review (vùng auth/input)                                                                                                                                                                                                                                                           |
| **dev**            | constitution-check · test-driven-development                                                                        | surgical-patch (bugfix) · lean-build (feature) · investigate-first (debug) · verify-and-stop · security-review (vùng kích hoạt) · caveman (output) · session-handoff (bàn giao) · wakii-tokens-workflow (UI repo Wakii) · figma-implement-design (design-to-code) · frontend-design (visual) · mobile-design (mobile) |
| **task-executor**  | constitution-check · test-driven-development                                                                        | investigate-first (debug 8 bước) · surgical-patch · verify-and-stop · security-review (vùng kích hoạt) · caveman (output)                                                                                                                                                                                             |
| **reviewer**       | constitution-check · security-review                                                                                | investigate-first (truy finding) · caveman (output)                                                                                                                                                                                                                                                                   |
| **e2e**            | constitution-check                                                                                                  | verify-and-stop                                                                                                                                                                                                                                                                                                       |
| **forge**          | constitution-check                                                                                                  | security-review (secrets/dependency) · lean-build                                                                                                                                                                                                                                                                     |
| **designer**       | constitution-check · huashu-design · mock-prototype                                                                 | frontend-design · mobile-design · ui-ux-pro-max · figma-implement-design (đọc Figma)                                                                                                                                                                                                                                  |
| **design-system**  | constitution-check · wakii-tokens-workflow                                                                          | —                                                                                                                                                                                                                                                                                                                     |
| **a11y-architect** | _(vendored nguyên bản — không khai báo frontmatter; dùng WCAG 2.2 nội bộ)_                                          | —                                                                                                                                                                                                                                                                                                                     |
| **bug-hunter**     | constitution-check                                                                                                  | vendor/claude-bughunter (85 skills, tự nạp theo topic — đặc biệt triage-validation · evidence-hygiene · web2-recon · bb-methodology · redteam-mindset)                                                                                                                                                                |

## Ma trận skill → agents (chiếm dụng chính)

| Skill                                                                                                                                                                                                                        | Agents                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| constitution-check                                                                                                                                                                                                           | **mọi bot**                                             |
| security-review                                                                                                                                                                                                              | dev · mason · task-executor · reviewer · warden · forge |
| hand-back-6                                                                                                                                                                                                                  | captain (review) + mọi worker (viết DONE)               |
| org-superpowers-workflow · playbooks · bot-setup · delegate · brainstorming · writing-plans · executing-plans · story-workflow · dispatch-brief · verify-first · wait-what · token-review · crew-recovery · post-task-ritual | captain                                                 |
| session-handoff                                                                                                                                                                                                              | captain · dev · task-executor                           |
| investigate-first                                                                                                                                                                                                            | scout · impact-analyst · dev · task-executor · reviewer |
| verify-and-stop                                                                                                                                                                                                              | warden · dev · task-executor · reviewer · e2e · forge   |
| test-driven-development                                                                                                                                                                                                      | mason · dev · task-executor                             |
| test-authoring                                                                                                                                                                                                               | mason                                                   |
| surgical-patch                                                                                                                                                                                                               | dev · task-executor                                     |
| lean-build                                                                                                                                                                                                                   | dev · task-executor · forge                             |
| caveman                                                                                                                                                                                                                      | dev · task-executor · reviewer                          |
| huashu-design · mock-prototype · ui-ux-pro-max                                                                                                                                                                               | designer (+captain cho mock-prototype)                  |
| wakii-tokens-workflow                                                                                                                                                                                                        | design-system · dev                                     |
| frontend-design · mobile-design · figma-implement-design                                                                                                                                                                     | designer · dev                                          |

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

## Bảo trì

- Thêm/bớt skill của một vai → sửa CẢ frontmatter SOUL lẫn bảng này trong
  cùng commit (post-task-ritual bước 4-5 nhắc)
- Skill không có chủ sử dụng nào → xóa (kit không giữ hàng không tải)
- **Kiểm tra khớp (bắt buộc trước commit đụng kit):**
  `python3 config/org-chat-kit/validate-routing.py` — exit 0 = PASS
  (không skill dư thừa, không reference treo, hai chiều khớp, mọi agent có
  constitution-check)
- Mỗi agent SOUL có mục **`## Skill routing`** cuối file — lệnh định tuyến
  tình huống → skill, đồng bộ với frontmatter `skills:`
