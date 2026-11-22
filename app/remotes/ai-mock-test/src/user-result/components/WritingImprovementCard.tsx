// WritingImprovementCard — port doltech
// libs/ui/.../student-view/components/WritingImprovementCard: card viền
// borderColorNeutralPrimary radius 20; header title semi-bold 16/24 + description
// 14/20 + tag "STEP n" uppercase; body pre-line 16/24. Icon: ui-kit 'pencil'.
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { ImprovementStepInput } from '../../api';

const css = `
.wkq-amt-improvement {
  border-radius: 20px;
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  background-color: ${colorsV2.white100};
}
.wkq-amt-improvement__header {
  padding: 16px 24px;
  border-bottom: 1px solid ${colorsV2.borderColorNeutralPrimary};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.wkq-amt-improvement__title {
  display: grid;
  grid-template-columns: 20px 1fr;
  gap: 8px;
  align-items: center;
}
.wkq-amt-improvement__title p {
  margin: 0;
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-improvement__desc {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.neutralAlpha70};
}
.wkq-amt-improvement__step {
  font-weight: 600;
  font-size: 12px;
  line-height: 16px;
  color: ${colorsV2.neutralAlpha60};
  text-transform: uppercase;
}
.wkq-amt-improvement__body {
  padding: 16px 24px;
  font-size: 16px;
  line-height: 24px;
  white-space: pre-line;
  color: ${colorsV2.neutral180};
}
`;

export function WritingImprovementCard({ step, index }: { step: ImprovementStepInput; index: number }) {
  return (
    <>
      <style>{css}</style>
      <article className="wkq-amt-improvement" aria-label={`Gợi ý cải thiện ${step.title}`}>
        <header className="wkq-amt-improvement__header">
          <div className="wkq-amt-improvement__title">
            <Icon name="pencil" aria-hidden={true} />
            <p>{step.title}</p>
          </div>
          <p className="wkq-amt-improvement__desc">{step.description}</p>
          <span className="wkq-amt-improvement__step">Step {index + 1}</span>
        </header>
        <div className="wkq-amt-improvement__body">{step.content}</div>
      </article>
    </>
  );
}
