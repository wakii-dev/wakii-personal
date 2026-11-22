// CriteriaComments — port doltech SectionCorrectionAndSuggestion +
// SectionBodyContentCorrection: Tabs từng tiêu chí `({name}) {label}`; nội dung
// mỗi tab gồm alert giải thích ý nghĩa tiêu chí (copy doltech WritingTask2UserResultPage)
// + title + comment của AI. Speaking: copy generic (doltech speaking result không
// có tab comments — deviation có chủ đích, giữ visual language chung).
import { useState } from 'react';
import { Alert, Tabs } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { AiMockTestSkill } from '../../do-test/model';
import type { MarkedCriteriaComment } from '../marked-result';

const css = `
.wkq-amt-correction {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  border-radius: 12px;
  padding: 16px 20px;
}
.wkq-amt-correction__title {
  margin: 0 0 8px;
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-correction__body {
  margin: 12px 0 0;
  font-size: 16px;
  line-height: 24px;
  white-space: pre-line;
  color: ${colorsV2.neutral180};
}
`;

/** Copy giải thích tiêu chí — mirror WritingTask2UserResultPage (đúng nguyên văn). */
const WRITING_CRITERIA_COPY: Record<string, { alertInfo: string; title: string }> = {
  TA: {
    alertInfo:
      'Xem xét nội dung trong bài viết của bạn so với đề bài. Và đưa ra gợi ý để giúp bạn cải thiện việc trả lời câu hỏi và bài viết sát với đề hơn. Nếu trái với những gì dạy trên lớp thì bỏ qua !!!',
    title: 'Nhận xét nội dung bài làm của bạn so với đề bài',
  },
  CC: {
    alertInfo:
      'Đánh giá mức độ mạch lạc và cách triển khai ý tưởng của bạn. Và gợi ý về cách cải thiện tiêu chí này trong bài viết, để có thể giúp bạn trình bày nội dung một cách rõ ràng và dễ hiểu. Nếu trái với những gì dạy trên lớp thì bỏ qua !!!',
    title: 'Một vài ý của bạn chưa mạch lạc và được liên kết tốt',
  },
  LR: {
    alertInfo:
      'Đánh giá khả năng sử dụng từ vựng phù hợp và đa dạng của bạn. Và đề xuất từ thay thế tốt hơn và gợi ý mở rộng vốn từ vựng. Nếu trái với những gì dạy trên lớp thì bỏ qua !!!',
    title: 'Các lỗi chính tả của bạn',
  },
  GRA: {
    alertInfo:
      'Giúp bạn cải thiện khả năng sử dụng ngữ pháp, nhận diện và chỉ ra các lỗi ngữ pháp và đề xuất cách sửa lỗi. Gợi ý cho bạn cách sử dụng ngữ pháp chính xác và đa dạng hơn. Nếu trái với những gì dạy trên lớp thì bỏ qua !!!',
    title: 'Các lỗi ngữ pháp của bạn',
  },
};

interface CriteriaCommentsProps {
  comments: MarkedCriteriaComment[];
  skill: AiMockTestSkill;
}

export function CriteriaComments({ comments, skill }: CriteriaCommentsProps) {
  const [activeKey, setActiveKey] = useState<string | undefined>(comments[0]?.name);
  if (!comments.length) return null;
  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-correction" aria-label="Nhận xét theo tiêu chí">
        {/* Tabs ui-kit hoàn toàn controlled (click chỉ gọi onChange) — phải giữ activeKey. */}
        <Tabs
          activeKey={activeKey}
          onChange={setActiveKey}
          items={comments.map((c) => {
            const copy = skill === 'writing' ? WRITING_CRITERIA_COPY[c.name] : undefined;
            return {
              key: c.name,
              label: `(${c.name}) ${c.label}`,
              children: (
                <div>
                  <Alert
                    type="info"
                    variant="outlined"
                    message={copy?.alertInfo ?? `Nhận xét của AI cho tiêu chí ${c.label}.`}
                  />
                  <p className="wkq-amt-correction__title">
                    {copy?.title ?? `Nhận xét tiêu chí ${c.label}`}
                  </p>
                  <div className="wkq-amt-correction__body">{c.comment}</div>
                </div>
              ),
            };
          })}
        />
      </section>
    </>
  );
}
