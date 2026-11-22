// store/memory.ts — InMemoryLockStore: mock mode (REDIS_URL thiếu) + unit tests.
// Đồng ngữ nghĩa Redis PX: hết hạn = stale recovery tự nhả lock (doltech
// now>=endAt → xoá record). now() injectable để test stale không phải đợi TTL.
import {
  lockKey,
  type AcquireOutcome,
  type LockRecord,
  type LockStore,
  type LockUser,
  type ReleaseOutcome,
} from './types.js';

interface Entry {
  user: LockUser;
  startAt: string;
  expiresAtMs: number;
}

export class InMemoryLockStore implements LockStore {
  private locks = new Map<string, Entry>();
  constructor(private now: () => number = () => Date.now()) {}

  async acquire(
    resourceType: string,
    resourceId: string,
    user: LockUser,
    ttlMs: number,
  ): Promise<AcquireOutcome> {
    const key = lockKey(resourceType, resourceId);
    const nowMs = this.now();
    const current = this.locks.get(key);
    if (current && current.expiresAtMs > nowMs) {
      if (current.user.email === user.email) {
        // heartbeat / owner re-acquire — doltech startTrack gọi lại được
        return { status: 'refreshed', lock: this.refresh(key, user, nowMs, ttlMs) };
      }
      return { status: 'locked', holder: this.toRecord(current, nowMs, ttlMs) };
    }
    // lock-free hoặc stale → acquire mới
    return { status: 'acquired', lock: this.refresh(key, user, nowMs, ttlMs) };
  }

  async get(resourceType: string, resourceId: string): Promise<LockRecord | null> {
    const entry = this.locks.get(lockKey(resourceType, resourceId));
    if (!entry || entry.expiresAtMs <= this.now()) return null; // stale → coi như không có
    return this.toRecord(entry, this.now(), 0);
  }

  async release(resourceType: string, resourceId: string, email: string): Promise<ReleaseOutcome> {
    const key = lockKey(resourceType, resourceId);
    const entry = this.locks.get(key);
    if (!entry || entry.expiresAtMs <= this.now()) return { released: false }; // idempotent (doltech endTrack xoá null)
    if (entry.user.email !== email) return { locked: true, holder: this.toRecord(entry, this.now(), 0) };
    this.locks.delete(key);
    return { released: true };
  }

  async ready(): Promise<void> {}

  async close(): Promise<void> {
    this.locks.clear();
  }

  private refresh(key: string, user: LockUser, nowMs: number, ttlMs: number): LockRecord {
    // heartbeat giữ nguyên identity + startAt gốc (khớp Redis Lua chỉ PEXPIRE —
    // doltech UI đọc name từ record đầu phiên)
    const prev = this.locks.get(key);
    const owner = prev && prev.user.email === user.email;
    const startAt = owner ? prev!.startAt : new Date(nowMs).toISOString();
    const entry: Entry = { user: owner ? prev!.user : user, startAt, expiresAtMs: nowMs + ttlMs };
    this.locks.set(key, entry);
    return {
      user: entry.user,
      startAt,
      endAt: new Date(nowMs + ttlMs).toISOString(),
      ttlSeconds: Math.ceil(ttlMs / 1000),
    };
  }

  private toRecord(entry: Entry, nowMs: number, ttlMs: number): LockRecord {
    const ttlSeconds =
      ttlMs > 0 ? Math.ceil(ttlMs / 1000) : Math.max(0, Math.ceil((entry.expiresAtMs - nowMs) / 1000));
    return {
      user: entry.user,
      startAt: entry.startAt,
      endAt: new Date(entry.expiresAtMs).toISOString(),
      ttlSeconds,
    };
  }
}
