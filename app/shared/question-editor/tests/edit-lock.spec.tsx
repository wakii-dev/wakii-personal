// Edit-conflict lock — semantics useSingleUserResourceCollaborationTracking
// (S3a-T3 Step 2): acquire khi mở; người 2 → held-by-other ("đang được sửa
// bởi X"); heartbeat giữ; unmount → release; heartbeat nói held:false → lost.
// Timers THẬT với chu kỳ ngắn (10–20ms) — fake timers xung đột waitFor RTL.
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useEditConflictLock, type EditLockApi, type LockHolder } from '../src/edit-lock';

type Mocks = {
  acquireLock: ReturnType<typeof vi.fn>;
  heartbeatLock: ReturnType<typeof vi.fn>;
  releaseLock: ReturnType<typeof vi.fn>;
};

function makeApi(over: Partial<EditLockApi> = {}): EditLockApi & Mocks {
  const base: Mocks = {
    acquireLock: vi.fn(async (): Promise<{ acquired: boolean; holder?: LockHolder }> => ({
      acquired: true,
    })),
    heartbeatLock: vi.fn(async (): Promise<{ held: boolean; holder?: LockHolder }> => ({
      held: true,
    })),
    releaseLock: vi.fn(async (): Promise<void> => undefined),
  };
  return { ...base, ...over } as EditLockApi & Mocks;
}

describe('useEditConflictLock', () => {
  it('acquire thành công → status acquired; heartbeat giữ; unmount → release 1 lần', async () => {
    const api = makeApi();
    const { result, unmount } = renderHook(() =>
      useEditConflictLock({ api, resourceId: 'sec-1', userId: 'u1', heartbeatMs: 20 }),
    );
    await waitFor(() => expect(result.current.status).toBe('acquired'));
    expect(api.acquireLock).toHaveBeenCalledWith('sec-1', 'u1');
    await waitFor(() => expect(api.heartbeatLock).toHaveBeenCalled());
    unmount();
    expect(api.releaseLock).toHaveBeenCalledTimes(1);
    expect(api.releaseLock).toHaveBeenCalledWith('sec-1', 'u1');
  });

  it('người 2 mở → held-by-other + holder (đang được sửa bởi X), KHÔNG heartbeat, KHÔNG release khi unmount', async () => {
    const api = makeApi({
      acquireLock: vi.fn(async () => ({
        acquired: false,
        holder: { userId: 'other-1', displayName: 'Lan', since: '2026-10-31T00:00:00Z' },
      })),
    });
    const { result, unmount } = renderHook(() =>
      useEditConflictLock({ api, resourceId: 'sec-1', userId: 'u2', heartbeatMs: 20 }),
    );
    await waitFor(() => expect(result.current.status).toBe('held-by-other'));
    expect(result.current.holder?.displayName).toBe('Lan');
    await new Promise((r) => setTimeout(r, 60));
    expect(api.heartbeatLock).not.toHaveBeenCalled();
    unmount();
    expect(api.releaseLock).not.toHaveBeenCalled();
  });

  it('heartbeat báo held:false → status lost + onLost (lock stale bị steal)', async () => {
    const onLost = vi.fn();
    // heartbeat đầu giữ bình thường, heartbeat kế tiếp mất lock — tránh race
    // waitFor (poll 50ms) nhìn thấy 'lost' trước khi kịp thấy 'acquired'.
    let calls = 0;
    const api = makeApi({
      heartbeatLock: vi.fn(async () => {
        calls += 1;
        return calls === 1
          ? { held: true }
          : { held: false, holder: { userId: 'thief', since: 'now' } };
      }),
    });
    const { result } = renderHook(() =>
      // heartbeatMs 200 — waitFor poll 50ms kịp thấy 'acquired' trước 'lost'
      useEditConflictLock({ api, resourceId: 'sec-1', userId: 'u1', heartbeatMs: 200, onLost }),
    );
    await waitFor(() => expect(result.current.status).toBe('acquired'));
    await waitFor(() => expect(result.current.status).toBe('lost'));
    expect(onLost).toHaveBeenCalledWith(expect.objectContaining({ userId: 'thief' }));
  });

  it('acquire lỗi network → status error (không treo acquiring)', async () => {
    const api = makeApi({ acquireLock: vi.fn(async () => { throw new Error('net'); }) });
    const { result } = renderHook(() =>
      useEditConflictLock({ api, resourceId: 'sec-1', userId: 'u1', heartbeatMs: 20 }),
    );
    await waitFor(() => expect(result.current.status).toBe('error'));
  });

  it('enabled=false → idle, không acquire', async () => {
    const api = makeApi();
    const { result } = renderHook(() =>
      useEditConflictLock({ api, resourceId: 'sec-1', userId: 'u1', enabled: false }),
    );
    expect(result.current.status).toBe('idle');
    expect(api.acquireLock).not.toHaveBeenCalled();
  });
});
