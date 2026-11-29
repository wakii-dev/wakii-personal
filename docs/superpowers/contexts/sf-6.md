# SF-6 Context Pack — Phase-1 checkpoint: security + convergence (gate node)
> Đọc file này THAY VÌ tự tổng hợp. Epic spec: `docs/superpowers/specs/2026-09-21-editor-vscode-parity-design.md`. Bracket: `docs/superpowers/brackets/fi478-editor-vscode-parity.md`. **Gate node — owner: verifier + security-audit. KHÔNG phải dev SF (6 tasks = trọn vẹn gate, deviation được ghi trong spec).**

## Spec slice (chỉ phần SF-6 chịu trách nhiệm)
1. **Merge-check**: cả 4 sf-branch (SF-1..4) đã merge về nhánh đích `story/<epic>-<slug>` — ancestor check từng branch (`git merge-base --is-ancestor`), rev-list count đích..sf == 0.
2. **Security-audit battery** (security-audit agent): secrets/.env trong diff story, exec-bit mới, permissions, lockfile-deps. **P0/P1 còn → KHÔNG checkpoint** (phase không qua gate).
3. **Convergence palette verify**: lệnh mới của SF-2/3/4 (danh sách `PaletteCommandEntry.id` lấy từ context packs + code merge) đếm được trong ⌘⇧P — bật app, palette hiện đủ; count so danh sách.
4. **Final verify trên nhánh đích**: `pnpm tc`, test suite, build, browser walkthrough luồng chính (mở file → palette → search&replace → chrome keys).
5. **RELEASE cut Phase 1** theo release fork flow (dispatch `fork-release-cut.yml`) — release Phase 1 PHẢI cài được và chứa đủ SF-1..4.
6. **Release-notes entry**: ghi changelog Phase 1 (4 cụm tính năng, hạn chế đã biết nếu có).
7. KHÔNG launch SF-5 khi bất kỳ mục nào trên chưa PASS.

## Touch map (files SF-N tạo/sở hữu)
- Chỉ đọc + báo cáo: mọi diff story trên nhánh đích; không sửa code sản phẩm.
- Ghi: audit comment trên epic Linear, release notes entry, verdict file `/tmp/story/<epic>/checkpoint-phase1.md` (VERDICT + evidence — pattern VERDICT-OUTBOX).
- Fix code nếu gate đỏ → KHÔNG tự fix: dispatch rollback-fixer hoặc trả SF tương ứng reopen (dev SF sở hữu code).

## ACCEPTANCE (user-visible)
- Release Phase 1 (app build) cài được: ⌘⇧P palette + explorer VSCode + ⌘⇧F replace + chrome keys đều hoạt động trong bản cài.
- Battery security không còn P0/P1.
- Convergence: đếm được ≥ N lệnh mới trong palette (N = số entries SF-2/3/4 đã đăng ký, liệt kê trong verdict).

## Boundary (KHÔNG làm)
- KHÔNG fix code trực tiếp (tester không fix — dispatch lại SF sở hữu hoặc rollback-fixer).
- KHÔNG launch SF-5 khi gate đỏ.
- KHÔNG merge vào main (người dùng tự merge — agents dừng ở nhánh đích + PR).
