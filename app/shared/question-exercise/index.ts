// @wakii/question-exercise — barrel (HOI-9 batch 1 + batch 2 audio-family +
// batch 3 dictation-MC/listening/matching/note-completion + batch 4 completion
// family/predicting/simplify/vocab + engine DoExercise).
// Consumed qua source như fe-shared (export map "@wakii/fe-shared/
// question-exercise" → app/shared/question-exercise/index.ts).
//
// Engine context (spec doltech do-exercise): flow page
// LOADING → INTRODUCTION → {QUESTION | BREAK | TEXT}* → CONCLUSION,
// MAX_REDO_ATTEMPT = 2 — constants + flow types trong src/types.ts; engine
// src/engine/DoExercise.tsx (máy trạng thái + pages Introduction/Break/Text/
// Conclusion port 1:1 layout doltech). Module cung cấp 55 question renderer +
// registry (batch 1: 12 interactive; batch 2: 12 audio-family; batch 3: 12
// dictation-MC/listening/matching/note-completion; batch 4: 19 types cuối).
//
// Lưu ý: barrel chính kéo cả renderers (React) — đây là module interactive;
// import barrel = tự đăng ký 55 renderer (idempotent). Fixtures để nội bộ
// cho spec/parity (không thuộc public surface — giống question/).
export * from './src/types';
export * from './src/registry';
export { ExerciseRenderer } from './src/ExerciseRenderer';
export { DoExercise, canAutoCheck, checkExerciseAnswer, ExercisePrimaryButton } from './src/engine/DoExercise';
export type { DoExerciseProps } from './src/engine/DoExercise';
export { registerAllExerciseRenderers } from './src/renderers/registerAll';
