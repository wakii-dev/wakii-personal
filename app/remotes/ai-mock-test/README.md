# Remote `ai-mock-test` (@wakii/remote-ai-mock-test)

MF remote exposing `./AiMockTestPage` (the app/remotes/tasks pattern) — luồng AI mock test
speaking S1: chọn đề → ghi âm → nộp → xem kết quả chấm tự động.

| Item | Value |
|---|---|
| Dev | `pnpm --filter @wakii/remote-ai-mock-test dev` → http://localhost:4003 (standalone debug) |
| Prod | gateway `/remotes/ai-mock-test/` — remoteEntry.js for the shell |
| API | `/api/ai-grading-svc/*` qua gateway :8080 (dev proxy → ai-grading-svc :3002, `AI_GRADING_SVC_PORT` để đổi) |
| Pins | react/rspack/mf-enhanced per mfToolkit — upgrades require a re-spike (READ-LOCKED rules) |

## Luồng UI (S1)

1. **Start** — chọn đề từ catalog FE-side (`src/exams.ts`; exams-svc chỉ có ở S3a nên
   chưa có endpoint list đề). Steps: Chọn đề → Làm bài → Xem kết quả.
2. **Làm bài** — lấy speech-token (`POST /ai/v1/speech-token`, fake mode dev) → gate bật
   nút ghi; ghi âm qua `MediaRecorder` + `getUserMedia` (`src/useSpeechRecorder.ts`,
   auto-stop đủ `durationSec`, nghe lại bằng `<audio>`).
3. **Nộp bài** — `POST /ai/v1/grading/jobs` `{ attemptId, kind: 'speaking', prompt,
   audioRef }` → 202 + jobId (§3.5 — score KHÔNG bao giờ có trong response nộp). S1 chưa
   có media-svc upload nên `audioRef` là key quy ước `attempt/<id>/answer.webm`, blob
   không rời máy.
4. **Kết quả** — poll `GET /ai/v1/grading/jobs/:id` (react-query `refetchInterval`,
   dừng khi rời `queued`) → done: `Result` + `Statistic` score/subscores (accuracy ·
   fluency · coherence); failed: `Result` error + "Thử chấm lại" (enqueue job mới cùng
   attempt).

## Test

`pnpm --filter @wakii/remote-ai-mock-test test` — api shape tests + luồng component
(mock api module + FakeMediaRecorder; case jsdom thiếu media APIs → nút ghi bị khoá).
