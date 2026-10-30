// store.drizzle.ts — DrizzleExchangeStore: postgres thật cho auth-bridge.
// Quyền của role auth_bridge (init script 02-auth-bridge.sh): SELECT/INSERT/
// UPDATE trên bảng auth do auth_svc sở hữu (default privileges) — KHÔNG DDL.
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { auditEvents, sessions, userRoles, users } from './db/schema.js';
import type {
  AuditEntry,
  ExchangeStore,
  ExchangeUser,
  NewBridgeSessionInput,
} from './exchange.js';

type Row = typeof users.$inferSelect;

function toExchangeUser(u: Row): ExchangeUser {
  return { id: u.id, email: u.email, displayName: u.displayName, deleted: u.deletedAt !== null };
}

export class DrizzleExchangeStore implements ExchangeStore {
  constructor(private readonly db: NodePgDatabase) {}

  async findUserByFirebaseUid(uid: string): Promise<ExchangeUser | null> {
    const rows = await this.db.select().from(users).where(eq(users.firebaseUid, uid)).limit(1);
    return rows[0] ? toExchangeUser(rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<ExchangeUser | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ? toExchangeUser(rows[0]) : null;
  }

  async adoptFirebaseUid(userId: string, uid: string): Promise<boolean> {
    // Guard firebase_uid IS NULL: không clobber binding sẵn có (một user một uid)
    const cas = await this.db
      .update(users)
      .set({ firebaseUid: uid })
      .where(sql`${users.id} = ${userId} and ${users.firebaseUid} is null`)
      .returning({ id: users.id });
    return cas.length > 0;
  }

  async insertSsoUser(input: {
    id: string;
    email: string;
    displayName: string;
    firebaseUid: string;
    emailVerified: boolean;
  }): Promise<ExchangeUser> {
    const rows = await this.db
      .insert(users)
      .values({
        id: input.id,
        email: input.email,
        displayName: input.displayName,
        firebaseUid: input.firebaseUid,
        emailVerified: input.emailVerified,
        passwordHash: null, // SSO-only — không có password để verify (001_auth DROP NOT NULL)
      })
      .returning();
    return toExchangeUser(rows[0]);
  }

  async insertRole(userId: string, role: string): Promise<void> {
    await this.db.insert(userRoles).values({ userId, role }).onConflictDoNothing();
  }

  // auth.roles là nguồn sự thật S2; rỗng → fallback mảng users.roles (mirror auth-svc)
  async getRoles(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    if (rows.length > 0) return rows.map((r) => r.role).sort();
    const legacy = await this.db
      .select({ roles: users.roles })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return legacy[0] ? [...legacy[0].roles] : [];
  }

  async insertSession(input: NewBridgeSessionInput): Promise<void> {
    await this.db.insert(sessions).values({
      id: input.id,
      userId: input.userId,
      refreshTokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    });
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    await this.db.insert(auditEvents).values({
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      after: (entry.after ?? null) as never,
    });
  }
}
