// useQuestionRecorder — hook ghi âm của renderer S9 (MediaRecorder + getUserMedia).
// Port từ `app/remotes/ai-mock-test/src/useSpeechRecorder.ts` (flow S1 thật) —
// gọn hơn chút: không blobUrl revoke phức tạp khi reset (renderer tự reset theo
// value). jsdom: thiếu navigator.mediaDevices/MediaRecorder → supported=false
// (renderer hiện Alert + khoá nút — test chạy được không stub).
import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderState = 'idle' | 'requesting' | 'recording' | 'recorded' | 'error';

export interface QuestionRecorder {
  state: RecorderState;
  /** Môi trường có getUserMedia + MediaRecorder (jsdom → false). */
  supported: boolean;
  error: string | null;
  blob: Blob | null;
  /** URL nghe lại — null khi môi trường thiếu URL.createObjectURL. */
  blobUrl: string | null;
  elapsedSec: number;
  start(): void;
  stop(): void;
  /** Xoá bản ghi + lỗi — về idle. */
  reset(): void;
}

function detectSupported(): boolean {
  if (typeof window === 'undefined' || typeof MediaRecorder !== 'function') return false;
  const media = navigator.mediaDevices as MediaDevices | undefined;
  return typeof media?.getUserMedia === 'function';
}

export function useQuestionRecorder(opts: { maxDurationSec: number }): QuestionRecorder {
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
  const maxRef = useRef(opts.maxDurationSec);
  maxRef.current = opts.maxDurationSec;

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

  const reset = useCallback(() => {
    clearTimer();
    const recorder = recorderRef.current;
    if (recorder && recorder.state === 'recording') recorder.stop();
    releaseStream();
    recorderRef.current = null;
    chunksRef.current = [];
    setBlob(null);
    setBlobUrl(null);
    setElapsedSec(0);
    setError(null);
    setState('idle');
  }, [clearTimer, releaseStream]);

  const stop = useCallback(() => {
    clearTimer();
    const recorder = recorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.stop(); // onstop → state 'recorded'
    } else {
      releaseStream();
    }
  }, [clearTimer, releaseStream]);

  const start = useCallback(() => {
    if (!supported || state === 'requesting' || state === 'recording') return;
    setError(null);
    setElapsedSec(0);
    setState('requesting');
    void (async () => {
      try {
        const media = navigator.mediaDevices as MediaDevices;
        const stream = await media.getUserMedia({ audio: true });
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
          const out = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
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
          if (elapsed >= maxRef.current) {
            // đủ giờ — tự dừng (MediaRecorder stop async qua onstop)
            const rec = recorderRef.current;
            if (rec && rec.state === 'recording') rec.stop();
          }
        }, 250);
      } catch (e) {
        releaseStream();
        const name = e instanceof Error && e.name ? e.name : 'UnknownError';
        setError(`Không truy cập được micro (${name}). Kiểm tra quyền truy cập của trình duyệt.`);
        setState('error');
      }
    })();
  }, [clearTimer, releaseStream, state, supported]);

  // unmount — dừng sạch
  useEffect(
    () => () => {
      clearTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state === 'recording') recorder.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [clearTimer],
  );

  return { state, supported, error, blob, blobUrl, elapsedSec, start, stop, reset };
}

/** mm:ss cho hiển thị thời lượng. */
export function formatSec(totalSec: number): string {
  const m = Math.floor(Math.max(totalSec, 0) / 60);
  const s = Math.max(totalSec, 0) % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
