// S4 select-per-statement — matching family (§21.2): MATCHING_HEADING /
// _PARAGRAPH / _ENDING / _FEATURE_NAME là 4 near-dupe legacy (§21.4 #4, code
// có TODO "merge with matching ending") → MERGE THÀNH 1 renderer tham số hoá
// theo `type` legacy còn lưu trên question: khác nhau thật chỉ ở nhãn danh mục
// + kiểu đánh số option (roman vs abc) — interaction (chọn option cho từng
// statement) là MỘT.
//
// Responsive-first: desktop = bảng statement × Select; hẹp = stacked cùng
// interaction (legacy mobile questionMobileV2 là select row Y HỆT — khác chỉ
// layout → theo policy Step 3 KHÔNG đăng ký mobileVariant).
import { Select } from '@wakii/ui-kit';

import type { SelectPerStatementQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { KeyBadge, numberToABC, numberToRoman, stackStyle, OptionContent } from './shared';

export type MatchingVariant = 'heading' | 'paragraph' | 'ending' | 'feature-name';

interface MatchingVariantConfig {
  /** Tên danh mục option (cột phải legacy: "Headings", "Paragraphs"…). */
  title: string;
  /** Prefix gắn trước số option khi hiển thị ("Paragraph A", "Heading I"…). */
  prefix: string;
  numbering: 'abc' | 'roman';
}

const MATCHING_VARIANTS: Record<MatchingVariant, MatchingVariantConfig> = {
  heading: { title: 'Headings', prefix: 'Heading', numbering: 'roman' },
  paragraph: { title: 'Paragraphs', prefix: 'Paragraph', numbering: 'abc' },
  ending: { title: 'Sentence Endings', prefix: 'Ending', numbering: 'roman' },
  'feature-name': { title: 'Features', prefix: 'Feature', numbering: 'abc' },
};

/** Đoán variant từ legacy `type` (giữ trên QuestionBase để trace legacy-map). */
export function matchingVariantOf(type: string): MatchingVariant {
  const t = type.toUpperCase();
  if (t.includes('PARAGRAPH')) return 'paragraph';
  if (t.includes('ENDING')) return 'ending';
  if (t.includes('FEATURE')) return 'feature-name';
  return 'heading';
}

export function optionBadgeLabel(index: number, numbering: 'abc' | 'roman'): string {
  return numbering === 'roman' ? numberToRoman(index + 1) : numberToABC(index + 1);
}

export function Matching({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as SelectPerStatementQuestion;
  const variant = MATCHING_VARIANTS[matchingVariantOf(q.type)];
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectPerStatementQuestion['userAnswers'];
  const byStatement = new Map(answers.map((a) => [a.statementId, a.optionKey]));
  const usedKeys = new Set(answers.map((a) => a.optionKey));

  function emit(statementId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.statementId !== statementId);
    onChange(optionKey ? [...rest, { statementId, optionKey }] : rest);
  }

  return (
    <div style={{ ...stackStyle, gap: 12 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--wk-color-ink, #18181b)' }}>
        {variant.title}
      </span>
      {q.statements.map((st, i) => {
        const current = byStatement.get(st.id);
        return (
          <div
            key={st.id}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(220px, 1fr) minmax(200px, 260px)',
              gap: '8px 12px',
              alignItems: 'center',
            }}
          >
            <span style={{ color: 'var(--wk-color-ink2, #3f3f46)' }}>
              {i + 1}. {st.text}
            </span>
            <Select
              ariaLabel={`Chọn ${variant.prefix.toLowerCase()} cho phát biểu ${i + 1}`}
              value={current}
              disabled={disabled}
              placeholder="— chọn —"
              onChange={(next) => emit(st.id, Array.isArray(next) ? undefined : next)}
              options={q.options.map((opt, oi) => {
                // allowReuse=false: option đã dùng ở statement khác → khoá dropdown
                const takenElsewhere = !q.allowReuse && usedKeys.has(opt.key) && current !== opt.key;
                return {
                  value: opt.key,
                  label: `${variant.prefix} ${optionBadgeLabel(oi, variant.numbering)}`,
                  disabled: takenElsewhere,
                };
              })}
            />
          </div>
        );
      })}
      {/* Hộp danh mục option — legacy luôn hiển thị list option bên cạnh */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: '10px 12px',
          border: '1px solid var(--wk-color-line, #e4e4e7)',
          borderRadius: 10,
          maxWidth: 420,
        }}
      >
        {q.options.map((opt, oi) => (
          <span key={opt.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <KeyBadge label={optionBadgeLabel(oi, variant.numbering)} />
            <OptionContent content={opt.content} />
          </span>
        ))}
      </div>
    </div>
  );
}
