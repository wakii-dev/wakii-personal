// DRAG_IN_GAP_FILL(_V2) — variant S5 (text-blank, blanks định vị) 1:1 doltech
// libs/modules/src/lib/student-do-test-questions/TestQuestionV2/
// DragInGapFillAnswerV2.tsx + libs/ui QuestionWithSpotsV2/DragInGapFillV2.tsx:
// ảnh (radius 8) với marker số tròn 24px nền blue100 chữ trắng (DragOutSpot
// `.order` — KHÁC diagram-label nền đen) + block "ANSWERS" (label uppercase
// medium 14/20 + mỗi blank 1 hàng QuestionV2 số + Blank input underline —
// TYPED, không phải kéo). Layout: grid gap 32, ≥1024 `max-content minmax(0,1fr)`
// gap 24 (ảnh trái, answers phải). Value: TextBlankValue theo blankId (doltech
// store userAnswers: string[] — typed, vì vậy render dưới S5 chứ không S7).
import { useMediaQuery } from '@wakii/ui-kit';
import { colorsV2 } from '../../../dol-theme';

import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { MOBILE_QUERY } from './QuestionRenderer';
import { QuestionCard, QuestionNo, ensureStyles } from './shared';
import { asSlateNodes, renderEditorValue } from './slate-view';
import { BlankInput } from './TextBlank';

export function DragInGapFill({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as TextBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const positioned = q.blanks.filter((b) => typeof b.x === 'number' && typeof b.y === 'number');
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as TextBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.userAnswer]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));

  function emit(blankId: string, userAnswer: string) {
    const next = new Map(byBlank);
    next.set(blankId, userAnswer);
    onChange(
      q.blanks
        .filter((b) => next.has(b.id))
        .map((b) => ({ blankId: b.id, userAnswer: next.get(b.id) ?? '' })),
    );
  }

  const imageNode = asSlateNodes(q.editorValue).find((n) => n.type === 'image');
  const imageSrc = typeof imageNode?.src === 'string' ? imageNode.src : undefined;
  // blank không định vị (không có x/y) → render inline trong phần text còn lại
  const renderInlineBlank = ({ blankId }: { blankId: string }) => {
    const blank = q.blanks.find((b) => b.id === blankId);
    if (blank && typeof blank.x === 'number' && typeof blank.y === 'number') return null;
    return (
      <BlankInput
        no={noOf.get(blankId)}
        value={byBlank.get(blankId) ?? ''}
        disabled={disabled}
        onChange={(text) => emit(blankId, text)}
      />
    );
  };
  const inlineBody = renderEditorValue(
    asSlateNodes(q.editorValue).filter((n) => n.type !== 'image'),
    renderInlineBlank,
  );

  return (
    <QuestionCard mobile={mobile} pad={false} testId="drag-in-gap-fill-card">
      <div
        className="dol-question drag-in-gap-fill"
        style={{
          display: 'grid',
          gap: mobile ? 32 : 24,
          gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'max-content minmax(0, 1fr)',
          padding: mobile ? '16px 12px' : '20px 16px',
          alignItems: 'start',
        }}
      >
        {/* Image + markers — DragInGapFillV2 Image: radius 8, SpotItemWithBorder */}
        <div style={{ position: 'relative', alignSelf: mobile ? undefined : 'center', margin: '0 auto', width: 'fit-content' }}>
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={typeof imageNode?.alt === 'string' ? imageNode.alt : 'Question'}
              style={{ maxWidth: '100%', borderRadius: 8, display: 'block' }}
            />
          ) : (
            <div
              style={{
                width: 320,
                height: 160,
                borderRadius: 8,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colorsV2.neutral20,
                background: colorsV2.neutral10,
              }}
            />
          )}
          {positioned.map((blank) => (
            <span
              key={blank.id}
              className="spot-item"
              aria-label={`Vị trí ${blank.no}`}
              style={{
                position: 'absolute',
                left: `${blank.x}%`,
                top: `${blank.y}%`,
                transform: 'translate(-50%, -50%)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 24,
                minWidth: 24,
                height: 24,
                borderRadius: '50%',
                background: colorsV2.blue100,
                color: colorsV2.white100,
                fontSize: 12,
                fontWeight: 600,
                lineHeight: 1,
                zIndex: 1,
              }}
            >
              {blank.no}
            </span>
          ))}
        </div>
        {/* answerContent — AnswerContentWrapper: label "Answers" + list */}
        <div style={{ display: 'grid', gap: 12, height: 'fit-content' }}>
          <span
            style={{
              ...{ fontSize: 14, lineHeight: '20px', fontWeight: 500 },
              textTransform: 'uppercase',
              color: colorsV2.neutralPrimary,
            }}
          >
            Answers
          </span>
          <div style={{ display: 'grid', gap: 16 }}>
            {[...q.blanks]
              .sort((a, b) => a.no - b.no)
              .map((blank) => (
                <div key={blank.id} style={{ display: 'flex', alignItems: 'center', gap: 16, width: 'fit-content' }}>
                  <QuestionNo no={blank.no} />
                  <BlankInput
                    no={blank.no}
                    value={byBlank.get(blank.id) ?? ''}
                    disabled={disabled}
                    showNo={false}
                    onChange={(text) => emit(blank.id, text)}
                  />
                </div>
              ))}
          </div>
          {inlineBody}
        </div>
      </div>
    </QuestionCard>
  );
}
