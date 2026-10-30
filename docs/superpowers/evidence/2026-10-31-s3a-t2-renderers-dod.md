# S3a-T2 renderers — DoD evidence (verify:quick + parity) — 2026-10-31

Scope: `app/shared/**` (fe-shared) — `question/src/registry.ts` (mở rộng RendererDef),
`question/src/renderers/**` (12 renderer + host), `question/fixtures.ts`,
`question/parity/**` (harness), specs, config (vitest/tsconfig), `package.json`
(deps: @dnd-kit/*, react peer, testing devDeps, playwright 1.64.1-match cached
chromium-1248). KHÔNG đụng 4 file READ-LOCKED fe-shared, KHÔNG đụng shell/remotes
(ExamPage vẫn dùng switch mock của T4 — rewiring qua registry là việc tích hợp sau),
KHÔNG đụng contracts/, services/.

## Step 1 — registry thay switch

`src/registry.ts`: `RendererDef` mở rộng `{componentKey, scorerKind, Component?,
MobileComponent?}` + `QuestionRendererProps` (value/onChange ĐÚNG shape `userAnswers`
của semantic). `resolveRenderer` giữ loud-fail T1. Host `QuestionRenderer.tsx`:
`pickRendererId` (text-blank + x/y → diagram-label; + bảng → table-completion) →
resolve → render; `useMediaQuery('(max-width: 768px)')` chọn MobileComponent nếu
đã đăng ký. `registerAllRenderers()` idempotent — `registry.spec.ts` khoá: 12/12 id,
scorerKind mirror SEMANTICS (không thể lệch schema), CHỈ drag-pair có MobileComponent.

## Step 2 — 12 renderer (IELTS family)

10 semantics + 2 variant S5 (table-completion, diagram-label). Matching ×4 legacy
near-dupe → MỘT renderer tham số hoá theo `type` (verify diff legacy: chỉ khác nhãn
prefix + numbering roman/abc). TextBlank = view-mode AST walker (legacy `blank-v2`
node id + fixture `blank` shape) — không cần Slate runtime. DragPair/OrderedList/
Categorize dùng @dnd-kit 6.3.1/10.0.0/3.2.2 (deps mới của fe-shared). RecordAudio =
MediaRecorder local (port useSpeechRecorder remote ai-mock-test — flow S1 đã chạy thật).

## Step 3 — mobile policy (D.2)

Verify từ CODE legacy `libs/domains/ielts-test/src/ui/questionMobileV2/`:
`DoTestDragIn/OutAnswerMobileV2` dùng QuestionItemSelectBordered = tap-select (không
drag) → **chỉ drag-pair đăng ký `MobileComponent`** (DragPairMobile: tap chip → tap
spot). Matching mobile legacy = select row cùng interaction → responsive base.
11 renderer còn lại responsive-first (CSS grid/flex, không nhân bản theo viewport).

## DoD: verify:quick PASS 9/9

```
$ pnpm run verify:quick
verify:quick base=HEAD files=82 apps=[fe-shared] services=[] events=0 contracts=0 fallback=yes
secrets gitleaks                     PASS 3s
fe-shared test                       PASS 4s
shell typecheck (fallback)           PASS 2s
remote-tasks typecheck (fallback)    PASS 3s
remote-activity typecheck (fallback) PASS 1s
remote-ai-mock-test typecheck (fallback) PASS 2s
admin typecheck (fallback)           PASS 3s
contracts spectral (fallback)        PASS 1s
learner-events fixtures (fallback)   PASS 1s
SUMMARY pass=9 fail=0 total=21s
```

Thêm (chạy tay): `pnpm --filter shell test` → 62/62 PASS (shell consumes fe-shared
qua source — renderers không vỡ consumer); `pnpm --filter shell build` → PASS
(2 warnings swiper peer + asset size — pre-existing từ T4, không liên quan);
`pnpm --filter @wakii/fe-shared typecheck` → PASS (tsconfig mới cho fe-shared,
strict + noUnusedLocals).

## DoD: test suite fe-shared 82/82 PASS (5 files)

- `renderers.spec.tsx` (24 test mới): fixtures schema-sạch qua `parseQuestion` →
  render + user-event interaction thật (click radio/checkbox/select/tap-select/▲▼/
  bucket) → payload onChange đúng shape userAnswers từng semantic; loud-fail host;
  pickRendererId variant; forceMobile drag-pair; disabled state.
- `registry.spec.ts` (8): surface + 12/12 + scorerKind mirror + mobileVariant opt-in.
- `schema.spec.ts` (32) / `legacy-map.spec.ts` (13) / `flags.spec.ts` (5): giữ nguyên PASS
  (schema.spec + cast type cho union — tsconfig mới surfaces lỗi type cũ, không đổi behavior).

## Step 4 — visual parity harness

`question/parity/run-parity.mjs` (esbuild bundle gallery → Playwright chromium —
version 1.64.1 khớp chromium-1248 có sẵn trong cache máy, không download —
→ pixelmatch 8 vs `parity/baseline/`). 12 fixtures × 2 mode = 24 ảnh.

```
$ pnpm --filter @wakii/fe-shared parity
PASS   0.00% (24/24 — deterministic cùng máy, animations disabled)
SUMMARY: 24 pass · 0 baseline-seeded · 0 diff
```

Report committed: `app/shared/question/parity/report/diff-report.md` (+ screenshots
desktop/mobile từng renderer — samples: `docs/superpowers/evidence/s3a-t2-parity-*.png`).
Ngưỡng 2% px = layout-equivalent (không pixel-perfect).

## CHỜ-BẠN (đồng bộ goal-state CHỜ-OWNER #1)

Nửa "vs staging legacy screenshots" của Step 4 CHƯA chạy được: fixtures S0.5 thật +
staging URL + test account chưa có (T1 đã Substitute với coordinator ACK 2026-10-30).
Baseline v1 = cây mới tự-chuẩn (chống thối hoá layout); runner đã chặn sẵn
`LEGACY_DIR` env — khi có staging, chụp legacy vào đó là bật được so sánh.

## Ghi chú deps (pnpm-lock.yaml đổi)

fe-shared: + `@dnd-kit/core|sortable|utilities` (deps — chỉ bundle vào consumer nào
import `question/renderers`), + peer `react/react-dom/@wakii/ui-kit` (+ devDeps cùng
version catalog 19.3.0 cho test/typecheck), devDeps testing (mirror remote tasks:
jsdom 27, @testing-library 16.3/14.6/6.9), `@playwright/test` 1.64.1, esbuild 0.28,
pixelmatch 8, pngjs 7. Không đụng catalog/mfToolkit pins.
