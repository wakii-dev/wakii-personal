# SF-1 ⌘⇧P Command palette + unified registry — Plan (task task_bfa8cdb1f5c1)

Date: 2026-09-22 · Worktree: wakii-dev/sf-1-palette-registry · Dest: story/fi478-editor-vscode-parity
Spec: docs/superpowers/contexts/sf-1.md · Design: B (docs/superpowers/designs/fi478/sf-1-palette-b.html)
Linear: DEFERRED (workspace unreachable) · Done = merge + orchestration completed

## Kiến trúc

- **Contract** (`palette-command-registry.ts`): `PaletteCommandEntry` theo QĐ-12 —
  `{ id, titleKey, category, when?, run: KeybindingActionId | (() => void), source }`;
  `PreconditionId` union mở rộng dần, hiện `'hasActiveWorktree'`.
- **3 nguồn**: core = `KEYBINDING_DEFINITIONS` core-1..4 (flag `paletteVisible !== false`,
  titleKey = `commandPalette.core.<id>`, fallback = definition.title); plugin =
  `usePluginCommands()` (không trùng cmd-j vì cmd-j catalog không spread plugin);
  cmd-j = `getCmdJQuickActions()` (map category thủ công, chạy qua `CmdJQuickActionContext`
  với store actions — pattern `use-worktree-jump-palette-quick-actions.ts`).
- **⌘⇧P binding**: id `app.commandPalette` (union additive), definition trong core-1 cạnh
  `worktree.quickOpen`, default `Mod+Shift+P` (chord còn trống — đã verify). Main-process
  allowlist `window-shortcut-policy.ts`: KHÔNG resolve khi `context === 'terminal'` (yield
  dưới cả 2 policy — acceptance). IPC `ui:toggleCommandPalette` → bridge toggle
  `openModal('command-palette')` mọi view.
- **UI**: Radix Dialog + cmdk primitives render TRỰC TIẾP trong component SF-1 sở hữu
  (check:code-quality chặn restyle primitive → đúng lối thoát design B cho phép:
  "dùng cmdk primitives với override className ở component sở hữu", không sửa
  ui/command.tsx): 600px, top-15%, radius-sm, card solid, shadow-floating, scrim flat
  black/45, input row tự dựng bằng `Command.Input` (prefix ">" thay SearchIcon),
  rows full-bleed qua `Command.Item`. Fuzzy subsequence
  (consecutive +6, word-boundary +5, base +2; title ×3 + id ×1) — pure module.
- **Recent**: `PersistedUIState.commandPaletteRecentIds?` (additive) → ui slice +
  hydration sanitize (cap 5, LRU).
- **Lazy mount**: `LAZY_MODAL_IDS` + lazyWithRetry + ModalBoundary (pattern QuickOpen) —
  registry/fuzzy chỉ nằm trong chunk palette.
- **Execution**: mọi entry qua `dispatchAppCommand(id, 'palette')` (union AppCommandSource
  thêm 'palette'); `createAppCommandHandlers` mở rộng cho action có pathway sẵn (store
  action / event bus / request module). Action surface-internal không có pathway: listed
  100%, Enter → false → toast unavailable (ghi rõ cho SF-6; pinned queries chỉ pin
  command chạy được).

## Tasks (commit granularity)

1. **Registry + fuzzy (TDD)**: `palette-fuzzy-rank.ts` + test (kèm 5 pinned queries
   fixture); `palette-command-registry.ts` + test (core count 100% khớp
   definitions-core-*.ts; category map; precondition filter; plugin/cmd-j mapping).
2. **Binding + plumbing**: types union + definitions-core-1 + `paletteVisible`;
   window-shortcut-policy (+ terminal-yield test 2 policies); main-window-shortcut-actions;
   preload ×2 + web shim; ipc-bridge toggle; activeModal variant + lazy-modal-mount-state +
   AppRootSurfaces lazy mount. Tests: policy + keybindings terminal context.
3. **CommandPalette UI** theo design B + mount-gating test (pattern
   QuickOpen.mount-gating.test.tsx).
4. **Plugin + cmd-j surfacing + dispatcher extension** ('palette' source + handler map
   cho action pathway-sẵn) + unavailable toast. Test dispatcher extension.
5. **Recent + i18n + labels**: PersistedUIState field + ui slice + hydration; `commandPalette.*`
   keys (chrome: placeholder/Gần đây/footer/empty/category); `pnpm run
   sync:localization-catalog` + `sync:localization-runtime-catalog`; shortcut labels qua
   `useShortcutLabel`/format (⌘/Ctrl per-platform).
6. **Ripple + startup assert**: modal-return-focus / modal-slot-dismissal enumerations;
   import-graph test ("palette không nằm trong startup import graph", template
   renderer-node-builtin-boundary.test.ts).
7. **Verify + evidence + merge**: acceptance từng dòng, pinned queries append vào
   context pack, Rule 0 browser verify 3 tầng (CDP, ORCA_BACKGROUND_LAUNCH=1),
   code-reviewer độc lập, merge no-ff về story branch, story-verify sf-1, task completed.

## Boundary

KHÔNG sửa: ui/command.tsx, QuickOpen.tsx, cmd-j UI, Monaco/tiptap keybindings, ⌘P/⌘J
behavior hiện có. KHÔNG thêm lệnh SF-2/3/4. KHÔNG hardcode Meta key.

## Rủi ro đã cân

- Execution coverage một phần (surface-internal) → SF-6 convergence + SF-2/3/4 sở hữu.
- i18n: không dịch 88 title × 5 locale trong SF-1 — fallback = title hiện có (en);
  chrome keys có en entries; locale khác lazy-load an toàn.
- Web client (paired) không nhận main-process shortcut — parity với ⌘P hiện có, không
  phải hỏng hóc mới.
