// Diagram label completion — VARIANT S5 + toạ độ (§21.2: S5+Spots,
// DIAGRAM_LABEL_COMPLETION). doltech DiagramLabelCompletionAnswerV2 (libs/
// modules/src/lib/student-do-test-questions/TestQuestionV2/): ẢNH CHỈ CÓ MARKER
// SỐ (SpotItem/SpotOrder — tròn 24px nền đen chữ trắng), inputs nằm TRONG
// phần text bên cạnh/dưới ảnh ("input-blank" — Blank underline + QuestionV2 số),
// KHÔNG phải input đặt trên ảnh. Blank có x/y → marker số trên ảnh + 1 hàng
// input trong cột đáp án; blank không toạ độ → inline trong AST text.
import { useState } from 'react';
import { useMediaQuery } from '@wakii/ui-kit';

import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { MOBILE_QUERY } from './QuestionRenderer';
import { Q, QuestionCard, ensureStyles, stackStyle } from './shared';
import { asSlateNodes, renderEditorValue } from './slate-view';
import { BlankInput, TextBlank } from './TextBlank';

export function DiagramLabel({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as TextBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const positioned = q.blanks.filter((b) => typeof b.x === 'number' && typeof b.y === 'number');
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as TextBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.userAnswer]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));
  // % size ảnh dùng làm min-height khung khi ảnh chưa load (screenshot ổn định)
  const [frameReady, setFrameReady] = useState(false);

  function emit(blankId: string, userAnswer: string) {
    const next = new Map(byBlank);
    next.set(blankId, userAnswer);
    onChange(
      q.blanks
        .filter((b) => next.has(b.id))
        .map((b) => ({ blankId: b.id, userAnswer: next.get(b.id) ?? '' })),
    );
  }

  if (positioned.length === 0) {
    // Không có toạ độ — cùng contract TextBlank (variant chỉ khác layout khi có toạ độ)
    return <TextBlank question={q} value={value} onChange={onChange} disabled={disabled} />;
  }

  const imageNode = asSlateNodes(q.editorValue).find((n) => n.type === 'image');
  const imageSrc = typeof imageNode?.src === 'string' ? imageNode.src : undefined;
  const inlineBody = renderEditorValue(
    asSlateNodes(q.editorValue).filter((n) => n.type !== 'image'),
    ({ blankId }) => {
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
    },
  );

  return (
    <QuestionCard mobile={mobile} testId="diagram-label-card">
      <div className="wrapper-blank-editor" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative', minHeight: frameReady ? undefined : 240 }}>
          {imageSrc && (
            <img
              src={imageSrc}
              alt={typeof imageNode?.alt === 'string' ? imageNode.alt : 'Diagram'}
              onLoad={() => setFrameReady(true)}
              style={{ width: '100%', maxWidth: 640, borderRadius: Q.r2, display: 'block' }}
            />
          )}
          {!imageSrc && (
            <div
              style={{
                width: '100%',
                maxWidth: 640,
                height: 240,
                borderRadius: Q.r2,
                borderWidth: 1, borderStyle: 'dashed', borderColor: Q.line,
                background: Q.surfaceAlt,
              }}
            />
          )}
          {/* Marker số — doltech SpotOrder: tròn 24px nền đen chữ trắng bold 12 */}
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
                minWidth: 24,
                height: 24,
                padding: '0 6px',
                borderRadius: Q.rPill,
                background: 'rgba(0, 0, 0, 0.8)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {blank.no}
            </span>
          ))}
        </div>
        {/* Cột input — doltech .input-blank: Blank underline + QuestionV2 số */}
        <div className="input-blank" style={{ ...stackStyle, gap: 8 }}>
          {[...positioned].sort((a, b) => a.no - b.no).map((blank) => (
            <div key={blank.id} style={{ display: 'flex', alignItems: 'center' }}>
              <BlankInput
                no={blank.no}
                value={byBlank.get(blank.id) ?? ''}
                disabled={disabled}
                onChange={(text) => emit(blank.id, text)}
              />
            </div>
          ))}
        </div>
        {inlineBody}
      </div>
    </QuestionCard>
  );
}
