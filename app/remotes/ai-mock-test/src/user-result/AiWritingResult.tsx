// AiWritingResult — port doltech WritingTask2UserResultPage (user-result/
// ai-writing-test-user-result) theo visual language StudentVirtualExamMarkedSingleMode:
// header đề + loại; title "Kết quả làm bài của bạn"; AlertAiTestResult copy nguyên văn
// (closable); đề bài; bài làm + bài tham khảo (answerSuggestion); ScoreOverview
// (overall band + per-criteria TA/CC/LR/GRA hover breakdown + BandBadge);
// improvement cards; vocab cards; tabs nhận xét theo tiêu chí.
import { useState } from 'react';
import { Alert, Button, Flex, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { AI_MOCK_TEST_TYPE_NAME, wordCount, type FullRunnerWritingExam } from '../do-test/model';
import type { MarkedResult } from './marked-result';
import { CriteriaComments } from './components/CriteriaComments';
import { ScoreOverview } from './components/ScoreOverview';
import { VocabWordCard } from './components/VocabWordCard';
import { WritingImprovementCard } from './components/WritingImprovementCard';

const css = `
.wkq-amt-result {
  display: grid;
  gap: 16px;
  max-width: 760px;
  margin: 0 auto;
}
.wkq-amt-result__header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.wkq-amt-result__header h2 {
  margin: 0;
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-result__page-title {
  margin: 0;
  font-weight: 700;
  font-size: 24px;
  line-height: 32px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-result__section {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  border-radius: 12px;
  padding: 16px 20px;
  display: grid;
  gap: 8px;
}
.wkq-amt-result__section-title {
  margin: 0;
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-result__section-body {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  white-space: pre-line;
  color: ${colorsV2.neutral180};
}
.wkq-amt-result__word-count {
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
.wkq-amt-result__vocab-list {
  display: grid;
  gap: 8px;
}
`;

const AI_ALERT_TEXT =
  'Bài chấm này chỉ để bạn tự đánh giá và cải thiện kỹ năng tiếng Anh của mình, nên có thể có chút chênh lệch (0.5 - 1.0 điểm) so với thực tế. Nếu những gì bạn học trong lớp khác với kết quả bài test, hãy tập trung vào kiến thức đã học nhé!';

interface AiWritingResultProps {
  exam: FullRunnerWritingExam;
  marked: MarkedResult;
  /** Bài làm của học viên (từ DoingPage). */
  answerText: string;
  onRedoTest?: () => void;
  onBack?: () => void;
}

export function AiWritingResult({ exam, marked, answerText, onRedoTest, onBack }: AiWritingResultProps) {
  const [instructionVisible, setInstructionVisible] = useState(true);
  const answerWordCount = wordCount(answerText);

  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-result" aria-label="Kết quả bài writing">
        <header className="wkq-amt-result__header">
          <Button onClick={onBack} aria-label="Quay lại">
            Quay lại
          </Button>
          <h2>{exam.title}</h2>
          <Tag>{AI_MOCK_TEST_TYPE_NAME[exam.type]}</Tag>
          {marked.provider && <Tag>Chấm bởi {marked.provider}</Tag>}
        </header>

        <h3 className="wkq-amt-result__page-title">Kết quả làm bài của bạn</h3>

        {instructionVisible && (
          <Alert type="info" message={AI_ALERT_TEXT} closable onClose={() => setInstructionVisible(false)} />
        )}

        <ScoreOverview marked={marked} />

        <section className="wkq-amt-result__section" aria-label="Đề bài">
          <p className="wkq-amt-result__section-title">Đề bài</p>
          <p className="wkq-amt-result__section-body">{exam.question}</p>
        </section>

        <section className="wkq-amt-result__section" aria-label="Bài làm của bạn">
          <p className="wkq-amt-result__section-title">Bài làm của bạn</p>
          <p className="wkq-amt-result__word-count">
            Số từ: {answerWordCount} (yêu cầu {exam.minWords}–{exam.maxWords} từ)
          </p>
          <p className="wkq-amt-result__section-body">{answerText}</p>
        </section>

        {marked.answerSuggestion && (
          <section className="wkq-amt-result__section" aria-label="Bài viết tham khảo">
            <p className="wkq-amt-result__section-title">Bài viết tham khảo</p>
            <p className="wkq-amt-result__word-count">Số từ: {wordCount(marked.answerSuggestion)}</p>
            <p className="wkq-amt-result__section-body">{marked.answerSuggestion}</p>
          </section>
        )}

        <CriteriaComments comments={marked.comments} skill="writing" />

        {marked.improvementSteps.length > 0 && (
          <section aria-label="Gợi ý cải thiện bài viết" className="wkq-amt-result">
            {marked.improvementSteps.map((step, i) => (
              <WritingImprovementCard key={step.title} step={step} index={i} />
            ))}
          </section>
        )}

        {marked.vocabList.length > 0 && (
          <section className="wkq-amt-result__section" aria-label="Từ vựng nên học">
            <p className="wkq-amt-result__section-title">Từ vựng nên học</p>
            <div className="wkq-amt-result__vocab-list">
              {marked.vocabList.map((vocab, i) => (
                <VocabWordCard key={vocab.enWord} vocab={vocab} index={i} />
              ))}
            </div>
          </section>
        )}

        <Flex justify="end" gap="middle">
          {onRedoTest && (
            <Button type="primary" onClick={onRedoTest}>
              Làm lại
            </Button>
          )}
        </Flex>
      </section>
    </>
  );
}
