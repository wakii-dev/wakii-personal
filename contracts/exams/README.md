# contracts/exams

Contract nguồn sự thật cho vertical exams (Slice 3a/3b — WAKII-MASTER-PLAN.md §16–17).

## Nội dung hiện tại

| File | Là gì |
|---|---|
| `schemas/thpt-grade.schema.json` | **ThptGradeDefinition** — THE ONE config mỗi grade THPT (k10/k12/g12/hsa) cung cấp cho shared core (§17 T1). Mirror zod: `app/remotes/exams/src/verticals/thpt/definition.ts`; golden test giữ 2 chiều đồng bộ (validate cả 4 definition qua JSON Schema này). |

## Open questions ghi trong contract (không chế dữ liệu)

- **`provinces` (k10)** — per-province variants (vd Ngoại ngữ chỉ Hà Nội): list chờ owner cung cấp (Open Q, plan §17 Step 1). Field có sẵn trong schema, chưa grade nào set.
- **`wizard.api`** — authoring API chưa có contract (seed `valid-for-pick`, design §268): path trong definition là placeholder theo vertical, chốt lại khi contracts/exams authoring land.
- **excelImport drift k10 vs g12** — legacy k10 validate-first vs g12 queue-polling đã silently diverge (design §270): quyết định reconcile CHƯA có → definition giữ step, behavior chốt sau ADR.

## Quan hệ với exams-svc

- `scoring.transform` (`thpt-10` | `quy-doi`) là transform id cho THE ONE scorer (`services/exams-svc/src/scoring/engine.ts`). Engine hiện trả `scaled: null` cho vertical THPT — transform port theo đúng vòng golden-master (S0.5 snapshots mở rộng vào k10/k12/g12/hsa ở S3b T3 trước, Appendix A).
- Submits/attempt lives trong `services/exams-svc` (S3a T4) — contract OpenAPI cho exams nằm ở task riêng (§3.5 flow).
