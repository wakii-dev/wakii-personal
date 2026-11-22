# T4 student flow UI (/exam/:id) — DoD evidence (verify:quick) — 2026-10-30

Scope: shell-only — `app/shell/src/{exam-api.ts,pages/ExamPage.tsx,App.tsx,components/NavBar.tsx,env.d.ts}`
+ `app/shell/rspack.config.mjs` + `app/shell/vitest.config.ts` + `app/shell/tests/exam.test.tsx`.
Không đụng fe-shared (READ-LOCKED), không đụng contracts/, không đụng exams-svc (T3 đã merge).

## DoD: pnpm build shell → PASS

```
$ pnpm verify:quick
verify:quick base=HEAD files=8 apps=[shell] services=[] events=0 contracts=0 fallback=no
secrets gitleaks                     PASS 4s
shell typecheck                      PASS 3s
shell test                           PASS 7s
shell build                          PASS 2s
SUMMARY pass=4 fail=0 total=16s
```

Build 2 warnings (asset size chunk 28/70 + swiper peer version) — pre-existing của
landing/three.js, không liên quan ExamPage (barrel ui-kit đã được LoginPage import từ trước).

## Test suite: shell 62/62 PASS (11 files) — trong đó 7 test mới cho exam flow

`app/shell/tests/exam.test.tsx` (fetch stub tầng network — mirror mock data T3):
1. renders form: sections + questions + input theo semantic (radio/checkbox/TFN/ô điền/ghi âm)
2. trả lời đủ 4 semantic → nộp → POST body đúng contract
   (`idempotencyKey` UUID + `answers`: string key | string[] keys | map phát biểu | map ô điền,
   record-audio bỏ trống có chủ đích) → poll scored → kết quả (Đúng×3 / Sai / Chờ AI)
3. nộp 0 đáp án (answers optional — contract) → kết quả
4. 409 CONFLICT khi nộp → invalidate attempt → flip sang kết quả (attempt đã đóng ở phiên khác)
5. form 404 → Result "Không tìm thấy đề thi"
6. attempt đã scored lúc load → vào thẳng kết quả (không hiện form)
7. attempt pending lúc load → ScoringView ("đang chấm") → poll ~1s → kết quả

## Flow UI map sang contract exams.yaml v0.2.0 (T3)

- GET  `/api/exams/v1/forms/:formId` → đề (student view) + `mockAttemptId`
- POST `/api/exams/v1/attempts/:attemptId/submit` `{idempotencyKey, answers}` → 202 + handle
- GET  `/api/exams/v1/attempts/:attemptId` → poll `open|pending|partial|scored` (1s khi
  pending/partial) → ResultView khi `scored` (Statistic điểm + Progress + per-question badge)

## Ghi chú tích hợp

- Base URL build-time mới `__EXAMS_API_BASE_URL__`: dev native `http://localhost:3004`
  (CORS dev mở), prod `''` → same-origin `/api/exams/*` qua gateway :8080 (T3 cutover).
  Đã khai đủ 3 chỗ: rspack.config.mjs (DefinePlugin) + env.d.ts + vitest.config.ts (define stub).
- Vì sao dev-native mặc định :3004 chứ không :8080: gateway nginx KHÔNG emit CORS
  (thiết kế same-origin cho compose — grep nginx.conf không có Access-Control-*),
  browser trên :3000 gọi thẳng :8080 sẽ chết preflight. Đây cũng chính là pattern sẵn có
  của shell (`__API_BASE_URL__` dev → auth-svc :8090 trực tiếp). Demo chính tắc chạy
  compose :8080 (prod build, same-origin) — flow FE→gateway đã smoke thật bên dưới.
- NavBar thêm item "Bài thi" → `/exam/form-ielts-mock-001` (đề mock duy nhất được seed).
- Fe-shared (READ-LOCKED) chỉ import, không sửa; app/remotes/* không đụng.

## Smoke thật qua gateway :8080 (2026-10-30 ~16:3x, compose 16/16 đang chạy)

Login alice@demo.local → accessToken 272 chars, rồi:

1. `GET /api/exams/v1/forms/form-ielts-mock-001` (Bearer) → **200**: 5 câu, đủ 5 semantic,
   student view SẠCH (không rò `correctOptions`/`correctAnswers`/`correctBlankAnswers`).
2. `POST /api/exams/v1/attempts/:id/submit` (key mới, answers đủ 4 semantic) → **409
   CONFLICT** "attempt already closed with a different idempotency key" — attempt mock đã
   bị smoke của T3 (16:04:56Z) đóng; guard idempotency hoạt động đúng hợp đồng, và đây
   chính là nhánh 409 mà ExamPage xử lý (invalidate attempt → flip sang kết quả, test #4).
3. `GET /api/exams/v1/attempts/a0000000-0000-4000-8000-fec001000000` → **status "scored"**
   + `result{rawScore:1, maxScore:5, aiPending:false, perQuestion[5]{score,correct}}` —
   đúng shape ResultView tiêu thụ (UI vào thẳng kết quả khi load, test #6).

Lifecycle pending→partial→scored trên attempt tươi đã được evidence T3 chứng minh qua
cùng gateway (16:04:56→59Z); KHÔNG restart exams-svc trên stack chung để lấy attempt mới.
NB: attempt id thật là `…fec001000000`; fixture test dùng id riêng self-consistent — FE
đọc `mockAttemptId` từ response form nên không phụ thuộc giá trị.
