// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — edit-conflict lock (S3a-T3 Step 2)
//
// Semantics port của legacy `useSingleUserResourceCollaborationTracking`:
// MỘT user sửa 1 resource tại 1 thời điểm. Editor mở → acquire; người thứ 2
// mở → conflict + "đang được sửa bởi X" (Simulation B step 4) + read-only.
// Giữ lock bằng heartbeat định kỳ; mất heartbeat (đóng tab/网络 rớt) → lock
// stale → người khác acquire được. Unmount/save → release.
// Re-implement trên api MỚI (WizardApi.acquireLock/heartbeatLock/releaseLock)
// — không mang theo code legacy.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';

export interface LockHolder {
  userId: string;
  displayName?: string;
  since: string;
}

export type LockStatus =
  | 'idle'
  | 'acquiring'
  | 'acquired'
  | 'held-by-other'
  | 'lost'
  | 'released'
  | 'error';

export interface EditLockApi {
  acquireLock(resourceId: string, userId: string): Promise<{ acquired: boolean; holder?: LockHolder }>;
  heartbeatLock(resourceId: string, userId: string): Promise<{ held: boolean; holder?: LockHolder }>;
  releaseLock(resourceId: string, userId: string): Promise<void>;
}

export interface EditLockState {
  status: LockStatus;
  /** Người đang giữ lock khi status = held-by-other. */
  holder?: LockHolder;
  /** Thử acquire lại (sau khi người kia nhả / user bấm thử lại). */
  retry: () => void;
}

export interface UseEditConflictLockOptions {
  api: EditLockApi;
  resourceId: string;
  userId: string;
  /** Chu kỳ heartbeat (ms) — mặc định 15s, đồng bộ nhịp autosave Simulation B. */
  heartbeatMs?: number;
  enabled?: boolean;
  onLost?: (holder?: LockHolder) => void;
}

/**
 * Hook sở hữu lock theo vòng đời component:
 *   mount → acquire → (acquired: heartbeat tới khi unmount | held-by-other: dừng)
 *   unmount → release (nếu đang giữ)
 * Heartbeat báo `held:false` → lock đã rơi (stale steal) → status 'lost'.
 */
export function useEditConflictLock(opts: UseEditConflictLockOptions): EditLockState {
  const { api, resourceId, userId, heartbeatMs = 15_000, enabled = true, onLost } = opts;
  const [status, setStatus] = useState<LockStatus>(enabled ? 'acquiring' : 'idle');
  const [holder, setHolder] = useState<LockHolder | undefined>(undefined);
  const holdsRef = useRef(false);
  const disposedRef = useRef(false);
  const attemptRef = useRef(0);

  const acquire = useCallback(async () => {
    const attempt = ++attemptRef.current;
    setStatus('acquiring');
    try {
      const res = await api.acquireLock(resourceId, userId);
      if (disposedRef.current || attempt !== attemptRef.current) return;
      if (res.acquired) {
        holdsRef.current = true;
        setHolder(undefined);
        setStatus('acquired');
      } else {
        holdsRef.current = false;
        setHolder(res.holder);
        setStatus('held-by-other');
      }
    } catch {
      if (disposedRef.current || attempt !== attemptRef.current) return;
      holdsRef.current = false;
      setStatus('error');
    }
  }, [api, resourceId, userId]);

  useEffect(() => {
    disposedRef.current = false;
    if (!enabled) {
      setStatus('idle');
      return;
    }
    void acquire();
    return () => {
      disposedRef.current = true;
      if (holdsRef.current) {
        holdsRef.current = false;
        // fire-and-forget — unmount không chờ network
        void api.releaseLock(resourceId, userId).catch(() => undefined);
      }
    };
  }, [enabled, acquire, api, resourceId, userId]);

  useEffect(() => {
    if (status !== 'acquired' || !enabled) return;
    const timer = setInterval(() => {
      void api
        .heartbeatLock(resourceId, userId)
        .then((res) => {
          if (disposedRef.current) return;
          if (!res.held) {
            holdsRef.current = false;
            setHolder(res.holder);
            setStatus('lost');
            onLost?.(res.holder);
          }
        })
        .catch(() => {
          // heartbeat fail 1 lần không mất lock ngay — server TTL quyết định;
          // heartbeat kế tiếp thành công thì tiếp tục. (legacy semantics)
        });
    }, heartbeatMs);
    return () => clearInterval(timer);
  }, [status, enabled, api, resourceId, userId, heartbeatMs, onLost]);

  return { status, holder, retry: () => void acquire() };
}
