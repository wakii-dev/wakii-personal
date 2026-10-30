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
     Tests   19 passed (19)

=== @wakii/remote-authoring typecheck ===
tsc --noEmit  → PASS (0 error)

=== @wakii/remote-authoring build ===
Rspack compiled with 2 warnings in 7.15 s
(warnings: asset-size advisory cho standalone debug bundle + node url.parse
deprecation từ tooling — không phải lỗi; index entry MF OK)

=== shell typecheck (không đụng — smoke) ===
tsc --noEmit  → PASS

=== verify:quick (bash scripts/verify-quick.sh) ===
secrets gitleaks                     PASS
shell typecheck (fallback)           PASS
remote-tasks typecheck (fallback)    PASS
remote-activity typecheck (fallback) PASS
remote-ai-mock-test typecheck (fallback) PASS
admin typecheck (fallback)           PASS
fe-shared test (fallback)            PASS
contracts spectral (fallback)        PASS
learner-events fixtures (fallback)   PASS
SUMMARY pass=9 fail=0 total=27s
```

## 2) Browser evidence — standalone :4004 (Playwright)

| Screenshot | Nội dung |
|---|---|
| `s3a-t3-wizard-standalone.png` | Bước 1 basicInfo — **chrome doltech 1:1**: fixed 64px navbar (× close · step items Waiting/In progress · actions), user switcher (Author ONLINE_TESTS_INPUT / Reviewer / Guest), tag governance ADR-0019, nút [Create] disable khi thiếu title |
| `s3a-t3-wizard-content-matching.png` | Bước 3 "Tạo câu hỏi": nav step ✓✓ (finished) + 3 In progress + 4 Preview Waiting + 5 simplify; card 712px nền gray (BasicStepLayout + SectionCard); Reading passage + Matching editor; Review & duyệt + Audit chain (governance MỚI) |

**USER DIRECTIVE parity:** UI/UX wizard GIỐNG doltech (apps/lms-v2 admin sat-auto/question-bank
+ libs/ui StepHeader/figma) — steps/layout/flow 1:1, port sang @wakii/ui-kit. Mapping đầy đủ
doltech ↔ component: **`s3a-t3-doltech-wizard-mapping.md`** (cùng thư mục evidence này).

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
