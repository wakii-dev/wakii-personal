---
name: issue-fix-loop
description: Đọc open GitHub issues (wakii-dev/wakii + wakii-dev/wakii-site) và cải thiện từng issue — fix trên NHÁNH MỚI + tạo PR khi xong. KHÔNG BAO GIỜ push thẳng main/integration branch. Chạy 1 iteration mỗi lần gọi (dùng qua cron hoặc /issue-fix-loop).
---

# Issue Fix Loop — 1 iteration mỗi lần chạy

Vòng lặp cải thiện liên tục từ GitHub issues của 2 repo:
- `wakii-dev/wakii` (IDE sản phẩm — releases, kit, workflows; integration branch = `wakii-dev`)
- `wakii-dev/wakii-site` (website Astro — blog/docs/download; integration branch = `main`)

## Quy tắc BẤT BIẾN

1. **KHÔNG BAO GIỜ push thẳng `main`** (hoặc integration branch `wakii-dev` của repo IDE). Mọi thay đổi code/content: tạo nhánh mới → PR khi xong.
2. **Nhánh convention:** `issues/<số>-<slug-ngắn>` — base theo repo:
   - wakii-dev/wakii → nhánh từ `wakii-dev` (product branch), PR base `wakii-dev`.
   - wakii-dev/wakii-site → nhánh từ `main`, PR base `main` (merge = deploy Vercel).
3. **PR là đầu ra bắt buộc** khi fix xong (title tham chiếu `(#<số>)`, body có evidence + `Closes #<số>`). **KHÔNG tự merge PR** — human gate.
4. **Issue nhãn `question`/quyết định sản phẩm** → KHÔNG code. Chỉ viết decision brief (analysis + đề xuất có chính kiến) comment lên issue, giữ open, ghi `waiting-owner` trong log.
5. **Evidence-first:** mọi acceptance dòng phải có command output/grep/browser check. NO EVIDENCE = NO CLAIM — không đóng issue thiếu evidence.
6. **Retry tạo-state → read-back trước.** Log mỗi iteration 1 dòng vào `/tmp/issues-loop.log`.
7. **Kiểm `df -h /System/Volumes/Data`** trước build nặng (máy từng đầy 100%). Build astro/cài node_modules cần ≥2GB.
8. Lớn (≥1 ngày công hoặc chạm kiến trúc) → KHÔNG làm trực tiếp: soạn spec/plan, comment proposal lên issue, đề xuất chạy story-workflow, ghi `story-proposed` trong log.

## Iteration flow (mỗi lần chạy)

1. **Đọc issues:** `gh issue list --repo wakii-dev/wakii --state open` + `--repo wakii-dev/wakii-site --state open`. Với issue đã có Progress comment từ iteration trước: đọc comment mới nhất (owner trả lời? PR đã merge?) → cập nhật trạng thái.
2. **Chọn MỘT item actionable cao nhất** chưa xong. Ưu tiên: enhancement scope rõ > question cần brief. Bỏ qua issue đang chờ owner/PR review.
3. **Xử lý:** nhánh mới → implement tối thiểu đúng acceptance trong issue → verify (build/lint/test/grep dist) → push nhánh → `gh pr create` → comment evidence + PR link lên issue. Acceptance đủ + PR mở → đóng issue (reopen nếu owner phản đối).
4. **Ghi log** + tóm tắt iteration cho user (làm gì, PR nào, còn gì).
5. **Dừng:** hết item actionable → "loop monitor mode" (đợi issue mới, không làm gì).

## Bối cảnh hiện tại (cập nhật khi xử lý xong từng item — xóa dòng đã xong)

- [x] **#2 wakii-dev/wakii** — DONE 2026-09-08: workflow `nightly-build.yml` + release `nightly` (8 assets) + download page stable/nightly (keys `downloads.ts.nightly` EN/VI) — merge qua PR #4 (wakii-site). Issue đã đóng.
- [~] **#3 wakii-dev/wakii** — **story-proposed 2026-09-08** (comment 5581973596): infra `SkillPackageManifestV1` (cloud) đã có; kit 9 agents + 17 skills chưa có manifest → đề xuất kit-manifest-v1 schema + 3 slice qua story-workflow (slice 3 đụng installer = cần owner review kiến trúc). Chờ owner duyệt story — KHÔNG code trực tiếp.
- [~] **#4 wakii-dev/wakii** — decision brief 3 hướng ĐÃ POST (comment 5581282718: khuyến nghị MCP-first qua guard codes, ACP hoãn) — chờ owner quyết, KHÔNG code thêm.
- [~] **#5 wakii-dev/wakii** — Phase 1 IMPLEMENTED local (branch `issues/5-story-mcp-server` @ `632a2fe` trong **local kit repo** — smoke GREEN 4 tool read-only + traversal-guard). ⚠ **BLOCKED-PUBLISH**: repo kit chưa có trên GitHub (wakii-dev org chỉ 6 repos; `VuHoi/story-team-kit` 404) → chờ owner quyết tạo remote (public/private) hoặc đưa kit vào product repo. Progress comment đã post (5583916516).
- [x] **#9 wakii-dev/wakii** — đối chiếu spec-kit ↔ Wakii ĐÃ POST (comment 5582927134: mapping 7 hàng + interop adapter spec-kit→bracket, một chiều, không đụng runtime) — chờ owner xem, tạm xong phần analysis.
- [ ] **#6 wakii-dev/wakii** — BLOCKED bởi #3 (manifest) — đợi.
- [ ] **#7 wakii-dev/wakii** — WATCH list (tracking issue) — không actionable.
- Issue mới từ session song song (research vòng 3: spec-kit 134k★) — ghép nguồn với weekly loop của session này.

## Vệ sinh

- Repo wakii-dev/wakii: remote của local orca repo tên `wakii-dev` → `git push wakii-dev <nhánh>`.
- Repo wakii-site: remote `origin` → `git push origin <nhánh>`.
- JSON parse bằng python3 (jq cấm). Linear (nếu cần) qua orca CLI.
