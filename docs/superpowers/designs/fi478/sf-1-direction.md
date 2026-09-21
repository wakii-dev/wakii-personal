# SF-1 Design Direction — Command Palette ⌘⇧P (CHỐT: hướng B — VSCode parity)

Nguồn: `sf-1-palette-b.html` (user chọn 21/09/2026 qua design gate). Prototype là source of truth visual; các file a/c giữ làm tham khảo bị loại.

## Tokens & structure (theo prototype B — map từ main.css .dark)
- Palette: **600px**, `--card` #171717 **solid** (KHÔNG backdrop-blur, KHÔNG translucency), radius `--radius-sm` 6px, border `--border`, shadow `--shadow-floating` duy nhất
- Scrim phẳng rgba(0,0,0,0.45), KHÔNG blur
- Position top 15% center
- Input row: mode prefix **">"** tĩnh muted + input 13px không chip ⌘⇧P bên phải
- Row: **full-bleed KHÔNG rounded**, cao ~28px, padding 5px 14px, text 13px; icon lucide 15px muted
- Title + desc cùng dòng: desc 12px muted `—` phân cách (desc chỉ render khi entry có)
- Keybinding: **text mono 11px muted bên phải** — KHÔNG chip, KHÔNG keycap
- Selected: `--accent` #404040 đặc, không viền
- Highlight match: màu `--markdown-search-match` (#facc15) — token có sẵn, không invent
- Group: chỉ header **"Gần đây" italic 12px** khi input rỗng; search → flat KHÔNG heading
- Footer: trái căn, 11px muted, phím mono (`↑↓ điều hướng · ↵ chạy · esc đóng`), border-top
- Empty state: "Không có lệnh nào khớp «q»" + gợi ý ⌘P tệp / ⌘J palette

## Behavior
- Fuzzy subsequence + score (consecutive +6, word-boundary +5, base +2); search trên title ×3 + id ×1; sort score desc
- Empty input → Recent (persist LRU) + phần còn lại; Enter chạy qua `app-command-dispatch`; Esc đóng; ↑↓ wrap; mouse hover = select; click = chạy
- ⌘⇧P mở/đóng; KHÔNG capture khi terminal focus (TerminalShortcutPolicy)
- 3 preset demo states của prototype = acceptance states

## Production mapping (không phụ thuộc hướng chọn)
- Render từ registry `PaletteCommandEntry` thật (core + plugin + cmd-j); label qua i18n `titleKey`; shortcut qua `ShortcutKeyCombo` per-platform (⌘/Ctrl — không hardcode Meta)
- Lazy-mount như QuickOpen (startup budget assert); KHÔNG sửa `ui/command.tsx` primitive — dùng cmdk primitives với override className ở component SF-1 sở hữu
- Nền dark-first; light mode theo token tự động

## Out-of-scope visual
- Không group theo category khi search; không badge provenance; không hero empty-state (đó là hướng C bị loại)
