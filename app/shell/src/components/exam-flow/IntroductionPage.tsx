// IntroductionPage — màn INTRODUCTION (WEAVER port doltech IntroductionPage
// entrance-test): lời chào + grid info cards từng part (skill, số câu, số đoạn
// văn/bài nghe, thời lượng) + nút "Bắt đầu" căn phải.
// Data: PartSummary từ useExamFlow.buildPartSummaries (doltech đọc progress[]
// per skill; wakii group sections theo skill).
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { ReactNode } from 'react';
import {
  ActionButtonRow,
  ExamFlowStatePageLayout,
  FixedWidthContent,
  HorizontalInfo,
  InfoIcon,
  SKILL_COLOR,
  SkillIcon,
} from './ExamFlowLayout';
import type { PartSummary } from './useExamFlow';

export interface IntroductionPageProps {
  /** Tên bài test (doltech `program`) — render trong lời chào. */
  title: string;
  /** Tên học viên (doltech contact firstName/lastName). */
  userName?: string;
  parts: PartSummary[];
  onStart?: () => void;
}

/** Chuẩn bị items info theo skill — port renderContent CardIntroduction
 * (vocab/grammar fallback quiz 2 items nếu form dùng section thường). */
function partInfoItems(part: PartSummary): { icon: ReactNode; text: string }[] {
  const minutes = `${Math.ceil(part.durationSec / 60)} phút`;
  switch (part.skill) {
    case 'reading':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} câu hỏi` },
        { icon: <InfoIcon name="file" />, text: `${part.sectionCount} đoạn văn` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'listening':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} câu hỏi` },
        { icon: <InfoIcon name="file" />, text: `${part.sectionCount} bài nghe` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'writing':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} bài viết` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'speaking':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} bài nói` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    default:
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} câu hỏi` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
  }
}

/** Một card part — port CardIntroduction: border gray20 radius 12, padding
 * 16px 20px, title-block icon + "{order}. {name}" semi-bold/16-24. */
function CardIntroduction({ part, order }: { part: PartSummary; order: number }) {
  return (
    <div
      style={{
        border: `1px solid ${colorsV2.gray20}`,
        borderRadius: 12,
        padding: '16px 20px',
      }}
    >
      <div style={{ display: 'grid', gap: 20, gridAutoRows: 'max-content' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'max-content minmax(0, 1fr)',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span style={{ lineHeight: 0, color: SKILL_COLOR[part.skill] }}>
            <SkillIcon skill={part.skill} size={20} />
          </span>
          <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 600, color: colorsV2.black100 }}>
            {order + 1}. {part.name}
          </span>
        </div>
        <HorizontalInfo items={partInfoItems(part)} />
      </div>
    </div>
  );
}

export function IntroductionPage({ title, userName, parts, onStart }: IntroductionPageProps) {
  const onlyOneSkill = parts.length === 1;
  return (
    <ExamFlowStatePageLayout>
      <FixedWidthContent width={800}>
        <div style={{ position: 'relative', paddingBottom: 40 }}>
          <p
            style={{
              margin: '20px 0 48px',
              fontSize: 24,
              lineHeight: '32px',
              fontWeight: 600,
              color: colorsV2.black100,
            }}
          >
            👋 Chào mừng {userName ?? 'bạn'} <br /> đến bài kiểm tra {title} của Wakii English !!!
          </p>
          <p style={{ margin: '0 0 20px', fontSize: 20, lineHeight: '28px', fontWeight: 600, color: colorsV2.black100 }}>
            {onlyOneSkill
              ? 'Trong bài test này, bạn sẽ làm'
              : 'Trong bài test này, bạn sẽ lần lượt làm các phần sau'}
          </p>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: onlyOneSkill ? 'minmax(0, 1fr)' : 'repeat(2, 1fr)',
              alignItems: 'start',
              gap: 16,
            }}
          >
            {parts.map((part, idx) => (
              <CardIntroduction part={part} order={idx} key={`${part.skill}-${idx}`} />
            ))}
          </div>
          <ActionButtonRow label="Bắt đầu" onClick={() => onStart?.()} />
        </div>
      </FixedWidthContent>
    </ExamFlowStatePageLayout>
  );
}
