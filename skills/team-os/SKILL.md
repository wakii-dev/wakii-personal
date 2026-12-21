---
name: team-os
description: >-
  Hệ điều hành đội cho nhiều agent/terminal Orca trong 1 worktree: watchdog chống-idle,
  active-ping giao tiếp liên tục, inbox peer + lead-bưu-tái, pipeline stage-gate,
  debt-zero board, DASHBOARD PO 1 trang, designer-gate 3-hướng, release cadence.
  Use khi user nói "vận hành team", "điều phối nhiều terminal", "team không nghỉ",
  "làm như team thật", "watchdog", hoặc khi spawn từ 2 terminal cùng worktree trở lên.
---

# team-os — Hệ điều hành đội agent (đúc từ session thật 7-agent, 2026-10-18/19)

> Nguyên lý sống còn: **mọi thứ phải đo được** — idle tính bằng giây, nợ tính bằng mục,
> xanh tính bằng test. Không tin report suông; git là ground truth.

## Khởi động đội (checklist)

1. Mỗi terminal: `claude --dangerously-skip-permissions` (bypass — PO chuẩn thuận).
2. Phân công theo **métier + phạm vi đóng hộp**: brief PHẢI có dòng
   `Phạm vi: CHỈ <dir> — ngoài CẤM` + lệnh verify + điểm DỪNG.
3. Giao thức **báo-cáo-xin-việc**: worker xong → verify (paste số thật) → REPORT → DỪNG.
   Lead ACK ≤10s → gate độc lập (diff + chạy lại verify) → commit attribution → giao việc kế.
4. Gửi ĐỒNG LOẠT + **chứng minh turn_started/spinner** mỗi lệnh — `input_accepted`
   một mình CHƯA chắc đã vào (tin có thể rơi khi turn đóng).

## Watchdog (chống nghỉ — luật R0.1 cao nhất)

Python 30s/lần quét mọi terminal qua `orca terminal list/read` (KHÔNG tin preview — glitch):

- `IDLE` — dòng cuối là `❯` / footer `bypass permissions on` → lead có **60s** phân công +
  chứng minh turn. Còn việc mở mà idle = lỗi nặng nhất.
- `STALL-SUSPECT` — im >8 phút → 3 tầng kiểm (git log mới? symbol running? resume input).
- `MAIL-BACKLOG` / `STALE-DASHBOARD` — thư tồn / dashboard >30' không update.
  Restart NGAY sau mỗi lần bắt. Idle hợp lệ duy nhất: nợ rỗng + queue rỗng + PO chốt sóng.

## Giao tiếp (như team thật)

- **Active-ping R4c**: worker ghi mốc `docs/team/inbox/lead.md`:
  `[HH:MM] @<tên> START|MILESTONE|REPORT|BLOCKED <1 dòng số liệu>`.
- **Peer inbox** `docs/team/inbox/<tên>.md` + **HELP board** (mutual aid) + **CHANNEL** broadcast.
  Lead = bưu tá: giao thư trong chu kỳ ACK, đánh dấu `(delivered)`.
- **DASHBOARD.md** 1 trang cho PO (stage · ai-làm-gì · nợ · số xanh) — PO nhìn 10s là biết.
- Terminal read glitch → worker ghi `/tmp/<tên>-report.md`.

## Vận hành

- **Pipeline stage-gate**: chia sóng A→F, stage sau KHÔNG start khi trước chưa qua gate lead.
  Song song chỉ TRONG stage theo queue từng worker.
- **Debt-zero R10**: mọi nợ có owner trong bảng; nợ không owner = lỗi lead. "99% xong" = chưa.
- **Designer-gate** (việc thẩm mỹ lớn): 3 hướng thật (HTML/ảnh) → PO chọn → contract bắt buộc
  → workers theo contract; trước/sau bằng evidence lưới ảnh.
- **Session chết** (spinner đứng + zsh prompt dưới scrollback): cứu WIP từ git trong 1 chu kỳ
  (commit "recovered by coordinator"); KHÔNG `--continue` chung cwd; không spawn vượt giới hạn PO.
- **Context ≥250k tokens** → /clear + brief tự chứa lại.
- **Release cadence**: gate xanh → commit attribution → push (husky là CI chính) → deploy alias →
  mỗi mốc lớn PO duyệt bằng alias. Merge PR + tag = gate PO, không agent nào thay.

## Bảng luật rút gọn (đầy đủ trong TEAM.md của worktree mẫu)

R0 tối-ưu-nguồn-lực · R0.1 KHÔNG NGHỈ · R1 quyền quyết (PO/lead/worker) · R2 brief đóng hộp

- gate · R3 thang tin cậy T1-T3 (≥5 mission sạch = chuỗi tự chủ) · R4 giao tiếp · R4b mutual-aid
  · R4c active-ping · R5 chất lượng đo được · R6 sở hữu file / dirty không đụng · R7 kỷ luật 2 chiều
  · R8 two-pizza ≤7 + utilization ≥90% · R11 template bar · R12 một-sai-một-luật (sai sót →
  rule/trip-wire trong cùng chu kỳ).
