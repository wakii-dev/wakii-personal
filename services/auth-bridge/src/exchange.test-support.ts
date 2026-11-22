// exchange.test-support.ts — InMemoryExchangeStore + fake verifier cho unit
// test (mirror auth-svc test-support pattern): cùng interface ExchangeStore,
// semantics thật (unique firebase_uid/email, soft-delete, adopt guard) nhưng
// 0 postgres. KHÔNG vào build (tsconfig excludes *.test-support.ts).
import type {
  AuditEntry,
  ExchangeStore,
  ExchangeUser,
  NewBridgeSessionInput,
} from './exchange.js';

export class InMemoryExchangeStore implements ExchangeStore {
  readonly users = new Map<string, ExchangeUser & { firebaseUid: string | null; roles: string[] }>();
  readonly sessions: NewBridgeSessionInput[] = [];
  readonly audit: AuditEntry[] = [];
  /** hook test cài để mô phỏng lỗi DB (unique race) ở insertSsoUser */
  insertSsoUserError: Error | null = null;

  async findUserByFirebaseUid(uid: string): Promise<ExchangeUser | null> {
    for (const u of this.users.values()) {
      if (u.firebaseUid === uid) return { id: u.id, email: u.email, displayName: u.displayName, deleted: u.deleted };
    }
    return null;
  }

  async findUserByEmail(email: string): Promise<ExchangeUser | null> {
    const e = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === e) return { id: u.id, email: u.email, displayName: u.displayName, deleted: u.deleted };
    }
    return null;
  }

  async adoptFirebaseUid(userId: string, uid: string): Promise<boolean> {
    const u = this.users.get(userId);
    if (!u || u.firebaseUid !== null) return false; // guard IS NULL — không clobber
    u.firebaseUid = uid;
    return true;
  }

  async insertSsoUser(input: {
    id: string;
    email: string;
    displayName: string;
    firebaseUid: string;
    emailVerified: boolean;
  }): Promise<ExchangeUser> {
    if (this.insertSsoUserError) throw this.insertSsoUserError;
    for (const u of this.users.values()) {
      if (u.email === input.email || u.firebaseUid === input.firebaseUid) {
        throw new Error('duplicate key value violates unique constraint'); // 23505
      }
    }
    this.users.set(input.id, {
      id: input.id,
      email: input.email,
      displayName: input.displayName,
      firebaseUid: input.firebaseUid,
      deleted: false,
      roles: ['user'], // users.roles default '{"user"}'
    });
    return { id: input.id, email: input.email, displayName: input.displayName, deleted: false };
  }

  async insertRole(userId: string, role: string): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    u.roles = u.roles.includes(role) ? u.roles : [...u.roles, role]; // ON CONFLICT DO NOTHING
  }

  // mirror DrizzleExchangeStore: roles table rỗng → fallback users.roles
  async getRoles(userId: string): Promise<string[]> {
    const u = this.users.get(userId);
    return u ? [...u.roles].sort() : [];
  }

  async insertSession(input: NewBridgeSessionInput): Promise<void> {
    this.sessions.push(input);
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.audit.push(entry);
  }
}

/** Verifier giả — trả principal cài sẵn hoặc throw (invalid token). */
export function fakeVerifier(principal: Record<string, unknown> | Error) {
  return async () => {
    if (principal instanceof Error) throw principal;
    return {
      uid: principal.uid as string,
      email: (principal.email as string | null) ?? null,
      displayName: (principal.name as string | null) ?? null,
      emailVerified: principal.email_verified === true,
    };
  };
}
