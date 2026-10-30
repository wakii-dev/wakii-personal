// Diagram label completion — VARIANT S5 + toạ độ (§21.2: S5+Spots, positioned
// blanks on image; DIAGRAM_LABEL_COMPLETION / FLOW_CHART_COMPLEX alias).
// Blank có x/y (PHẦN TRĂM 0–100 so với khung ảnh — schema BlankSchema x,y)
// → input định vị tuyệt đối trên ảnh; ảnh lấy từ node `image` trong editorValue
// (legacy gắn media vào AST, không phải field schema riêng).
// Không có x/y đủ cặp → rơi về TextBlank (layout-equivalent fallback).
import { useState } from 'react';

import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { asSlateNodes, renderEditorValue } from './slate-view';
import { BlankInput, TextBlank } from './TextBlank';
import { stackStyle } from './shared';

export function DiagramLabel({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as TextBlankQuestion;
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
    <div style={stackStyle}>
      <div style={{ position: 'relative', minHeight: frameReady ? undefined : 240 }}>
        {imageSrc && (
          <img
            src={imageSrc}
            alt={typeof imageNode?.alt === 'string' ? imageNode.alt : 'Diagram'}
            onLoad={() => setFrameReady(true)}
            style={{ width: '100%', maxWidth: 640, borderRadius: 8, display: 'block' }}
          />
        )}
        {!imageSrc && (
          <div
            style={{
              width: '100%',
              maxWidth: 640,
              height: 240,
              borderRadius: 8,
              border: '1px dashed var(--wk-color-line, #d4d4d8)',
              background: 'var(--wk-color-s2, #f4f4f5)',
            }}
          />
        )}
        {positioned.map((blank) => (
          <div
            key={blank.id}
            style={{
              position: 'absolute',
              left: `${blank.x}%`,
              top: `${blank.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <BlankInput
              no={blank.no}
              width={96}
              value={byBlank.get(blank.id) ?? ''}
              disabled={disabled}
              onChange={(text) => emit(blank.id, text)}
            />
          </div>
        ))}
      </div>
      {inlineBody}
    </div>
  );
}
