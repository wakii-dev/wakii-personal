# Story: FI-478 — Editor VSCode-parity + AI layer (Cursor-feel)
Destination: story/fi478-editor-vscode-parity

## SF-1 ⌘⇧P Command palette + unified registry
Tier: 0
linear:
Design: mock-prototype
What: Phase 1/2 — shippable: nền điều khiển. ⌘⇧P mở palette lệnh toàn app — gõ fuzzy, Enter chạy; gộp lệnh core + plugin + cmd-j qua 1 registry; recent-first; terminal focus thì không capture phím
Depends on: —
Tasks: registry + PaletteCommandEntry contract / palette modal lazy mount / ⌘⇧P binding + terminal conflict policy / catalog core actions palette-visible / plugin palette source / cmd-j surfacing / recent + fuzzy rank 5 pinned queries / i18n catalog + platform labels / modal-return-focus + feature-tips ripple / startup budget assert / e2e walkthrough
Context: docs/superpowers/contexts/sf-1.md

## SF-2 Explorer VSCode-parity
Tier: 1
linear:
Design: mock-prototype
What: Phase 1/2 — shippable: explorer dùng như VSCode — mở file ở editor là file tự reveal trong cây (đúng 1 lần); Open Editors list; phím ↑↓←→/Enter/F2/Delete + type-ahead; new file/folder không rời bàn phím; delete local vào trash, remote xóa vĩnh viễn sau confirm
Depends on: SF-1
Tasks: reveal active file + setting + switch-worktree test / open editors section / indentation guides / keyboard nav + type-ahead / context menu reveal in finder-terminal / new entry inline VSCode focus / delete trash local + remote confirm / compact folders / explorer settings section riêng / i18n entries / unit + walkthrough
Context: docs/superpowers/contexts/sf-2.md

## SF-3 Search & Replace toàn workspace
Tier: 1
linear:
Design: none
What: Phase 1/2 — shippable: rename/refactor hàng loạt. ⌘⇧F tìm nội dung group theo file + highlight match; thay từng chỗ/từng file/Replace All có stale-check + báo cáo 3 lớp; file đang mở dirty bị loại + cảnh báo; chạy được trên folder workspace và SSH host; host thiếu rg thì hướng dẫn cài
Depends on: SF-1
Tasks: content search IPC streaming / results tree + highlight + cap 50-200-1000 / toggles case word regex / replace field + per-target flows / replace-all confirm dialog / open-dirty exclusion + warning / batch-write core byte-preserve + self-write (land sớm cho SF-5) / batch-write stale-check + 3-layer report + SSH verdict / rg-missing guidance remote / F4 keyboard nav + binding / search history / i18n entries / unit + SSH sandbox + walkthrough fixture pinned
Context: docs/superpowers/contexts/sf-3.md

## SF-4 Editor chrome & tabs parity
Tier: 1
linear:
Design: none
What: Phase 1/2 — shippable: cảm giác editor "thật" — breadcrumb đường dẫn trên editor, tab preview→chính thức + pin, chuột phải tab có Close Others/Right/Saved + Copy Path, ⌘\ split + ⌘1/2/3 chuyển group, sticky scroll toggle
Depends on: SF-1
Tasks: breadcrumbs + toggle / preview-tab yield wiring / pin UX + persistence / tab context menu parity / split keyboard ⌘\ + group focus ⌘1-3 / sticky scroll setting / settings section mở rộng / mobile projection ratchet / i18n entries / viewer regression sweep / walkthrough
Context: docs/superpowers/contexts/sf-4.md

## SF-5 ⌘K Inline AI edit (agent-CLI)
Tier: 3
linear:
Design: none
What: Phase 2/2 — shippable: cảm giác Cursor. Chọn code + ⌘K + gõ ý tưởng → agent CLI sinh diff preview inline → Accept ghi an toàn qua self-write (zero giả-banner), Cancel/Reject giữ file nguyên vẹn; drift buffer/disk giữa chừng → conflict flow; job hiện trong sidebar agent; chạy local và SSH
Depends on: SF-3, SF-4, SF-6
Tasks: probe latency + CLI presence local SSH + enable decision artifact / ⌘K binding editor scope / prompt widget + selection capture + base snapshot / agent invocation + streaming local / SSH host variant / inline diff preview + range mapping / accept-reject-cancel + drift conflict flow / self-write qua batch-write SF-3 / agent-status store integration / timeout cancel error i18n / tests + walkthrough
Context: docs/superpowers/contexts/sf-5.md

## SF-6 Phase-1 checkpoint: security + convergence
Tier: 2
linear:
Design: none
What: Gate node Phase 1 — security-audit sạch P0/P1 + lệnh mới của SF-2/3/4 hiện trong ⌘⇧P + final verify trên nhánh đích + RELEASE cut Phase 1 cài được. Owner: verifier + security-audit
Depends on: SF-1, SF-2, SF-3, SF-4
Tasks: merge-check 4 branches ancestor / security-audit battery / convergence palette count / final verify tests build walkthrough / release cut Phase 1 / release-notes entry
Context: docs/superpowers/contexts/sf-6.md
