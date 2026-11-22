// store/redis.ts — RedisLockStore: Redis thay Firebase Realtime DB của doltech.
// SET NX PX = acquire-all-or-nothing; PX expiry = stale recovery tự nhả
// (doltech: on-read now>=endAt → xoá record). Release + refresh owner-check
// chạy Lua để so-sánh-và-ghi nguyên tử (không race GET→WRITE giữa 2 request).
import { Redis } from 'ioredis';
import {
  lockKey,
  type AcquireOutcome,
  type LockRecord,
  type LockStore,
  type LockUser,
  type ReleaseOutcome,
} from './types.js';

interface Stored {
  sub: string;
  email: string;
  name: string;
  startAt: string;
}

// KEYS[1]=key ARGV[1]=value(json) ARGV[2]=px ARGV[3]=email → refresh nếu owner.
const REFRESH_LUA = `
local v = redis.call('GET', KEYS[1])
if v then
  local s = cjson.decode(v)
  if s.email == ARGV[3] then
    redis.call('PEXPIRE', KEYS[1], ARGV[2])
    return 'refreshed'
  end
  return 'locked'
end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
return 'acquired'`;

// KEYS[1]=key ARGV[1]=email → DEL nếu owner, 'locked' nếu người khác, 'missing' nếu không có/hết hạn.
const RELEASE_LUA = `
local v = redis.call('GET', KEYS[1])
if not v then return 'missing' end
local s = cjson.decode(v)
if s.email ~= ARGV[1] then return 'locked' end
redis.call('DEL', KEYS[1])
return 'released'`;

export class RedisLockStore implements LockStore {
  private redis: Redis;

  constructor(redisUrl: string) {
    // lazyConnect — không chặn boot (conventions/09 rule 1 áp cho deps nói chung;
    // readyz ping thật là nơi phát hiện chết).
    this.redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
  }

  async acquire(
    resourceType: string,
    resourceId: string,
    user: LockUser,
    ttlMs: number,
  ): Promise<AcquireOutcome> {
    const key = lockKey(resourceType, resourceId);
    // startAt chỉ ghi lúc acquire-mới (refresh path của Lua chỉ PEXPIRE — giữ startAt gốc)
    const stored: Stored = {
      sub: user.sub,
      email: user.email,
      name: user.name,
      startAt: new Date().toISOString(),
    };
    const result = (await this.redis.eval(
      REFRESH_LUA,
      1,
      key,
      JSON.stringify(stored),
      String(ttlMs),
      user.email,
    )) as string;
    const lock = await this.readLock(key, ttlMs);
    if (result === 'locked') return { status: 'locked', holder: lock! };
    // startAt gốc: nếu refresh thì lấy từ record cũ — đọc lại sau khi ghi (đủ dùng,
    // heartbeat 15s nên startAt lệch 1 tick không đổi ngữ nghĩa).
    return { status: result === 'refreshed' ? 'refreshed' : 'acquired', lock: lock! };
  }

  async get(resourceType: string, resourceId: string): Promise<LockRecord | null> {
    return this.readLock(lockKey(resourceType, resourceId), 0);
  }

  async release(resourceType: string, resourceId: string, email: string): Promise<ReleaseOutcome> {
    const key = lockKey(resourceType, resourceId);
    const result = (await this.redis.eval(RELEASE_LUA, 1, key, email)) as string;
    if (result === 'locked') {
      const holder = await this.readLock(key, 0);
      return { locked: true, holder: holder! };
    }
    return { released: result === 'released' };
  }

  async ready(): Promise<void> {
    if (this.redis.status !== 'ready') await this.redis.connect();
    const pong = await this.redis.ping();
    if (pong !== 'PONG') throw new Error('redis PING không trả PONG');
  }

  async close(): Promise<void> {
    this.redis.disconnect();
  }

  private async readLock(key: string, ttlMs: number): Promise<LockRecord | null> {
    const raw = await this.redis.get(key);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    const px = await this.redis.pttl(key); // -1 không TTL, -2 không tồn tại
    const ttlSeconds = px > 0 ? Math.ceil(px / 1000) : Math.ceil(ttlMs / 1000);
    return {
      user: { sub: stored.sub, email: stored.email, name: stored.name },
      startAt: stored.startAt,
      endAt: new Date(Date.now() + (px > 0 ? px : ttlMs)).toISOString(),
      ttlSeconds,
    };
  }
}
