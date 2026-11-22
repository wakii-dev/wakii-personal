// store/types.ts — LockStore port + luật doltech port (types dùng chung).
// Nguồn 1:1: doltech libs/ui/src/lib/collaboration/useUserResourceCollaborationTracking.tsx
//   record = {user:{name,email,picture}, startAt, endAt=now+TIMEOUT_SECONDS(30s)}
//   ableToEdit = record nil HOẶC record.user.email === email mình
//   stale = now >= endAt → xoá (wakii: TTL expiry tự xoá — cùng ngữ nghĩa)
export interface LockUser {
  sub: string;
  email: string;
  name: string;
}

export interface LockRecord {
  user: LockUser;
  startAt: string; // ISO — doltech startAt
  endAt: string; // ISO — doltech endAt = startAt + TTL
  ttlSeconds: number; // TTL còn lại
}

export type AcquireOutcome =
  | { status: 'acquired'; lock: LockRecord } // lock-free → mình giữ
  | { status: 'refreshed'; lock: LockRecord } // owner re-acquire/heartbeat → gia hạn
  | { status: 'locked'; holder: LockRecord }; // người khác giữ → doltech ableToEdit=false

export type ReleaseOutcome = { released: boolean } | { locked: true; holder: LockRecord };

export interface LockStore {
  acquire(
    resourceType: string,
    resourceId: string,
    user: LockUser,
    ttlMs: number,
  ): Promise<AcquireOutcome>;

  get(resourceType: string, resourceId: string): Promise<LockRecord | null>;

  release(resourceType: string, resourceId: string, email: string): Promise<ReleaseOutcome>;

  /** readyz (conventions/02 rule 2): redis = PING; in-memory = luôn sẵn sàng. */
  ready(): Promise<void>;

  close(): Promise<void>;
}

/** KeyRedis/content — doltech path /user-resource-tracking/{resourceType}/{resourceId}. */
export function lockKey(resourceType: string, resourceId: string): string {
  return `user-resource-tracking:${resourceType}:${resourceId}`;
}
