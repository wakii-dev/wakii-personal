// sessions.drizzle.ts — DrizzleSessionStore: postgres thật cho surface S2
// (master plan §15 T1). ĐIỂM NÓNG = rotateSession — CAS atomic TRONG 1
// TRANSACTION (mirror repo.drizzle.ts / token-contract §3): UPDATE revoke-old
// thắng → INSERT session mới CÙNG tx; thua 0 rows → reuse-detect revoke-all
// user rồi COMMIT (revoke-all phải giữ lại); token lạ → không đụng gì.
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { auditEvents, sessions, userRoles, users } from './db/schema.js';
import type {
  AuditEntry,
  NewSessionInput,
  SessionRotateResult,
  SessionStore,
  SessionUser,
  SessionUserWithHash,
} from './sessions.js';

export class DrizzleSessionStore implements SessionStore {
  constructor(private readonly db: NodePgDatabase) {}

  async findUserByEmail(email: string): Promise<SessionUserWithHash | null> {
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        roles: users.roles,
        passwordHash: sql<string | null>`password_hash`,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    const u = rows[0];
    if (!u || u.deletedAt) return null; // soft-delete → coi như không tồn tại
    return { id: u.id, email: u.email, displayName: u.displayName, roles: [...u.roles], passwordHash: u.passwordHash };
  }

  async findUserById(id: string): Promise<SessionUser | null> {
    const rows = await this.db
      .select({ id: users.id, email: users.email, displayName: users.displayName, roles: users.roles, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    const u = rows[0];
    if (!u || u.deletedAt) return null;
    return { id: u.id, email: u.email, displayName: u.displayName, roles: [...u.roles] };
  }

  // auth.roles là nguồn sự thật S2; table rỗng → fallback mảng users.roles
  // (user legacy của epic auth-real không có row trong bảng roles).
  async getRoles(userId: string): Promise<string[]> {
    const rows = await this.db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
    if (rows.length > 0) return rows.map((r) => r.role).sort();
    const legacy = await this.db.select({ roles: users.roles }).from(users).where(eq(users.id, userId)).limit(1);
    return legacy[0] ? [...legacy[0].roles] : [];
  }

  async insertSession(input: NewSessionInput): Promise<void> {
    await this.db.insert(sessions).values({
      id: input.id,
      userId: input.userId,
      refreshTokenHash: input.tokenHash, // interface dùng tokenHash — cột DB là refresh_token_hash
      expiresAt: input.expiresAt,
    });
  }

  async rotateSession(oldTokenHash: string, next: Omit<NewSessionInput, 'userId'>): Promise<SessionRotateResult> {
    return this.db.transaction(async (tx): Promise<SessionRotateResult> => {
      const found = await tx
        .select({ id: sessions.id, userId: sessions.userId })
        .from(sessions)
        .where(eq(sessions.refreshTokenHash, oldTokenHash))
        .limit(1);
      const old = found[0];
      if (!old) return { status: 'unknown' }; // token lạ — không biết user, không revoke gì

      const cas = await tx
        .update(sessions)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            eq(sessions.id, old.id),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, sql`now()`), // TTL 30d enforce tại CAS — hết hạn không thắng
          ),
        )
        .returning({ id: sessions.id });

      if (cas.length === 0) {
        // reuse-detect strict — revoke TẤT CẢ session của user (token-contract §3)
        await tx
          .update(sessions)
          .set({ revokedAt: sql`now()` })
          .where(and(eq(sessions.userId, old.userId), isNull(sessions.revokedAt)));
        return { status: 'reuse', userId: old.userId }; // route cần userId cho audit
      }

      await tx.insert(sessions).values({
        id: next.id,
        userId: old.userId,
        refreshTokenHash: next.tokenHash, // cùng tx với CAS — atomic
        expiresAt: next.expiresAt,
      });
      return { status: 'ok', userId: old.userId };
    });
  }

  async revokeByTokenHash(tokenHash: string): Promise<void> {
    // Idempotent: lạ/đã revoke = 0 rows — logout vẫn 204, không leak tồn tại
    await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.refreshTokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    await this.db.insert(auditEvents).values({
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      before: (entry.before ?? null) as never,
      after: (entry.after ?? null) as never,
    });
  }
}
