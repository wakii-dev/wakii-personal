// useSpeechRecorder — hook ghi âm phần nói (MediaRecorder + getUserMedia).
// Token speech-token endpoint (api.ts fetchSpeechToken) là CỔNG cấp quyền ghi âm
// theo flow S1 — UI chỉ bật nút ghi khi token OK; hook này lo phần media local:
// ghi blob webm để nghe lại + làm audioRef nộp bài (S1 chưa có media-svc upload —
// blob KHÔNG rời máy,grading provider fake chỉ hash audioRef).
// jsdom/test: thiếu navigator.mediaDevices/MediaRecorder → supported=false, UI
// hiện cảnh báo + khoá nút (tests stub 2 API này khi cần chạy luồng thật).
import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderState = 'idle' | 'requesting' | 'recording' | 'recorded' | 'error';

export interface SpeechRecorder {
  state: RecorderState;
  /** Environment có đủ getUserMedia + MediaRecorder (jsdom → false). */
  supported: boolean;
  error: string | null;
  blob: Blob | null;
  /** URL nghe lại — undefined khi môi trường thiếu URL.createObjectURL. */
  blobUrl: string | null;
  elapsedSec: number;
  start(): void;
  stop(): void;
  /** Xoá bản ghi + lỗi — quay về idle (bấm "Ghi lại" / đổi đề). */
  reset(): void;
}

function detectSupported(): boolean {
  if (typeof window === 'undefined' || typeof MediaRecorder !== 'function') return false;
  const media = navigator.mediaDevices as MediaDevices | undefined;
  return typeof media?.getUserMedia === 'function';
}

export function useSpeechRecorder(opts: { maxDurationSec: number }): SpeechRecorder {
  const maxDurationSec = opts.maxDurationSec;
  const [supported] = useState(detectSupported);
  const [state, setState] = useState<RecorderState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const cancelledRef = useRef(false);
  // maxDurationSec qua ref — interval callback không phải re-create khi prop đổi
  const maxRef = useRef(maxDurationSec);
  maxRef.current = maxDurationSec;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const stopInternal = useCallback(() => {
    clearTimer();
    const recorder = recorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.stop(); // ondataavailable + onstop fire → state 'recorded' tại onstop
    } else {
      releaseStream();
    }
  }, [clearTimer, releaseStream]);

  const reset = useCallback(() => {
    cancelledRef.current = true;
    stopInternal();
    releaseStream();
    recorderRef.current = null;
    chunksRef.current = [];
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    setBlob(null);
    setBlobUrl(null);
    setElapsedSec(0);
    setError(null);
    setState('idle');
  }, [blobUrl, releaseStream, stopInternal]);

  const start = useCallback(() => {
    if (!supported || state === 'requesting' || state === 'recording') return;
    // bản ghi cũ (nếu có) — thu hồi URL trước khi ghi đè
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    setBlob(null);
    setBlobUrl(null);
    setError(null);
    setElapsedSec(0);
    cancelledRef.current = false;
    setState('requesting');

    void (async () => {
      try {
        const media = navigator.mediaDevices as MediaDevices;
        const stream = await media.getUserMedia({ audio: true });
        if (cancelledRef.current) {
          // stop()/reset() bấm trong lúc chờ quyền — giải phóng ngay, không ghi
          cancelledRef.current = false;
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        recorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (e: BlobEvent) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          clearTimer();
          releaseStream();
          const out = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          chunksRef.current = [];
          setBlob(out);
          setBlobUrl(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(out) : null);
          setState('recorded');
        };
        recorder.start();
        startedAtRef.current = Date.now();
        setState('recording');
        timerRef.current = setInterval(() => {
          const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
          setElapsedSec(elapsed);
          if (elapsed >= maxRef.current) stopInternal(); // đủ giờ — tự dừng
        }, 250);
      } catch (e) {
        releaseStream();
        const name = e instanceof Error && e.name ? e.name : 'UnknownError';
        setError(`Không truy cập được micro (${name}). Kiểm tra quyền truy cập của trình duyệt.`);
        setState('error');
      }
    })();
  }, [blobUrl, clearTimer, releaseStream, state, stopInternal, supported]);

  // unmount — dừng mọi thứ, thu hồi URL
  useEffect(
    () => () => {
      cancelledRef.current = true;
      clearTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state === 'recording') recorder.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [clearTimer],
  );

  return { state, supported, error, blob, blobUrl, elapsedSec, start, stop: stopInternal, reset };
}

/** mm:ss cho hiển thị thời lượng. */
export function formatSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
