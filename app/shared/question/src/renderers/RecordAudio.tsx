// S9 record-audio — KHÔNG có counterpart trong 3 dir doltech của brief
// (ielts-test questionsV2 không có speaking); affordances port từ doltech
// AudioRecorder (libs/ui/src/lib/figma/Recorder/AudioRecorder/AudioRecorder.tsx
// — panel gray10 radius 8 min-height 172, timer MM:SS semi-bold/20-28, nút tròn
// accent) + SpeakingRecorder (ai-mock-test) flow start/stop/re-record. Blob
// KHÔNG rời máy (media-svc/exam-session-svc là T5); correctPercent server
// authoritative (split-brain fix §R3).
import { useEffect, useRef } from 'react';
import { Alert, Button } from '@wakii/ui-kit';

import type { RecordAudioQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { formatSec, useQuestionRecorder } from './useQuestionRecorder';
import { Q, ensureStyles, stackStyle, text14 } from './shared';

export function RecordAudio({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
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
        <span style={text14}>{promptText(q.promptRef)}</span>
      )}
      <span style={{ ...text14, fontSize: 12, color: Q.ink3 }}>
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
      {recorder.state === 'recording' ? (
        // Panel đang ghi — doltech AudioRecorder recording: nhãn + MM:SS 20/28
        <div
          className="audio-recorder recording"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            minHeight: 172,
            padding: '24px 16px',
            borderRadius: Q.r2,
            background: Q.surfaceAlt,
          }}
        >
          <span style={{ ...text14, color: Q.ink3 }}>Recording</span>
          <span
            style={{ fontSize: 20, lineHeight: '28px', fontWeight: 600, color: Q.ink }}
            aria-live="polite"
          >
            {formatMMSS(recorder.elapsedSec)}
          </span>
          <Button danger onClick={recorder.stop} aria-label="Dừng ghi âm">
            ⏹ Dừng
          </Button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Button
            type="primary"
            disabled={disabled || !recorder.supported}
            onClick={recorder.start}
            aria-label="Bắt đầu ghi âm"
          >
            ⏺ Ghi âm
          </Button>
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
        </div>
      )}
    </div>
  );
}

/** promptRef v1 là chuỗi prompt trần (media-svc resolve ref → URL là giai đoạn sau). */
function promptText(promptRef: string): string {
  return promptRef.startsWith('http') || promptRef.startsWith('data:') ? '(Xem đề phát âm thanh)' : promptRef;
}

/** doltech formatSecondToMMss — hiển thị đồng hồ đếm panel recording. */
export function formatMMSS(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
