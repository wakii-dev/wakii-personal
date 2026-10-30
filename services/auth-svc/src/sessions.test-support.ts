// sessions.test-support.ts — InMemorySessionStore: mirror ĐÚNG semantics của
// DrizzleSessionStore (rotate CAS 1 "tx" + reuse-detect revoke-all + unknown
// không revoke). Chỉ dùng bởi *.test.ts — excluded khỏi build (tsconfig).
// Atomicity THẬT trên postgres chứng minh ở sessions.drizzle.integration.test.ts.
import { randomUUID } from 'node:crypto';
import { sha256Hex } from './auth-crypto.js';
import type { AuditEntry, NewSessionInput, SessionRotateResult, SessionStore, SessionUser, SessionUserWithHash } from './sessions.js';

export interface SessionRow {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface SessionUserRow extends SessionUserWithHash {
  firebaseUid: string | null;
}

export class InMemorySessionStore implements SessionStore {
  users = new Map<string, SessionUserRow>(); // key = id
  roles = new Map<string, Set<string>>(); // user_id → auth.roles rows
  sessionRows: SessionRow[] = [];
  auditLog: AuditEntry[] = [];

  constructor(seed: SessionUserRow[] = []) {
    for (const row of seed) this.users.set(row.id, { ...row });
  }

  seedUser(row: SessionUserRow, authRoles: string[] = []): void {
    this.users.set(row.id, { ...row });
    this.roles.set(row.id, new Set(authRoles));
  }

  rowByToken(rawToken: string): SessionRow | undefined {
    const hash = sha256Hex(rawToken);
    return this.sessionRows.find((r) => r.tokenHash === hash);
  }

  async findUserByEmail(email: string): Promise<SessionUserWithHash | null> {
    const normalized = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === normalized) {
        return { id: u.id, email: u.email, displayName: u.displayName, roles: [...u.roles], passwordHash: u.passwordHash };
      }
    }
    return null;
  }

  async findUserById(id: string): Promise<SessionUser | null> {
    const u = this.users.get(id);
    return u ? { id: u.id, email: u.email, displayName: u.displayName, roles: [...u.roles] } : null;
  }

  // Fallback nằm TRONG store (drizzle impl cùng luật): auth.roles có row → dùng;
  // rỗng → users.roles (mảng legacy của epic auth-real).
  async getRoles(userId: string): Promise<string[]> {
    const fromTable = this.roles.get(userId);
    if (fromTable && fromTable.size > 0) return [...fromTable].sort();
    const u = await this.findUserById(userId);
    return u ? [...u.roles] : [];
  }

  async insertSession(input: NewSessionInput): Promise<void> {
    this.sessionRows.push({ ...input, revokedAt: null, createdAt: new Date() });
  }

  // CAS semantics của DrizzleSessionStore — revoked_at IS NULL AND expires_at >
  // now mới thắng; thua → reuse-detect revoke-all user; lạ → không đụng gì.
  async rotateSession(oldTokenHash: string, next: Omit<NewSessionInput, 'userId'>): Promise<SessionRotateResult> {
    const old = this.sessionRows.find((r) => r.tokenHash === oldTokenHash);
    if (!old) return { status: 'unknown' };
    const now = new Date();
    const wins = old.revokedAt === null && old.expiresAt.getTime() > now.getTime();
    if (!wins) {
      for (const r of this.sessionRows) {
        if (r.userId === old.userId && r.revokedAt === null) r.revokedAt = now;
      }
      return { status: 'reuse', userId: old.userId };
    }
    old.revokedAt = now;
    this.sessionRows.push({ ...next, userId: old.userId, revokedAt: null, createdAt: now });
    return { status: 'ok', userId: old.userId };
  }

  async revokeByTokenHash(tokenHash: string): Promise<void> {
    const row = this.sessionRows.find((r) => r.tokenHash === tokenHash);
    if (row && row.revokedAt === null) row.revokedAt = new Date();
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.auditLog.push({ ...entry });
  }
}

export function newSessionInput(userId: string, rawToken: string, ttlMs: number): Omit<NewSessionInput, 'userId'> & { userId: string } {
  return { id: randomUUID(), userId, tokenHash: sha256Hex(rawToken), expiresAt: new Date(Date.now() + ttlMs) };
}
