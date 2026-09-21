# Code Review — SF-1 FI-478 (⌘⇧P Command palette + unified registry)

VERDICT: CHANGES-REQUESTED
Reviewer: code-reviewer độc lập (hậu-chứng, 2026-09-22) · Diff: `git diff 8f0b387a48..5306ff1447`
LATE-REVIEW: code đã vào đích → NEEDS-FOLLOWUP-modal-clobber (P1 dưới đây fix trước khi tier 1 launch).

## P0 (blocking)
Không có.

## P1 (fix required)
- [P1][high] `closeModal()` sau khi chạy entry đè mất modal do entry vừa mở — `src/renderer/src/components/command-palette/CommandPalette.tsx:133`. Chuỗi: `executePaletteCommand` → `dispatchAppCommand` → `claim` chạy `run()` NGAY → `openModal(...)` set `activeModal` → trả về → dòng 133 `closeModal()` vô điều kiện set `activeModal:'none'`. Impact: Enter CHẾT LẶM với entry mở modal (`worktree.quickOpen`, `worktree.palette`, `workspace.create`, `cmd-j.create-workspace`). Vi phạm SC1 "Enter chạy đúng lệnh" với nhóm này. Dev's Rule-0 evidence chỉ thử "settings" (view, không phải modal) nên không bắt được.
  **Fix**: dòng 133 chỉ đóng khi palette còn owning slot — `if (useAppStore.getState().activeModal === 'command-palette') closeModal()`. Kèm test RED-first: mount-gating test chạy entry `worktree.palette` rồi assert `activeModal === 'worktree-palette'`.

## P2 (audit log)
- en-runtime-required.json churn ~250 dòng riding feat commit (generated file; base đã nói "Wakii" → regenerate cơ học; đáng ra commit riêng)
- Contract QĐ-12 thêm additive `descriptionKey?` (palette-command-registry.ts:31) — sync epic spec
- i18n: 13 key `commandPalette.*` chung, chưa có per-entry key → title render fallback tiếng Anh ở mọi locale (nhất quán settings hiện có — defer SF-6)
- ~113/133 core actions chưa có handler pathway → Enter → toast "unavailable" (degradation ĐÃ khai báo trong plan; strict SC1 chỉ ~20 action chạy thật — SF-6 convergence phải đếm đúng con số này)
- 2 verbatim code moves (window-shortcut-policy-zoom.ts, hydrateBrowserPreferences) ngoài touch map — behavior-preserving, coordinator chấp nhận

## Acceptance compliance
- SC1 100% core visible: PASS · 5 pinned queries: PASS · Terminal-focus policy: PASS (test cả 2 policy) · Lazy-mount: PASS (graph-walk + evidence GREEN)
- SC1 Enter chạy đúng: PARTIAL FAIL (P1 modal-clobber + degradation đã-khai-báo)
- Hướng B visual: PASS toàn bộ điểm (600px solid/scrım phẳng/top 15%/prefix/row dense/mono/highlight vàng/Recent italic/footer/empty)
- Boundary: PASS (không đụng cmd-j/QuickOpen/ui primitives, không fake commands, không hardcode Meta)
- Contract QĐ-12: PASS (+ descriptionKey additive)

## Deterministic (từ evidence dev — reviewer không re-run được, merge chưa trên wakii-main)
pnpm tc clean · suite palette 35 passed · full 13192 passed / 5 fail pre-existing tại base · startup-boundary GREEN
Grep: không it.only/skip, không max-lines disable, không paletteVisible:false, không trùng Mod+Shift+P.

## NEEDS VERIFICATION
Visual 1:1 vs prototype B ở tree merge — 1 lượt live check khi dựng tier 1.

## CHECKLIST-4Q: PASS ×4 (không DB/HTTP trong diff; error có vết; N/A partial-failure)
