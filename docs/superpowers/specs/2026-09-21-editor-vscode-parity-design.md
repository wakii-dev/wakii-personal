# Editor VSCode-parity + AI layer — Epic Spec

Date: 2026-09-21 · Status: REVISED after spec-critic (2 P0 + 10 P1 fixed) · Creator: coordinator (story-workflow CREATE)

## IDEA-BRIEF (8 chiều — chốt)

- **Task**: nâng editor surface của Orca từ "file viewer/diff" lên chuẩn điều hướng VSCode, explorer làm trung tâm; lớp AI Cursor-like (⌘K) là phase cuối tách biệt.
- **Output**: thay đổi UI/UX trong desktop app Orca — palette, file explorer, search & replace, editor chrome/tabs, inline AI edit.
- **Users**: power user chạy story/agents hằng ngày, thành thạo VSCode/Cursor (muscle memory ⌘P/⌘⇧P/⌘⇧F/⌘\).
- **Constraints**: giữ layout worktree-first (KHÔNG reshape app shell); cross-platform shortcuts (⌘/Ctrl qua `shortcut-platform`); STYLEGUIDE tokens + `check:code-quality:changed`; SSH use case — mọi file write trên execution host (`live/unverifiable/exited`); folder workspace non-git phải chạy; i18n qua `translate()`; startup budget (lazy-mount mọi surface mới). **Scope thao tác = 1 worktree/folder per window** (worktree-first) — "workspace" trong spec này luôn hiểu theo nghĩa đó.
- **Input**: reference implementation **microsoft/vscode shallow clone tại `~/Desktop/projects/vscode`** (MIT — clone behavior, KHÔNG vendor code workbench vì dính DI container; behavior-clone MIT không vendor code → không cần notices file mới).
- **Context**: Monaco 0.55.1 + tab groups (TabGroup binary tree + `openFilePreviewToSide` ĐÃ chạy), QuickOpen ⌘P (ripgrep), explorer phải (copy path/duplicate/download/rename/delete/new inline, filter, toggle gitignored/dotfiles), search panel (có include/exclude glob, KHÔNG có replace), cmd-j palette worktree-centric, keybindings core-1..4 + scope `'editor'`, settings minimap/font/wrap; self-write registry + external-watch đã có (`recordSelfWrite` + `useEditorExternalWatch`); trash cross-platform đã có cho local (shell.trashItem + WSL fallback).
- **Success criteria (binary)**:
  1. **SC1**: ⌘⇧P mở palette; liệt kê **100%** core actions palette-visible (verify đếm trực tiếp từ `definitions-core-*.ts` tại thời điểm verify) + bộ 5 truy vấn pinned trả đúng command đứng đầu mỗi truy vấn (fixture liệt kê trong context pack SF-1) + Enter chạy đúng.
  2. **SC2**: mở 1 file trong editor (không qua explorer) → file tự reveal trong explorer đúng 1 lần (debounce 150ms; switch worktree 5 lần liên tiếp không sinh reveal event cho file của worktree cũ); F2 rename inline; tạo file/folder bằng chỉ bàn phím; ↑↓←→+Enter di chuyển/mở theo VSCode.
  3. **SC3**: ⌘⇧F trên fixture pinned (sandbox 5 file `.ts` chứa symbol `editorVscodeProbe`, tổng 7 matches — context pack SF-3 tạo fixture): kết quả group theo file + highlight; replace-all whole-word → đúng 7 chỗ đổi thành `editorVscodeProbeReplaced`, diff 5 file khớp pinned; file đang mở có dirty draft bị loại + liệt kê cảnh báo; **zero giả-banner** (định nghĩa bên dưới) trên mọi file được replace; chạy được trên folder workspace và SSH worktree.
  4. **SC4**: ⌘K trong editor: prompt tiếng Việt → diff preview inline → Accept ghi file qua self-write pipeline với **zero giả-banner**; Cancel giữ file nguyên vẹn byte-for-byte; drift giữa prompt-time và accept-time theo rule [DRIFT-RULE] bên dưới.
- **Định nghĩa "giả-banner" (dùng ở SC3/SC4)**: banner `ExternalFileChangeBanner` ("file changed on disk") hiện lên do write của chính Orca (replace-all hoặc AI-accept) thay vì edit bên ngoài — verify = không có banner instance nào phát sinh từ self-write, được suppress qua self-write registry + external-watch.
- **Out-of-scope (cứng)**: LSP/IntelliSense thật; Tab autocomplete (**hypothesis** latency CLI không đạt — nếu probe SF-5 đo được ngược lại thì mở story riêng, không nhét vào đây); reshape layout activity-bar; mobile UI mới (wire-safe additive only).

## Quyết định đã khóa (user + P0 + spec-critic)

1. Direction **C hybrid**: ergonomics 4 cụm trước (phase 1, shippable), AI ⌘K sau (phase 2, tách được).
2. AI route qua **agent CLI headless** (pattern `source-control-remote-generation.ts` + `agent-launch.ts`) — KHÔNG provider-direct, KHÔNG API key mới.
3. Palette: **⌘⇧P = palette lệnh mới** tái dùng `CommandDialog` + `app-command-dispatch` — cmd-j ⌘J và QuickOpen ⌘P giữ nguyên. Một dispatcher, ba entrypoint.
4. Replace semantics: per-file button + Replace All (confirm dialog); file ĐANG mở có dirty draft → **loại khỏi replace-all + liệt kê cảnh báo**; file mở sạch → apply qua editor write pipeline (self-write registry).
5. ⌘K **luôn preview → user Accept/Reject** — không auto-apply.
6. Explorer hiện tại (right-sidebar) là host — nâng cấp tại chỗ, không panel mới.
7. **Remote thiếu rg** (SF-3): search bị disable trên host đó + hiển thị guidance cài rg (cùng pattern QuickOpen local) — KHÔNG fallback search-local-fetch (kết quả sai/stale còn tệ hơn không có). Replace-all trên host thiếu rg: disable kèm lý do.
8. **Remote delete** (SF-2): host remote không có thùng rác → delete là **xóa vĩnh viễn sau confirm dialog nói rõ "xóa vĩnh viễn (remote không có thùng rác)"**. Local (kể cả folder workspace) giữ trash.
9. **[DRIFT-RULE] ⌘K accept-time revalidation** (SF-5): lúc prompt mở, snapshot `(fileContent, selectionRange)` làm base. Lúc Accept: re-read buffer hiện tại; nếu `(buffer, range)` ≠ base → KHÔNG ghi; chuyển sang trạng thái conflict: re-run diff trên buffer mới + cho user chọn "Apply lại (re-generate)" hoặc "Hủy". Write bên ngoài trên disk trong lúc preview (external-watch event) → hủy preview tự động + thông báo, không bao giờ ghi đè lên disk mới.
10. **Batch-write semantics** (SF-3, consumer bởi SF-5):
    - **Stale-check**: trước khi ghi từng file, re-stat + so `(size, mtime)` snapshot lúc search; mismatch → file đó bị SKIP + đưa vào báo cáo "đổi ngoài + thử lại" (không ghi đè im lặng).
    - **Partial failure**: fail-stop ở file đầu lỗi; báo cáo 3 lớp: đã ghi / đã skip (stale-dirty) / chưa đụng. SSH verdict theo `live/unverifiable/exited` — response mất = `unverifiable`, KHÔNG tự báo failed-when-maybe-applied.
    - **Byte-preserve**: replace áp trên bytes gốc, chỉ span match đổi; EOL/BOM/encoding của phần còn lại giữ nguyên (đọc bytes, decode theo encoding phát hiện, encode lại — không normalize).
11. **Results cap** (SF-3): per-file 50 matches, tổng 200 file / 1000 matches, hiển thị chỉ báo truncated (VSCode-parity).
12. **Interface `PaletteCommandEntry` pinned** (SF-1 sở hữu, SF-2/3/4 code against): `{ id: string (dot-namespaced, vd 'explorer.revealActive'), titleKey: string (i18n key, KHÔNG literal), category: 'file'|'edit'|'view'|'git'|'terminal'|'plugin', when?: PreconditionId, run: KeybindingActionId | (() => void), source: 'core'|'plugin'|'cmd-j' }` — **SF-1 đã implement thêm `descriptionKey?: string` (additive, review P2 chấp nhận)**. Pattern lặp giữa các SF chấm dứt ở đây. Lưu ý degradation đã-khai-báo: chỉ ~20/133 core actions có handler pathway ở SF-1 — convergence SF-6 đếm số chạy-thật khi verify.
13. Designer phase: chỉ SF-1 + SF-2 (visual-heavy: surface mới hoàn chỉnh). SF-3/SF-4 extend surface có sẵn theo pattern/component hiện có → `Design: none`. (Decision flagged — nếu user muốn designer cho SF-3/4 thì nói khi approve.)

## SF structure (5 SF · 3 tier · 2 phase)

Phase rule: Phase 1 = SF-1..4 (tier 0-1) — shippable: điều hướng VSCode-grade hoàn chỉnh, RELEASE CHECKPOINT = **SF-6** (first-class node, không prose — plan-critic P0) trước SF-5. Phase 2 = SF-5.

### SF-1 ⌘⇧P Command palette + unified registry — Tier 0 (Phase 1/2 — shippable: nền điều khiển)
Registry gộp 3 nguồn lệnh (core `KeybindingActionId` definitions-core-1..4, plugin palette, cmd-j quick-actions) qua `app-command-dispatch` → palette UI `CommandDialog` lazy-mounted, fuzzy, recent-commands, i18n, platform labels, `PaletteCommandEntry` shape như [QĐ-12]. Scope policy terminal-vs-editor theo `TerminalShortcutPolicy`.
Tasks: registry unify + `PaletteCommandEntry` contract / palette modal + lazy mount / ⌘⇧P binding + conflict policy / catalog core-1..4 palette-visible / plugin palette source / cmd-j surfacing / recent + fuzzy rank (5 truy vấn pinned trong pack) / i18n catalog + platform labels (SF-2/3/4/5 chỉ add entries) / modal-return-focus + FeatureTips ripple / startup budget assert (palette module KHÔNG nằm trong startup import graph) / e2e walkthrough.
Acceptance (tier-gate: CHỈ test thứ tier 0 cung cấp): SC1; ⌘⇧P không capture key khi terminal focus (policy); 3 nguồn lệnh hiện tại (core/plugin/cmd-j) hiển thị đúng category + chạy được. (Lệnh của SF-2/3/4 xuất hiện trong palette = hệ quả của contract QĐ-12, verify ở convergence — KHÔNG phải gate SF-1.)

### SF-2 Explorer VSCode-parity — Tier 1 (Phase 1/2 — shippable: explorer dùng hàng ngày)
Nâng `FileExplorer*` (right-sidebar) lên behavior VSCode explorer (reference: `src/vs/workbench/contrib/files/browser/views/explorerView.ts`, `explorerViewer.ts`, `openEditorsView.ts` trong vscode clone): **reveal active file** (auto-reveal + scroll, setting toggle), **Open Editors section** (collapsible, click focus, middle-click close), indentation guides, keyboard nav parity (↑↓←→ Enter F2 Delete, type-ahead), context menu thêm (Reveal in Finder/terminal), inline new file/folder chuẩn hóa focus/commit/cancel như VSCode, delete: local → OS trash (đã có), **remote → vĩnh viễn sau confirm [QĐ-8]**, explorer settings (auto-reveal on/off, compact folders on/off).
Tasks: reveal-active + setting (đúng 1 lần, debounce 150ms, test switch-worktree×5) / Open Editors section / indentation guides / keyboard nav parity + type-ahead / context menu parity / new-entry inline VSCode-focus / delete local trash + remote confirm semantics / compact folders / explorer settings section / i18n / unit + walkthrough.
Acceptance: SC2 + folder workspace chạy trọn flow (không đòi git) + remote-delete confirm hiện đúng文案 (SSH sandbox).

### SF-3 Search & Replace toàn workspace — Tier 1 (Phase 1/2 — shippable: rename/refactor hàng loạt)
Content-search IPC mới (rg content mode, sibling `filesystem-search-file-paths.ts`) + results tree group-theo-file với match highlight + toggles case/word/regex + replace field + per-match/per-file/Replace All + **hosted batch-write service** với 3 semantics [QĐ-10] + keyboard nav (Enter mở, F4 next) + preserve-case toggle + results cap [QĐ-11] + search history.
Tasks: content-search IPC + streaming / results tree UI + highlight + cap / toggles parity / replace field + per-target flows / replace-all confirm / open-dirty reconciliation (exclusion + warning list) / **batch-write core: byte-preserve + self-write suppression (recordSelfWrite)** — land TRƯỚC UI polish để SF-5 mở khóa sớm / **batch-write semantics: stale-check + báo cáo 3 lớp + SSH `live/unverifiable/exited`** / SSH host routing + rg-missing guidance / keyboard nav (F4 binding SF-3 sở hữu) / search history (recent queries) / i18n entries / unit + SSH sandbox + walkthrough với fixture pinned.
Acceptance: SC3 (fixture 5-file/7-match trong context pack) + SSH worktree chạy trọn flow + file đang mở dirty bị loại đúng.

### SF-4 Editor chrome & tabs parity — Tier 1 (Phase 1/2 — shippable: cảm giác editor "thật")
Breadcrumbs path-level trong `EditorPanelHeaderPath`, tab pin/preview wiring (data model đã có `Tab.isPreview/isPinned` — single-click preview + double-click pin, preview-tab nhường chỗ), tab context menu parity (Close Others/Right/Saved, Copy Path, Reveal), split keyboard affordances (⌘\ split, ⌘1/2/3 focus group), settings mới (sticky scroll, breadcrumb toggle). Regression: mobile projection contracts (`runtime-mobile-session-tab-contracts`) — isPreview/isPinned đã nằm trên wire; shape đổi → additive-only + ratchet parity test.
Tasks: breadcrumbs component + toggle / preview-tab behavior wiring / pin UX + persistence / tab context menu / split ⌘\ + group focus keys / sticky scroll setting / settings section mở rộng / mobile projection ratchet check / i18n / regression sweep viewers (render model không vỡ) / walkthrough.
Acceptance: preview-tab nhường chỗ đúng sau khi mở file thứ 2; ⌘\ tạo editor pane bên phải; viewer render-model regression suite xanh; mobile ratchet parity pass (wire shape không đổi hoặc additive).

### SF-5 ⌘K Inline AI edit (agent-CLI) — Tier 2 (Phase 2/2 — shippable: Cursor-feel, cắt được)
⌘K trong editor scope → prompt widget inline → gọi agent CLI headless (local + SSH theo pattern `source-control-remote-generation.ts`, structured streaming qua RPC capability-gated) → diff preview inline tại range chọn (reuse Monaco diff infra) → Accept/Reject/Cancel theo **[DRIFT-RULE QĐ-9]**; Accept đi qua **batch-write service của SF-3** [QĐ-10]; job hiện trong agent-status store (KHÔNG tạo kênh status song song); cancel dừng stream + không touch file.
Tasks: probe latency `claude -p` local + **probe agent CLI presence/auth + cold-start SSH host** (exit artifact: báo cáo cold/warm ms từng host + presence/auth verdict + quyết định enable/disabled-with-message ghi vào pack) / ⌘K binding editor-scope (terminal policy) / prompt widget UI + selection range capture + base snapshot / agent invocation + streaming (local) / SSH host variant / inline diff preview + apply-range mapping (WATCH: nặng nhất epic — sẵn sàng split) / accept-reject-cancel + DRIFT-RULE conflict flow (WATCH: tương tự) / self-write integration qua batch-write (SF-3) / agent-status store integration / timeout + cancel + error i18n / tests + walkthrough.
Acceptance: SC4 theo [DRIFT-RULE] + cancel giữa stream để file nguyên vẹn + job visible trong sidebar agent + SSH worktree ⌘K chạy trên execution host (hoặc disabled message nếu probe thấy host thiếu CLI).

## Dependencies (DAG)

SF-1 → SF-2, SF-3, SF-4 (registry + contract `PaletteCommandEntry` cho mọi command mới)
SF-1, SF-2, SF-3, SF-4 → **SF-6 checkpoint-phase1** (gate node: security-audit battery + convergence palette verify + final verify trên nhánh đích + RELEASE cut Phase 1)
SF-3 → SF-5 (batch-write service — core land sớm trong SF-3)
SF-4 → SF-5 (preview-tab yield semantics + nghĩa "active editor" khi capture selection — KHÔNG phải "chrome host", split editor đã có sẵn)
SF-6 → SF-5 (checkpoint phải PASS trước khi code AI)
KHÔNG có edge SF-2 ↔ SF-3 ↔ SF-4 (song song tier 1).

### SF-6 Phase-1 checkpoint: security + convergence — Tier 2 (gate node — KHÔNG phải dev SF, 6 tasks là trọn vẹn gate)
Owner: verifier + security-audit. Acceptance: (1) merge-check 4 SF trên nhánh đích (ancestor check từng sf-branch), (2) security-audit battery (secrets/.env trong diff, exec-bit mới, permissions, lockfile-deps — P0/P1 còn thì KHÔNG checkpoint), (3) convergence: lệnh mới của SF-2/3/4 đếm được trong ⌘⇧P qua contract QĐ-12, (4) final verify trên nhánh đích (tests + build + walkthrough), (5) RELEASE cut Phase 1 (theo release fork flow) + (6) release-notes/changelog entry.
Tasks: merge-check 4 branches / security-audit battery / convergence palette count / final verify tests+build+walkthrough / release cut Phase 1 / release-notes entry.
Acceptance: battery sạch P0/P1 + convergence count ≥ (số lệnh mới 3 SF, liệt kê trong pack) + release Phase 1 cài được.

**Tier tổng:** 0=SF-1 · 1=SF-2,3,4 · 2=SF-6 · 3=SF-5. Critical path: SF-1 → SF-3 → SF-6 → SF-5.

## Risks & probes (fold vào tasks)

- Probe SF-5: latency `claude -p` cold-start local + SSH host CLI presence/auth (2 task riêng, TRƯỚC code, exit artifact = báo cáo số đo + quyết định enable/disable).
- Probe SF-3: RPC `files.*` có carry content-search stream không opcode mới không (18 methods hiện có trong `rpc/methods/files.ts`, gồm `files.search` + `files.searchPaths` — enumerate trong pack; nếu cần opcode mới → capability-negotiate).
- activeModal union ripple (modal-return-focus, FeatureTips) — task trong SF-1.
- Keyboard conflicts terminal/tiptap/monaco — mỗi SF có 1 task sweep policy + regression.
- Folder-workspace search: không có .gitignore → mặc định search tất cả (hidden files theo toggle hiện có) — ghi rõ trong pack SF-3.

## Cross-cutting (mọi SF)

Cross-platform shortcut labels · i18n catalog · STYLEGUIDE tokens · lazy-mount + startup budget · wire-safety (tab/palette projection additive-only) · browser walkthrough Rule 0 (screenshot BEFORE/AFTER + flow) · tester độc lập (code-reviewer) trước merge · story-verify sạch trước Done.
