// useExamTimer — timer exam runner (WEAVER port doltech TimeLimit).
// Semantics theo doltech libs/modules/src/lib/student-do-test/components/TimeLimit:
//  - READING (ReadingTimeLimit/PracticeTestTimeLimit): countdown `direction:
//    "backward"` + ProgressBarCircular %remaining.
//  - LISTENING (ListeningTimeLimit — audio-driven): về bản chất là đếm thời gian
//    TỪ khi bắt đầu section; wakii chưa có audio (media-svc T5) → count-up
//    `direction: "forward"` theo wall-clock, hết giờ khi elapsed ≥ duration.
// Anchored Date.now() (không cộng dồn tick) để không drift theo jank/timer.
import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseExamTimerOptions {
  /** backward = countdown (reading) · forward = count-up (listening). */
  direction?: 'backward' | 'forward';
  /** Tổng thời lượng section (giây). */
  durationSec: number;
  /** Giây ban đầu: backward → remaining đầu (default durationSec), forward →
   * elapsed đầu (default 0). Resume draft nạp tiếp giá trị đã lưu. */
  initialSeconds?: number;
  /** Hết giờ — fire ĐÚNG 1 lần mỗi vòng đời tới khi reset(). */
  onTimeUp?: () => void;
  /** Nhịp tick ms — doltech Timer timeToUpdate=1000. */
  tickMs?: number;
}

export interface ExamTimer {
  /** backward: giây còn lại · forward: giây đã trôi. */
  seconds: number;
  /** 0..1 — phần thời lượng CÒN LẠI (driving ProgressBarCircular, doltech %remaining). */
  progress: number;
  timeUp: boolean;
  running: boolean;
  start: () => void;
  stop: () => void;
  /** Về mốc mới (đổi section) + dừng — caller start() lại khi phù hợp. */
  reset: (initialSeconds?: number) => void;
}

export function useExamTimer(options: UseExamTimerOptions): ExamTimer {
  const {
    direction = 'backward',
    durationSec,
    initialSeconds,
    onTimeUp,
    tickMs = 1000,
  } = options;

  const defaultInitial = direction === 'backward' ? Math.max(durationSec, 0) : 0;
  const [seconds, setSeconds] = useState(initialSeconds ?? defaultInitial);
  const [running, setRunning] = useState(false);
  const [timeUp, setTimeUp] = useState(false);

  // Base seconds tại thời điểm (re)start + timestamp anchor — tick tính từ
  // Date.now() nên không phụ thuộc interval bị throttle (tab nền).
  const baseSecondsRef = useRef(initialSeconds ?? defaultInitial);
  const startedAtRef = useRef<number | null>(null);
  // onTimeUp unstable qua render của caller — giữ ref để effect interval không
  // bị dựng lại (đổi callback giữa chừng không reset nhịp).
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;
  const firedRef = useRef(false);

  const computeSeconds = useCallback((): number => {
    const base = baseSecondsRef.current;
    const anchor = startedAtRef.current;
    if (anchor === null) return base;
    const elapsed = Math.max((Date.now() - anchor) / 1000, 0);
    if (direction === 'backward') return Math.max(base - elapsed, 0);
    return Math.min(base + elapsed, Math.max(durationSec, 0));
  }, [direction, durationSec]);

  const stop = useCallback(() => {
    baseSecondsRef.current = computeSeconds();
    startedAtRef.current = null;
    setRunning(false);
  }, [computeSeconds]);

  const start = useCallback(() => {
    const limit = Math.max(durationSec, 0);
    const atBound =
      direction === 'backward' ? baseSecondsRef.current <= 0 : baseSecondsRef.current >= limit;
    if (atBound && limit > 0) return; // đã hết giờ — start lại không hồi sinh
    startedAtRef.current = Date.now();
    setRunning(true);
  }, [direction, durationSec]);

  const reset = useCallback(
    (next?: number) => {
      const nextSeconds = Math.max(next ?? defaultInitial, 0);
      baseSecondsRef.current = nextSeconds;
      startedAtRef.current = null;
      firedRef.current = false;
      setTimeUp(false);
      setRunning(false);
      setSeconds(nextSeconds);
    },
    [defaultInitial],
  );

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const next = computeSeconds();
      setSeconds(next);
      const limit = Math.max(durationSec, 0);
      const hit =
        direction === 'backward' ? next <= 0 : limit > 0 && next >= limit;
      if (hit && !firedRef.current) {
        firedRef.current = true;
        setTimeUp(true);
        setRunning(false);
        startedAtRef.current = null;
        onTimeUpRef.current?.();
      }
    }, tickMs);
    return () => window.clearInterval(id);
  }, [running, computeSeconds, direction, durationSec, tickMs]);

  const limit = Math.max(durationSec, 0);
  // doltech ProgressBarCircular dùng %REMAINING cho cả 2 hướng (Reading +
  // Listening TimeLimit đều `(remainTimeInSeconds*1000)/totalDuration`) — vòng
  // tròn đầy lúc bắt đầu và rút dần về 0.
  const progress =
    limit <= 0 ? 0 : direction === 'backward' ? seconds / limit : 1 - seconds / limit;

  return { seconds, progress: Math.min(Math.max(progress, 0), 1), timeUp, running, start, stop, reset };
}
