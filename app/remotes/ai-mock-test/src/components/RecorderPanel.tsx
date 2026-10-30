// RecorderPanel — khối ghi âm phần nói: nút start/stop + tiến độ + nghe lại.
// Thuần presentational: nhận SpeechRecorder từ useSpeechRecorder + cờ tokenReady
// (flow S1: speech-token endpoint OK mới cho ghi — §3.3).
import { Alert, Button, Progress, Spinner } from '@wakii/ui-kit';
import { formatSec, type SpeechRecorder } from '../useSpeechRecorder';

interface RecorderPanelProps {
  recorder: SpeechRecorder;
  maxDurationSec: number;
  /** speech-token đã lấy thành công — không token thì không bật ghi âm. */
  tokenReady: boolean;
}

export function RecorderPanel({ recorder, maxDurationSec, tokenReady }: RecorderPanelProps) {
  const { state, supported, error, blobUrl, elapsedSec, start, stop, reset } = recorder;
  const recording = state === 'recording';
  const requesting = state === 'requesting';
  const recorded = state === 'recorded';

  // Progress: đang ghi = elapsed/max, đã ghi = 100% xanh
  const percent = recording ? Math.min(100, (elapsedSec / maxDurationSec) * 100) : recorded ? 100 : 0;

  return (
    <div className="mt-4 grid gap-3 rounded-2 border border-line p-4" aria-label="Ghi âm câu trả lời">
      {!supported ? (
        <Alert
          type="warning"
          message="Trình duyệt không hỗ trợ ghi âm (thiếu MediaRecorder hoặc getUserMedia)."
          description="Mở trang trong Chrome/Edge/Safari bản mới và cho phép truy cập micro để làm bài."
        />
      ) : (
        <>
          {error && state === 'error' && <Alert type="error" message={error} />}

          {/* Live region — đổi trạng thái được screen reader đọc (polite, không giật focus) */}
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-ink2">
            {requesting && (
              <>
                <Spinner label="Đang xin quyền micro" size="small" />
                <span>Đang xin quyền micro…</span>
              </>
            )}
            {recording && (
              <>
                {/* Dot đỏ nh pulse — aria-hidden, trạng thái đã nói bằng chữ */}
                <span aria-hidden="true" className="inline-block size-2 rounded-pill bg-st-fail animate-pulse" />
                <span>
                  Đang ghi âm — {formatSec(elapsedSec)} / {formatSec(maxDurationSec)}
                </span>
              </>
            )}
            {recorded && (
              <span>
                Đã ghi xong ({formatSec(elapsedSec)}). Nghe lại bên dưới, hoặc bấm “Ghi lại” nếu muốn
                thu từ đầu.
              </span>
            )}
            {state === 'idle' && (
              <span>Nhấn “Bắt đầu ghi âm” và trả lời đề bài bằng tiếng Anh.</span>
            )}
          </div>

          <Progress
            type="line"
            percent={percent}
            showInfo={false}
            status={recorded ? 'success' : 'normal'}
            ariaLabel="Tiến độ ghi âm"
          />

          {blobUrl && (
            <figure className="m-0 grid gap-1">
              <figcaption className="text-label text-ink3">Bản ghi của bạn</figcaption>
              {/* controls — player mặc định của browser đủ a11y (play/pause có tên riêng) */}
              <audio controls src={blobUrl} className="w-full" />
            </figure>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="primary"
              danger={recording}
              loading={requesting}
              disabled={!tokenReady && !recording}
              onClick={() => (recording ? stop() : start())}
            >
              {recording ? 'Dừng ghi âm' : 'Bắt đầu ghi âm'}
            </Button>
            {recorded && <Button onClick={reset}>Ghi lại</Button>}
            {!tokenReady && !recording && (
              <span className="text-label text-ink3">Chờ speech-token sẵn sàng…</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
