// memory.test.ts — luật doltech edit-locking trên InMemoryLockStore.
// Đồng bộ DoD HOI-103: hai user cùng resource → một bên bị khoá đúng luật;
// stale recovery qua fake clock (không đợi TTL thật).
import { describe, expect, it } from 'vitest';
import { InMemoryLockStore } from './memory.js';

const ALICE = { sub: 'u-alice', email: 'alice@demo.local', name: 'Alice' };
const BOB = { sub: 'u-bob', email: 'bob@demo.local', name: 'Bob' };
const TTL_MS = 30_000; // doltech TIMEOUT_SECONDS=30

describe('InMemoryLockStore — doltech edit-locking law', () => {
  it('hai user cùng resource → một bên acquired, một bên locked (DoD #1)', async () => {
    const store = new InMemoryLockStore();
    const alice = await store.acquire('assignment', 'a1', ALICE, TTL_MS);
    expect(alice.status).toBe('acquired');

    const bob = await store.acquire('assignment', 'a1', BOB, TTL_MS);
    expect(bob.status).toBe('locked');
    if (bob.status === 'locked') {
      expect(bob.holder.user.email).toBe('alice@demo.local'); // holder info cho UI
    }
  });

  it('resource khác thì không khoá nhau (generic theo cặp type+id)', async () => {
    const store = new InMemoryLockStore();
    await store.acquire('assignment', 'a1', ALICE, TTL_MS);
    const bob = await store.acquire('assignment', 'a2', BOB, TTL_MS);
    expect(bob.status).toBe('acquired');
  });

  it('owner re-acquire = refreshed (doltech startTrack gọi lại được)', async () => {
    const store = new InMemoryLockStore();
    await store.acquire('ticket', 't1', ALICE, TTL_MS);
    const again = await store.acquire('ticket', 't1', ALICE, TTL_MS);
    expect(again.status).toBe('refreshed');
  });

  it('heartbeat giữ startAt gốc nhưng đẩy endAt (TTL reset)', async () => {
    let clock = 1_000_000;
    const store = new InMemoryLockStore(() => clock);
    const first = await store.acquire('ticket', 't1', ALICE, TTL_MS);
    clock += 15_000; // doltech INTERVAL_SECONDS=15 heartbeat
    const beat = await store.acquire('ticket', 't1', ALICE, TTL_MS);
    expect(beat.status).toBe('refreshed');
    expect(beat.lock.startAt).toBe(first.lock.startAt); // mốc gốc giữ nguyên
    expect(beat.lock.endAt).toBe(new Date(clock + TTL_MS).toISOString()); // endAt = now+30s mới
  });

  it('stale recovery: hết TTL → lock coi như không tồn tại, user khác acquire được (DoD stale)', async () => {
    let clock = 1_000_000;
    const store = new InMemoryLockStore(() => clock);
    await store.acquire('checklist', 'c1', ALICE, TTL_MS);
    clock += 30_000; // đúng TTL — doltech: diff >= 0 → xoá
    expect(await store.get('checklist', 'c1')).toBeNull(); // on-read stale = free
    const bob = await store.acquire('checklist', 'c1', BOB, TTL_MS);
    expect(bob.status).toBe('acquired');
  });

  it('release chỉ owner xoá được; người khác giữ nguyên lock', async () => {
    const store = new InMemoryLockStore();
    await store.acquire('assignment', 'a1', ALICE, TTL_MS);
    const bobRelease = await store.release('assignment', 'a1', BOB.email);
    expect(bobRelease).toEqual({ locked: true, holder: expect.any(Object) });
    expect(await store.get('assignment', 'a1')).not.toBeNull(); // lock còn

    const aliceRelease = await store.release('assignment', 'a1', ALICE.email);
    expect(aliceRelease).toEqual({ released: true });
    expect(await store.get('assignment', 'a1')).toBeNull();
  });

  it('release khi không có lock = idempotent released:false (doltech endTrack ghi null)', async () => {
    const store = new InMemoryLockStore();
    expect(await store.release('assignment', 'none', ALICE.email)).toEqual({ released: false });
  });
});
