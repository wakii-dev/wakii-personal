// S9 record-audio — recorder + WS stream (§21.1). v1 renderer: MediaRecorder
// local (port từ useSpeechRecorder của remote ai-mock-test — flow S1 đã chứng
// thực) — blob KHÔNG rời máy, value = userAudioRef (object URL placeholder;
// upload thật + stream WS là việc của media-svc/exam-session-svc S3a-T5).
// correctPercent/threshold KHÔNG hiển thị client — server authoritative
// (split-brain fix §R3); aiSubscores chỉ render ở result view, không phải đây.
import { useEffect, useRef } from 'react';
import { Alert, Button } from '@wakii/ui-kit';

import type { RecordAudioQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { formatSec, useQuestionRecorder } from './useQuestionRecorder';
import { stackStyle } from './shared';

export function RecordAudio({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as RecordAudioQuestion;
  const maxSec = q.maxDurationSec ?? 120;
  const recorder = useQuestionRecorder({ maxDurationSec: maxSec });
  const reportedRef = useRef<string | null>(null);

  // value reset từ ngoài (host đổi đề) → dọn recorder
  useEffect(() => {
    if (value === undefined && recorder.state !== 'idle') recorder.reset();
    // chỉ phản ứng value — recorder là object literal mới mỗi render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // blob sẵn sàng → emit userAudioRef (object URL local) 1 lần/bản ghi
  useEffect(() => {
    if (
      recorder.state === 'recorded' &&
      recorder.blobUrl &&
      reportedRef.current !== recorder.blobUrl
    ) {
      reportedRef.current = recorder.blobUrl;
      onChange(recorder.blobUrl);
    }
    if (recorder.state === 'idle') reportedRef.current = null;
    // onChange/recorder ổn định theo semantic — chỉ chạy theo state/blobUrl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.blobUrl]);

  return (
    <div style={stackStyle}>
      {q.promptRef && (
        <span style={{ color: 'var(--wk-color-ink2, #3f3f46)' }}>
          {promptText(q.promptRef)}
        </span>
      )}
      <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
        {q.minDurationSec !== undefined ? `Tối thiểu ${formatSec(q.minDurationSec)} · ` : ''}
        Tối đa {formatSec(maxSec)}
      </span>
      {!recorder.supported && (
        <Alert
          type="warning"
          variant="outlined"
          message="Trình duyệt/môi trường này không hỗ trợ ghi âm (MediaRecorder) — câu này sẽ bị bỏ trống."
        />
      )}
      {recorder.error && <Alert type="error" variant="outlined" message={recorder.error} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {recorder.state !== 'recording' ? (
          <Button
            type="primary"
            disabled={disabled || !recorder.supported}
            onClick={recorder.start}
            aria-label="Bắt đầu ghi âm"
          >
            ⏺ Ghi âm
          </Button>
        ) : (
          <Button
            danger
            onClick={recorder.stop}
            aria-label="Dừng ghi âm"
          >
            ⏹ Dừng ({formatSec(recorder.elapsedSec)})
          </Button>
        )}
        {recorder.blobUrl && (
          <>
            <audio controls src={recorder.blobUrl} aria-label="Nghe lại bản ghi" />
            <Button
              disabled={disabled}
              onClick={() => {
                recorder.reset();
                onChange(undefined);
              }}
              aria-label="Xoá bản ghi"
            >
              Ghi lại
            </Button>
          </>
        )}
        {recorder.state === 'recording' && (
          <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13 }} aria-live="polite">
            {formatSec(recorder.elapsedSec)} / {formatSec(maxSec)}
          </span>
        )}
      </div>
    </div>
  );
}

/** promptRef v1 là chuỗi prompt trần (media-svc resolve ref → URL là giai đoạn sau). */
function promptText(promptRef: string): string {
  return promptRef.startsWith('http') || promptRef.startsWith('data:') ? '(Xem đề phát âm thanh)' : promptRef;
}
