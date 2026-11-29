# SF-2 Design Direction — File Explorer VSCode-parity (CHỐT: hướng A — VSCode nguyên bản)

Nguồn: `sf-2-explorer-a.html` (user chọn 21/09/2026 qua design gate). Prototype là source of truth visual; b/c giữ làm tham khảo bị loại.

## Tokens & structure (theo prototype A — map từ main.css .dark)
- Explorer nền `--editor-surface` #1e1e1e (Dark Modern parity), KHÔNG dùng nền sidebar hiện tại
- Row **22px dày đặc**, text 12px; hover nền nhẹ hơn selected
- Selected/reveal: `--accent` #404040 đặc + flash animation 1 lần (700ms ease-out fade) cho reveal
- **Indent guides: lưới cứng 1px liền** (color-mix foreground 12%), mỗi depth 1 vạch đứng `--indent 16px`
- **File icon CÓ MÀU Seti-parity**: TS/TSX/JS xanh, JSON vàng, MD, folder vàng đất #dcb67a — ⚠️ 2 màu này CHƯA có token: thêm vào main.css .dark theo STYLEGUIDE process (flag quyết định token mới, khai báo trong task, KHÔNG hardcode trong component)
- Dirty: tên màu git (modified #e2c08d, untracked #81b88b) + **chữ M/U giữ nguyên như code hiện tại** (status rail không áp)
- **Open Editors section dọc** phía trên tree (chuẩn VSCode): collapsible, row active highlight, dirty dot → hover đổi thành ×, middle-click đóng
- **Action bar ẩn-hiện theo hover** pane: collapse-all, new file, new folder, filter
- Context menu: icon trái + shortcut text phải (không keycap chip), destructive màu --destructive; items: New File, New Folder, Reveal in Finder (⇧⌘R), Open in Terminal, Copy Path (⌥⌘C), Copy Relative Path (⇧⌥⌘C), Rename (F2), Delete (⌫)
- Inline rename/new: input thay tên, preselect tên trừ extension, Enter commit / Esc cancel / blur commit
- Filter strip: lọc prefix-match, giữ ancestor visibility

## Behavior
- Keyboard: ↑↓ di chuyển visible rows; → expand/vào con; ← collapse/lên cha; Enter mở/toggle; F2 rename; Delete xóa; type-ahead 700ms buffer
- Reveal active file: openAncestors + scrollIntoView + flash **đúng 1 lần** (debounce 150ms — spec SC2)
- Click file → select + sync editor breadcrumb (prototype); dir click = toggle; dblclick tên = rename
- Delete local = OS trash; remote SSH = dialog "xóa vĩnh viễn" (QĐ-8) — behavior, không nằm trong prototype

## Production mapping
- Áp lên `FileExplorer*` hiện có (right-sidebar) — KHÔNG panel mới; state mới = action file riêng theo pattern; settings section RIÊNG `ExplorerSettingsSection` (auto-reveal, compact folders)
- i18n add entries vào catalog SF-1; lệnh mới register `PaletteCommandEntry` (source 'core')
- Terminal path paste / drag-drop hiện có KHÔNG đổi

## Out-of-scope visual
- Không segmented tab ngang, không chip strip, không status rail (hướng C bị loại); không guides dotted (hướng B bị loại)
