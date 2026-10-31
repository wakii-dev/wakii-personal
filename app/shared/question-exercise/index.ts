// @wakii/question-exercise — barrel (HOI-9 batch 1).
// Consumed qua source như fe-shared (export map "@wakii/fe-shared/
// question-exercise" → app/shared/question-exercise/index.ts).
//
// Engine context (spec doltech do-exercise): flow page
// LOADING → INTRODUCTION → {QUESTION | BREAK | TEXT}* → CONCLUSION,
// MAX_REDO_ATTEMPT = 2 — constants trong src/types.ts; host pages là việc
// của app, module này cung cấp 12 question renderer + registry (batch 1).
//
// Lưu ý: barrel chính kéo cả renderers (React) — đây là module interactive;
// import barrel = tự đăng ký 12 renderer (idempotent). Fixtures để nội bộ
// cho spec/parity (không thuộc public surface — giống question/).
export * from './src/types';
export * from './src/registry';
export { ExerciseRenderer } from './src/ExerciseRenderer';
export { registerAllExerciseRenderers } from './src/renderers/registerAll';
