# @wakii/remote-exams

FE remote `exams` — Slice 3b (WAKII-MASTER-PLAN.md §17): vertical THPT **k10 · k12 · g12 · hsa**.

## Ý tưởng cốt lõi (deep-read proof §17)

Năm grade-banks legacy (~216k LOC: k10 38.5k · k12 56.4k · g12 37.6k · hsa 47.2k + sat) là **MỘT shape đóng dấu 5 lần** (landing + marketer + data-entry + do-test). Slice này extract shared core **một lần**, mỗi grade chỉ là MỘT definition:

```
src/verticals/thpt/
├── definition.ts     # ThptGradeDefinition — THE ONE config (zod mirror của
│                     #   contracts/exams/schemas/thpt-grade.schema.json)
├── pipeline.ts       # runGradePipeline — MỘT pipeline: wizard + transform lấy
│                     #   TỪ definition; parse/renderer qua canonical semantics
├── fixtures.ts       # fixtures evidence-based cho golden test
├── mini-schema.ts    # JSON-Schema-subset validator (test helper — contract sync)
├── index.ts          # barrel + đăng ký 4 grade definitions
└── grades/
    ├── k10.ts        # entry · Toán/Văn/NN-HN · thpt-10 · editor 'section' · provinces = Open Q
    ├── k12.ts        # graduation · 11 môn (legacy tree) · thpt-10 · editor 'flat'
    ├── g12.ts        # graduation · 11 môn · thpt-10 · editor 'flat' (reference — plan §17 Step 2)
    └── hsa.ts        # aptitude · per-university · quy-doi · editor 'section' · marketer per-university
```

**Không có `if (grade)` trong engine** — mọi khác biệt giữa các grade nằm trong definition (cùng tinh thần renderer registry của `@wakii/question`: config-driven, loud-fail khi thiếu).

## Golden test (§17 Step 4)

`src/verticals/thpt/definition.spec.ts`:

1. **Contract sync** — cả 4 definition validate qua JSON Schema contract (nguồn sự thật).
2. **Golden coverage THPT families** — mọi key `k10/k12/g12/hsa` trong S0.5 `question-types.inventory.json` (55+20+70+9) đều map được qua `legacy-map.ts` lên canonical semantics, không sót key nào.
3. **Same pipeline, only definition differs** — fixture g12 và k10 đi qua CÙNG `runGradePipeline`; gắn fixture g12 vào definition k12 (cùng hệ môn) → kết quả per-question identical; chỉ wizard/transform đổi theo definition.
4. **Registry loud-fail** — grade lạ throw (không silent-default như legacy).

## Trạng thái

- Hiện tại: config + pipeline logic + golden tests (không UI).
- MF wiring (rspack + expose + port theo `platform/conventions/05`) landed cùng UI do-test của Slice 3b.
- Scoring: `definition.scoring.transform` (`thpt-10` | `quy-doi`) là seam cho THE ONE scorer của `services/exams-svc` — engine trả `scaled: null` cho THPT cho tới khi transform port theo vòng golden-master (sau khi S0.5 snapshots mở rộng vào các grade — S3b T3, Appendix A).
