// DoingPage — port doltech do-test pages (WritingTask2DoTestPage /
// SpeakingSingleDoTestPage) theo progress/[progressId]/index.tsx (chọn component
// theo skill):
//  - WRITING: AlertInPage hướng dẫn (closable, chặn paste — doltech preventPaste) +
//    SectionTopicWriting (đề bài) + SectionDoTestWriting (Textarea + word count
//    live min/max). Nộp ngoài khoảng → ModalAlertTextTooShort/TooLong (copy nguyên
//    văn); hợp lệ → ModalConfirmSubmit → onSubmit.
//  - SPEAKING: question + suggestion (SectionDoTestQuestionSidebar) + recorder
//    (SectionDoTestSpeaking + RecorderPanel; môi trường thiếu media APIs →
//    disabled-placeholder). VALUE CONTRACT: writing = string (answerText) + word
//    count live; speaking = recorded flag (+ audioUrl blob).
// Deviation: S1 chưa có progress API (update/submitAiMockTestProgress) — autosave
// 30s bỏ qua, bài nộp thẳng qua ai-grading POST grading/jobs (runner lo).
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Flex, Modal, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { fetchSpeechToken } from '../api';
import { RecorderPanel } from '../components/RecorderPanel';
import { useSpeechRecorder } from '../useSpeechRecorder';
import {
  AI_MOCK_TEST_TYPE_NAME,
  formatSec,
  wordCount,
  type FullRunnerExam,
} from '../do-test/model';

const css = `
.wkq-amt-doing {
  display: grid;
  gap: 16px;
  max-width: 760px;
  margin: 0 auto;
}
.wkq-amt-doing__header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.wkq-amt-doing__header h2 {
  margin: 0;
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  color: ${colorsV2.neutral180};
  flex: 1 1 auto;
}
.wkq-amt-doing__section {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  border-radius: 12px;
  padding: 16px 20px;
  display: grid;
  gap: 8px;
}
.wkq-amt-doing__section-title {
  margin: 0;
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-doing__question {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  white-space: pre-line;
  color: ${colorsV2.neutral180};
}
.wkq-amt-doing__hint {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
.wkq-amt-doing__editor {
  min-height: 320px;
  font-family: inherit;
  font-size: 16px;
  line-height: 24px;
  padding: 12px;
}
.wkq-amt-doing__word-count {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
.wkq-amt-doing__word-count[data-status='ok'] { color: ${colorsV2.green100}; }
.wkq-amt-doing__word-count[data-status='error'] { color: ${colorsV2.primary100}; }
.wkq-amt-doing__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
`;

/** VALUE CONTRACT doing (runner giữ state này). */
export interface DoingValueWriting {
  skill: 'writing';
  /** Bài làm dạng text thuần (doltech userAnswer là Slate JSON — S1 dùng textarea thuần). */
  answerText: string;
}

export interface DoingValueSpeaking {
  skill: 'speaking';
  /** Đã có bản ghi âm hợp lệ (doltech: userAnswer MediaInfo + status COMPLETED). */
  recorded: boolean;
  /** URL nghe lại bản ghi (blob local — chỉ sống trong phiên). */
  audioUrl?: string | null;
}

export type DoingValue = DoingValueWriting | DoingValueSpeaking;

export function createInitialDoingValue(exam: FullRunnerExam): DoingValue {
  return exam.skill === 'writing'
    ? { skill: 'writing', answerText: '' }
    : { skill: 'speaking', recorded: false, audioUrl: null };
}

/** Modal cảnh báo dạng 3 nút doltech → ui-kit Modal okText/cancelText. */
type WarningModal = null | { kind: 'too-short' | 'too-long' | 'confirm' };

interface DoingPageProps {
  exam: FullRunnerExam;
  value: DoingValue;
  onChange: (value: DoingValue) => void;
  /** User đã xác nhận nộp (sau modal confirm) — runner POST grading job. */
  onSubmit: (value: DoingValue) => void;
  onBack: () => void;
  submitting?: boolean;
  submitError?: string | null;
}

export function DoingPage({
  exam,
  value,
  onChange,
  onSubmit,
  onBack,
  submitting = false,
  submitError = null,
}: DoingPageProps) {
  const [instructionVisible, setInstructionVisible] = useState(true);
  const [warningModal, setWarningModal] = useState<WarningModal>(null);

  const isWriting = exam.skill === 'writing';
  const minWords = exam.skill === 'writing' ? exam.minWords : undefined;
  const maxWords = exam.skill === 'writing' ? exam.maxWords : undefined;

  // ---- WRITING -------------------------------------------------------------
  const answerText = value.skill === 'writing' ? value.answerText : '';
  const wordCountNumber = useMemo(() => wordCount(answerText), [answerText]);
  const wordTooShort = exam.skill === 'writing' && wordCountNumber < exam.minWords;
  const wordTooLong = exam.skill === 'writing' && wordCountNumber > exam.maxWords;

  const handleClickSubmit = () => {
    if (isWriting) {
      if (wordTooShort) return setWarningModal({ kind: 'too-short' });
      if (wordTooLong) return setWarningModal({ kind: 'too-long' });
    }
    setWarningModal({ kind: 'confirm' });
  };

  // ---- SPEAKING ------------------------------------------------------------
  const recorder = useSpeechRecorder({ maxDurationSec: isWriting ? 1 : exam.durationSec });
  // speech-token gate (§3.3) — chỉ fetch khi speaking.
  const tokenQuery = useQuery({
    queryKey: ['ai-mock-test', 'full-runner', 'speech-token', exam.id],
    queryFn: fetchSpeechToken,
    enabled: !isWriting,
  });

  // Đồng bộ recorded flag + audioUrl lên runner (VALUE CONTRACT speaking).
  useEffect(() => {
    if (isWriting) return;
    const recorded = recorder.state === 'recorded' && recorder.blob !== null;
    onChange({
      skill: 'speaking',
      recorded,
      audioUrl: recorded ? recorder.blobUrl : null,
    });
    // onChange ổn định ở runner (useState setter) — không cần trong deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.blob, recorder.blobUrl, isWriting]);

  const instructionMessage = isWriting
    ? 'Bạn chỉ được làm bài 1 lần duy nhất. Hệ thống chặn copy & paste từ nguồn ngoài. Hãy làm nghiêm túc và thực sự bằng khả năng của mình !!!'
    : `Bạn chỉ được làm bài 1 lần duy nhất. Hãy làm nghiêm túc và thực sự bằng khả năng của mình!\nBạn được phép tối đa ${formatSec(exam.durationSec)} cho mỗi lần ghi âm, nên hãy thoải mái hoàn thành bài test nhé.`;

  const speakingRecorded = value.skill === 'speaking' && value.recorded;
  // Writing: nút nộp LUÔN bấm được — bài ngoài khoảng min/max báo qua modal alert
  // (mirror doltech PageHeaderActionSubmit không disable theo word count).
  // Speaking: khoá tới khi có bản ghi (doltech disabled khi thiếu userAnswer).
  const canSubmit = isWriting ? true : speakingRecorded;

  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-doing" aria-label={`Làm bài — ${exam.title}`}>
        <header className="wkq-amt-doing__header">
          <Button onClick={onBack} aria-label="Quay lại">
            Quay lại
          </Button>
          <h2>{exam.title}</h2>
          <Tag>{AI_MOCK_TEST_TYPE_NAME[exam.type]}</Tag>
          <Tag>{exam.level}</Tag>
        </header>

        {instructionVisible && (
          <Alert
            type="info"
            variant="outlined"
            message={instructionMessage}
            closable
            onClose={() => setInstructionVisible(false)}
          />
        )}

        <section className="wkq-amt-doing__section" aria-label="Đề bài">
          <p className="wkq-amt-doing__section-title">Đề bài</p>
          <p className="wkq-amt-doing__question">{exam.question}</p>
          {!isWriting && exam.suggestion && (
            <p className="wkq-amt-doing__hint">Gợi ý: {exam.suggestion}</p>
          )}
        </section>

        {isWriting ? (
          <section className="wkq-amt-doing__section" aria-label="Bài làm">
            <p className="wkq-amt-doing__section-title">Bài làm của bạn</p>
            {/* preventPaste — port WritingAreaContentEditor preventPaste */}
            <textarea
              className="wkq-amt-doing__editor"
              aria-label="Bài làm writing"
              placeholder="Viết bài essay của bạn vào đây…"
              value={answerText}
              onChange={(e) => onChange({ skill: 'writing', answerText: e.target.value })}
              onPaste={(e) => e.preventDefault()}
            />
            <div
              className="wkq-amt-doing__word-count"
              data-status={wordTooShort || wordTooLong ? 'error' : 'ok'}
              aria-live="polite"
            >
              <span>
                Số từ: <strong>{wordCountNumber}</strong>
              </span>
              <span>
                (tối thiểu {minWords} — tối đa {maxWords} từ)
              </span>
            </div>
          </section>
        ) : (
          <section className="wkq-amt-doing__section" aria-label="Thu âm câu trả lời">
            <p className="wkq-amt-doing__section-title">Thu âm câu trả lời của bạn</p>
            {tokenQuery.isError && (
              <Alert
                type="error"
                message="Không lấy được speech-token — không thể ghi âm. Thử lại sau."
              />
            )}
            <RecorderPanel
              recorder={recorder}
              maxDurationSec={exam.durationSec}
              tokenReady={tokenQuery.isSuccess}
            />
            <div className="wkq-amt-doing__word-count" aria-live="polite">
              {speakingRecorded ? (
                <span data-status="ok" className="wkq-amt-doing__word-count">
                  Đã ghi xong bản trả lời — có thể nộp bài.
                </span>
              ) : (
                <span>Ghi âm xong mới nộp được (tối đa {formatSec(exam.durationSec)}).</span>
              )}
            </div>
          </section>
        )}

        {submitError && <Alert type="error" message={`Nộp bài thất bại: ${submitError}`} />}

        <div className="wkq-amt-doing__footer">
          <Button onClick={onBack}>Thoát</Button>
          <Button type="primary" disabled={!canSubmit} loading={submitting} onClick={handleClickSubmit}>
            Nộp bài
          </Button>
        </div>
      </section>

      {warningModal?.kind === 'too-short' && (
        <Modal
          open
          title="Chưa đủ số chữ !!!"
          okText="Tiếp tục làm"
          cancelText="Đóng"
          onOk={() => setWarningModal(null)}
          onCancel={() => setWarningModal(null)}
        >
          Bài làm của bạn được <strong>{wordCountNumber} chữ</strong>, chưa đạt tới số lượng tối thiểu
          yêu cầu <strong>({minWords} chữ)</strong>. Bạn không thể nộp bài.
        </Modal>
      )}
      {warningModal?.kind === 'too-long' && (
        <Modal
          open
          title="Vượt quá số chữ !!!"
          okText="Tiếp tục làm"
          cancelText="Đóng"
          onOk={() => setWarningModal(null)}
          onCancel={() => setWarningModal(null)}
        >
          Bài làm của bạn gồm <strong>{wordCountNumber} chữ</strong>, vượt quá số lượng tối đa{' '}
          <strong>({maxWords} chữ)</strong> được cho phép. Bạn không thể nộp bài.
        </Modal>
      )}
      {warningModal?.kind === 'confirm' && (
        <Modal
          open
          title="Xác nhận nộp bài"
          okText="Nộp bài"
          cancelText="Làm tiếp"
          confirmLoading={submitting}
          onOk={() => {
            setWarningModal(null);
            onSubmit(value);
          }}
          onCancel={() => setWarningModal(null)}
        >
          Bạn có chắc chắn muốn nộp bài không?
        </Modal>
      )}
    </>
  );
}
