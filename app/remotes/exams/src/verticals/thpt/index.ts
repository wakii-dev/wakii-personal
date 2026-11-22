// ─────────────────────────────────────────────────────────────────────────────
// Barrel vertical THPT — đăng ký 4 grade definitions rồi mới export.
// Import side-effect nên chạy TRƯỚC getGradeDefinition (đăng ký lúc boot,
// giống renderer registry của @wakii/question).
// ─────────────────────────────────────────────────────────────────────────────
import { registerGradeDefinition } from './definition';
import { g12Definition } from './grades/g12';
import { hsaDefinition } from './grades/hsa';
import { k10Definition } from './grades/k10';
import { k12Definition } from './grades/k12';

for (const def of [k10Definition, k12Definition, g12Definition, hsaDefinition]) {
  registerGradeDefinition(def);
}

export * from './definition';
export * from './pipeline';
export * from './fixtures';
