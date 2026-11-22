// ─────────────────────────────────────────────────────────────────────────────
// Barrel vertical TOEIC (HOI-7) — cùng pattern `./verticals/thpt`: vertical
// tự chứa model + UI runner; đăng ký ở barrel gốc src/index.ts (một dòng
// additive). Contract test: ./toeic.spec.tsx (7 parts · L100/R100 · Q101→R).
// ─────────────────────────────────────────────────────────────────────────────
export {
  TOEIC_PARTS,
  TOEIC_LISTENING_PARTS,
  TOEIC_READING_PARTS,
  TOEIC_TOTAL_QUESTIONS,
  partOfQuestion,
  questionRangeText,
  skillOfQuestion,
} from './parts-model';
export type { ToeicPartDef, ToeicPartId, ToeicSkill } from './parts-model';

export { ToeicPartGrid } from './ToeicPartGrid';
export type { ToeicPartGridProps } from './ToeicPartGrid';

export { ToeicVertical } from './ToeicVertical';
export type { ToeicVerticalProps } from './ToeicVertical';
