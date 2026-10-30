// ─────────────────────────────────────────────────────────────────────────────
// Slice 3b T1 — runGradePipeline: MỘT pipeline cho cả 4 grade THPT.
//
// Đó là cái "ONE shape" của §17: wizard + transform lấy TỪ definition
// (config-driven), còn câu hỏi parse + resolve renderer qua canonical
// semantics của @wakii/question (cùng code path cho mọi grade). Khác biệt
// grade = KHÁC BIỆT definition, KHÔNG khác biệt code — golden test
// (definition.spec §17 Step 4) neo bất biến này: gắn fixture của grade này
// vào definition grade kia (cùng hệ môn) → kết quả per-question phải identical.
// ─────────────────────────────────────────────────────────────────────────────
import { getSemantic, parseQuestion } from '@wakii/fe-shared/question';

import type { ContentEditor, ThptGradeId, ThptPurpose, ThptTransformId } from './definition';
import { getGradeDefinition } from './definition';

export interface GradeQuestionRef {
  uuid: string;
  /** Legacy enum key đầy đủ (vd `K10QuestionTypeEnum.PRONUNCIATION`) — trace ngược legacy-map. */
  type: string;
  semantic: string;
  /** rendererId từ SEMANTICS — input cho renderer registry (T2), không dispatch UI tại đây. */
  rendererId: string;
  scorerKind: string;
}

export interface GradePipelineResult {
  grade: ThptGradeId;
  purposes: ThptPurpose[];
  contentEditor: ContentEditor;
  transformId: ThptTransformId;
  /** Rules cho THE ONE scorer (exams-svc) — hiện `{}` cho tới khi port golden-master. */
  transformRules: unknown;
  questions: GradeQuestionRef[];
}

/**
 * Chạy fixture câu hỏi qua shared core của grade. Ném loud nếu definition
 * chưa đăng ký hoặc câu hỏi không parse được qua canonical semantics.
 */
export function runGradePipeline(
  grade: ThptGradeId,
  questions: readonly unknown[],
): GradePipelineResult {
  const def = getGradeDefinition(grade);
  return {
    grade,
    purposes: [...def.purposes],
    contentEditor: def.wizard.contentEditor,
    transformId: def.scoring.transform,
    transformRules: def.scoring.rules,
    questions: questions.map((raw) => {
      const q = parseQuestion(raw);
      const semantic = getSemantic(q.semantic);
      return {
        uuid: q.uuid,
        type: q.type,
        semantic: q.semantic,
        rendererId: semantic.rendererId,
        scorerKind: semantic.scorerKind,
      };
    }),
  };
}
