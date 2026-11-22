// QuestionResultList — render từng câu trong màn kết quả: REUSE renderer
// @wakii/fe-shared/question (read-only: disabled, không value — attempt payload
// không trả answers người dùng) + overlay marking state (lớp MỚI của result).
//
// Spec doltech: mỗi câu là card (QuestionCard renderers đã port); marking =
// trạng thái Đúng/Sai/Chờ AI + điểm; id `question-result-{no}` là target scroll
// của palette (scrollAction footer/practice).
import { Badge, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { QuestionRenderer } from '@wakii/fe-shared/question/renderers';
import type { ExamQuestion, QuestionResult } from '../../exam-api';
import { toRenderedQuestion } from './model';
import { ExplanationCard } from './ExplanationCard';

const SEMANTIC_LABEL: Record<string, string> = {
  'single-choice': 'Chọn một đáp án',
  'multi-choice': 'Chọn nhiều đáp án',
  'three-way': 'Đúng / Sai / Không đề cập',
  'select-per-statement': 'Chọn theo phát biểu',
  'text-blank': 'Điền vào chỗ trống',
  'select-into-blank': 'Chọn vào chỗ trống',
  'drag-pair': 'Ghép cặp',
  'ordered-list': 'Sắp xếp thứ tự',
  'record-audio': 'Ghi âm',
  categorize: 'Phân loại',
};

/** Marking overlay — Đúng (green100) / Sai (red100) / Chờ AI (neutral). */
function StatusMarking({ result }: { result: QuestionResult | undefined }) {
  if (!result || result.correct === null || result.score === null) {
    return <Badge status="processing" text="Chờ AI" />;
  }
  return result.correct ? <Badge status="success" text="Đúng" /> : <Badge status="error" text="Sai" />;
}

export interface QuestionResultEntry {
  /** Số câu hiển thị (đánh số liên tục — palette dùng cùng số). */
  no: number;
  question: ExamQuestion;
  result?: QuestionResult;
  /** Đáp án đúng + giải thích (nếu payload có — exams.yaml hiện chưa trả). */
  correctAnswer?: string;
  explanation?: string;
}

export function QuestionResultItem({ entry }: { entry: QuestionResultEntry }) {
  const { no, question, result } = entry;
  const rendered = toRenderedQuestion(question);
  return (
    <article
      id={`question-result-${no}`}
      className="section-result-item"
      style={{ display: 'flex', flexDirection: 'column', gap: 8, scrollMarginTop: 16 }}
      aria-label={`Kết quả câu ${no}`}
    >
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 16, lineHeight: '24px', color: colorsV2.neutralPrimary }}>
          Câu {no}
        </span>
        <Tag>{SEMANTIC_LABEL[question.semantic] ?? question.semantic}</Tag>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <StatusMarking result={result} />
          <span
            style={{
              fontSize: 12,
              lineHeight: '16px',
              color: colorsV2.neutralSecondary,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {result?.score ?? 0}/{result?.maxScore ?? 1}
          </span>
        </span>
      </header>

      {rendered ? (
        <QuestionRenderer question={rendered} value={undefined} onChange={() => {}} disabled />
      ) : (
        // Semantic lạ/không render được — fallback text thay vì crash trang.
        <div
          style={{
            padding: 16,
            borderRadius: 16,
            border: `1px solid ${colorsV2.neutral20}`,
            background: colorsV2.white100,
            fontSize: 14,
            color: colorsV2.neutralSecondary,
          }}
        >
          Câu hỏi loại “{question.semantic}” chưa có renderer kết quả.
        </div>
      )}

      <ExplanationCard no={no} correctAnswer={entry.correctAnswer} explanation={entry.explanation} />
    </article>
  );
}

export function QuestionResultList({ entries }: { entries: QuestionResultEntry[] }) {
  return (
    <div id="question-result-list" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {entries.map((entry) => (
        <QuestionResultItem key={entry.question.uuid} entry={entry} />
      ))}
    </div>
  );
}
