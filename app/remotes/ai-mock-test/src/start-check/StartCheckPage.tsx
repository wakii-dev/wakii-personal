// StartCheckPage — port doltech apps/lms-student/.../[testId]/start-check.tsx +
// AiSpeakingMicroCheck: CỔNG thiết bị trước khi làm bài speaking.
//  - Writing: KHÔNG cần micro → onPassed ngay (skip — mirror doltech chỉ speaking
//    được route qua start-check).
//  - Speaking: probe getUserMedia khi mount (mirror checkAudioInputPermission):
//    được phép → mic-check pass → onPassed (doltech auto-redirect về start);
//    bị chặn/thiếu hỗ trợ → màn "Kiểm tra Microphone": Alert hướng dẫn bật micro,
//    nút test-mic (ghi + nghe lại) — "Bắt đầu" chỉ bật khi có bản ghi test thành
//    công (recorder.blob) hoặc probe pass; "Thử lại" chạy lại probe.
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Flex, Spinner } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { AI_MOCK_TEST_TYPE_NAME, formatSec } from '../do-test/model';
import type { FullRunnerExam } from '../do-test/model';
import { useSpeechRecorder } from '../useSpeechRecorder';

/** Thời lượng tối đa bản ghi test mic (giây) — đủ nói vài từ. */
const MIC_TEST_MAX_SEC = 10;

const css = `
.wkq-amt-start-check {
  max-width: 680px;
  margin: 0 auto;
  padding: 32px 24px 24px;
  background-color: ${colorsV2.white100};
  display: grid;
  gap: 24px;
}
.wkq-amt-start-check__title {
  margin: 0;
  font-weight: 600;
  font-size: 24px;
  line-height: 32px;
  color: ${colorsV2.gray180};
}
.wkq-amt-start-check__desc {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
.wkq-amt-start-check__mic-panel {
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  border-radius: 12px;
  padding: 16px;
  display: grid;
  gap: 12px;
}
.wkq-amt-start-check__status {
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
`;

type MicPhase = 'checking' | 'blocked';

export interface StartCheckPageProps {
  exam: FullRunnerExam;
  /** Mic-check pass (hoặc writing skip) → chuyển sang làm bài. */
  onPassed: () => void;
  onBack: () => void;
}

/** Probe quyền micro — true khi getUserMedia OK (tracks dừng ngay sau probe). */
async function probeMicrophone(): Promise<boolean> {
  try {
    const media = navigator.mediaDevices as MediaDevices | undefined;
    if (typeof media?.getUserMedia !== 'function') return false;
    const stream = await media.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

export function StartCheckPage({ exam, onPassed, onBack }: StartCheckPageProps) {
  const [phase, setPhase] = useState<MicPhase>('checking');
  const [probeError, setProbeError] = useState<string | null>(null);
  const passedRef = useRef(false);
  const recorder = useSpeechRecorder({ maxDurationSec: MIC_TEST_MAX_SEC });

  const pass = () => {
    if (passedRef.current) return;
    passedRef.current = true;
    onPassed();
  };

  useEffect(() => {
    // Writing — KHÔNG cần kiểm tra micro, sang làm bài luôn (skip gating).
    if (exam.skill !== 'speaking') {
      pass();
      return;
    }
    // Speaking — probe quyền (doltech validateBeforeStart: allowed → về start).
    let cancelled = false;
    void probeMicrophone().then((allowed) => {
      if (cancelled) return;
      if (allowed) {
        pass();
      } else {
        setProbeError(
          'Không truy cập được micro. Hãy kiểm tra quyền micro của trình duyệt cho trang này rồi thử lại.',
        );
        setPhase('blocked');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);

  const retryProbe = () => {
    setPhase('checking');
    setProbeError(null);
    void probeMicrophone().then((allowed) => {
      if (allowed) {
        pass();
      } else {
        setProbeError(
          'Vẫn chưa truy cập được micro. Hãy chắc chắn bạn đã nhấp Cho phép (Allow) micro trong thanh địa chỉ.',
        );
        setPhase('blocked');
      }
    });
  };

  // Writing: skip — spinner trong lúc chuyển (không bao giờ thấy mic UI).
  if (exam.skill !== 'speaking') {
    return (
      <div role="status" className="grid justify-items-center gap-3 py-8">
        <Spinner label="Đang chuyển sang làm bài" />
        <p className="m-0 text-ink2">Đề writing không cần kiểm tra micro — đang vào làm bài…</p>
      </div>
    );
  }

  if (phase === 'checking') {
    return (
      <div role="status" className="grid justify-items-center gap-3 py-8">
        <Spinner label="Đang kiểm tra micro" />
        <p className="m-0 text-ink2">Đang kiểm tra quyền micro của bạn…</p>
      </div>
    );
  }

  // blocked — màn Kiểm tra Microphone (port AiSpeakingMicroCheck).
  const recorded = recorder.state === 'recorded' && recorder.blob !== null;

  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-start-check" aria-label="Kiểm tra thiết bị">
        <header>
          <h2 className="wkq-amt-start-check__title">Kiểm tra Microphone</h2>
          <p className="wkq-amt-start-check__desc">
            {exam.title} · {AI_MOCK_TEST_TYPE_NAME[exam.type]}
          </p>
          <p className="wkq-amt-start-check__desc">
            Nhấn ghi âm và nói bất kì từ gì để kiểm tra Microphone của bạn.
          </p>
        </header>

        {probeError && (
          <Alert
            type="warning"
            message="Chưa bật quyền micro"
            description={
              <span>
                {probeError}
                <br />
                Chrome/Edge: icon khoá ở thanh địa chỉ → Microphone → Cho phép. Safari: Cài đặt →
                Websites → Microphone.
              </span>
            }
          />
        )}

        <div className="wkq-amt-start-check__mic-panel">
          {!recorder.supported ? (
            <Alert
              type="warning"
              message="Trình duyệt không hỗ trợ ghi âm (thiếu MediaRecorder hoặc getUserMedia)."
              description="Mở trang trong Chrome/Edge/Safari bản mới và cho phép truy cập micro để làm bài."
            />
          ) : (
            <>
              <div role="status" aria-live="polite" className="wkq-amt-start-check__status">
                {recorder.state === 'recording' && (
                  <span>Đang ghi thử — {formatSec(recorder.elapsedSec)} / {formatSec(MIC_TEST_MAX_SEC)}</span>
                )}
                {recorder.state === 'requesting' && <span>Đang xin quyền micro…</span>}
                {recorder.state === 'recorded' && <span>Đã ghi thử xong — nghe lại để chắc chắn nghe được giọng của bạn.</span>}
                {recorder.state === 'idle' && <span>Nhấn “Ghi âm thử” và nói vài từ.</span>}
                {recorder.state === 'error' && <span>{recorder.error}</span>}
              </div>
              {recorder.blobUrl && <audio controls src={recorder.blobUrl} className="w-full" />}
              <Flex gap="small" wrap>
                <Button
                  danger={recorder.state === 'recording'}
                  loading={recorder.state === 'requesting'}
                  onClick={() => (recorder.state === 'recording' ? recorder.stop() : recorder.start())}
                >
                  {recorder.state === 'recording' ? 'Dừng ghi thử' : 'Ghi âm thử'}
                </Button>
                {recorded && <Button onClick={recorder.reset}>Ghi thử lại</Button>}
              </Flex>
            </>
          )}
          <p className="wkq-amt-start-check__status">
            Sau khi ghi âm, nếu bạn không thể nghe được giọng của mình, hãy kiểm tra lại Microphone
            xem đã kết nối chưa. Nhớ kiểm tra cả thiết bị nghe bạn nhé!
          </p>
        </div>

        <Flex justify="space-between" gap="middle">
          <Button onClick={onBack}>Quay lại</Button>
          <Flex gap="small">
            <Button onClick={retryProbe}>Thử lại</Button>
            {/* GATING: chỉ pass khi có bản ghi test (mic hoạt động) — disabled còn lại */}
            <Button type="primary" disabled={!recorded} onClick={pass} aria-label="Bắt đầu làm bài">
              Bắt đầu
            </Button>
          </Flex>
        </Flex>
      </section>
    </>
  );
}
