# S3a-T3 — `@wakii/question-editor` + authoring wizard v1 (+review step) — DoD evidence

**Date:** 2026-10-31 · **Branch:** `s3a-t3-editor` · **ADR:** `docs/adr/0019-authoring-review-and-import-drift.md`

## 1) Test runs (thật, chạy trước khi commit)

```
=== @wakii/fe-shared test (gồm 55 spec mới question-editor/) ===
Test Files  14 passed (14)
     Tests  195 passed (195)

=== @wakii/fe-shared typecheck ===
tsc --noEmit  → PASS (0 error)

=== @wakii/remote-authoring test (Wizard integration + api governance) ===
Test Files   3 passed (3)
     Tests   18 passed (18)

=== @wakii/remote-authoring typecheck ===
tsc --noEmit  → PASS (0 error)

=== @wakii/remote-authoring build ===
Rspack compiled with 2 warnings in 7.15 s
(warnings: asset-size advisory cho standalone debug bundle + node url.parse
deprecation từ tooling — không phải lỗi; index entry MF OK)

=== shell typecheck (không đụng — smoke) ===
tsc --noEmit  → PASS
```

## 2) Browser evidence — standalone :4004 (Playwright)

| Screenshot | Nội dung |
|---|---|
| `s3a-t3-wizard-standalone.png` | Bước 1 basicInfo: StepHeader 5 bước (1 basicInfo → 5 publishFor), user switcher (Author ONLINE_TESTS_INPUT / Reviewer / Guest), tag governance `draft → in_review → approved → published (ADR-0019)`, gate Next disable khi chưa có title, footer Back/Lưu/Next |
| `s3a-t3-wizard-content-matching.png` | Bước 3 content: Reading passage editor + picker "Thêm câu hỏi" + card `Câu 1 — select-per-statement` render **MatchingEditor** (statements × options × allowReuse × correct-answer select), tag "chưa lưu" (dirty tracking) |

Luồng demo nhìn thấy trong ảnh: config IELTS reading (`[basicInfo, excelImport, content, preview, publishFor]`, contentEditor section, market DOL).

## 3) Contract khóa bởi test (trích)

- **Review/approve (S3a-T3 Step 3):** author thường approve → `ReviewStateError`; approve cần ONLINE_TESTS_INPUT **+** ONLINE_TESTS_REVIEWER; reject bắt buộc reason; publish chỉ từ `approved` + cần target; MỌI transition có audit event (`review-state.spec.ts`, `Wizard.test.tsx` — publish button disabled khi chưa approved, audit chain render who/when/from→to).
- **Legacy-import map publish→approved** (ADR-0019 D2): `applyLegacyImportPublish` → status `approved` (KHÔNG published) + audit reason ghi ADR-0019 (`review-state.spec.ts`, `wizard-api.test.ts`).
- **Excel import 2 behavior** (ADR-0019 D3): k10 validate — 1 lỗi → api **không gọi**; g12 queue — upload → poll → done/failed, lỗi server surface từ job (`excel-import.spec.ts`, Wizard steps test cả 2 mode).
- **Editor emit hợp schema:** mọi editor output `parseQuestion` PASS; FLOW_CHART_COMPLEX resolve editor V2 riêng (legacy stuck V1); loud-fail khi thiếu editor (`editors.spec.tsx`).
- **Lock single-user:** người 2 → `held-by-other` + holder; unmount → release; heartbeat fail → `lost` (`edit-lock.spec.tsx`).
- **Revision:** mỗi save = revision mới; revert tạo revision MỚI không ghi đè (`revision.spec.ts`, `wizard-api.test.ts`).

## 4) Đã wire sẵn (gen-app --remote — house standard)

`platform/docker-compose.yml` (remote-authoring :4004 + healthcheck) · `platform/gateway/nginx/nginx.conf` (`/remotes/authoring/`) · `platform/.env.example` (REMOTE_AUTHORING_PORT/URL) · `platform/conventions/05-ports.md` (row 4004) · `pnpm-lock.yaml` (importer mới).

## 5) Ngoài scope (next steps — ghi trong app/remotes/authoring/README.md)

Shell slot (Route + RemoteSlot + NavBar — gen-app không tự sửa shell) · backend contracts/exams authoring surface (thay InMemory bằng HTTP transport) · .xlsx binary parser adapter.
