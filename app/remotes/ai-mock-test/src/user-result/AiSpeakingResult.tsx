// AiSpeakingResult — port doltech SpeakingSingleUserResultPage (user-result/
// ai-speaking-test-user-result) theo visual language StudentVirtualExamMarkedSingleMode:
// header đề + loại; title "Kết quả làm bài của bạn"; AlertAiTestResult copy nguyên văn;
// đề + gợi ý; bản ghi âm của học viên (audioUrl từ DoingPage — S1 blob local);
// ScoreOverview (overall band + per-criteria FC/LR/GRA/P hover breakdown + BandBadge);
// gợi ý trả lời (answerSuggestion); tabs nhận xét + vocab cards (visual chung với writing).
import { useState } from 'react';
import { Alert, Button, Flex, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { AI_MOCK_TEST_TYPE_NAME, type FullRunnerSpeakingExam } from '../do-test/model';
import type { MarkedResult } from './marked-result';
import { CriteriaComments } from './components/CriteriaComments';
import { ScoreOverview } from './components/ScoreOverview';
import { VocabWordCard } from './components/VocabWordCard';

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
.wkq-amt-result__section-hint {
  margin: 0;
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

interface AiSpeakingResultProps {
  exam: FullRunnerSpeakingExam;
  marked: MarkedResult;
  /** URL bản ghi của học viên (blob local từ DoingPage — null khi môi trường không ghi được). */
  audioUrl?: string | null;
  onRedoTest?: () => void;
  onBack?: () => void;
}

export function AiSpeakingResult({ exam, marked, audioUrl, onRedoTest, onBack }: AiSpeakingResultProps) {
  const [instructionVisible, setInstructionVisible] = useState(true);

  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-result" aria-label="Kết quả bài speaking">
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
          {exam.suggestion && <p className="wkq-amt-result__section-hint">{exam.suggestion}</p>}
        </section>

        <section className="wkq-amt-result__section" aria-label="Bản ghi của bạn">
          <p className="wkq-amt-result__section-title">Bản ghi của bạn</p>
          {audioUrl ? (
            <audio controls src={audioUrl} className="w-full" />
          ) : (
            <p className="wkq-amt-result__section-hint">
              Không có bản ghi trong phiên này (S1 chưa có media-svc — audio không lưu giữa các bước).
            </p>
          )}
        </section>

        {marked.answerSuggestion && (
          <section className="wkq-amt-result__section" aria-label="Gợi ý trả lời">
            <p className="wkq-amt-result__section-title">Gợi ý trả lời</p>
            <p className="wkq-amt-result__section-body">{marked.answerSuggestion}</p>
          </section>
        )}

        <CriteriaComments comments={marked.comments} skill="speaking" />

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
