// sessions.drizzle.integration.test.ts — surface S2 (§15 T1) CHẠY TRÊN POSTGRES
// THẬT: migration 001_auth.sql đúng target state + DrizzleSessionStore CAS
// atomic (rotate concurrent ĐÚNG 1 thắng) + audit_events row thật.
// Gate env AUTH_SVC_TEST_DATABASE_URL (như repo.drizzle.integration.test.ts) —
// thiếu = skip (unit suite vẫn xanh không DB). Khuyến nghị chạy trên DB
// THROWAWAY (xóa sạch ở afterAll; xem docs/runbooks/s2-auth-rehearsal.md).
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { describe, expect, it, afterAll, beforeAll } from 'vitest';
import { closeDb, createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { migrationsFolders } from './app.js';
import { DrizzleSessionStore } from './sessions.drizzle.js';
import { hashPasswordScrypt } from './scrypt.js';
import { auditEvents, sessions, userRoles, users } from './db/schema.js';

const TEST_URL = process.env.AUTH_SVC_TEST_DATABASE_URL ?? '';
const d = TEST_URL ? describe : describe.skip;

d('DrizzleSessionStore — postgres thật (§15 T1: migration 001 + rotation CAS + audit)', () => {
  const { pool, db } = createDb(TEST_URL);
  const store = new DrizzleSessionStore(db);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    await runMigrations(db, migrationsFolders());
  });

  afterAll(async () => {
    // dọn row test — user delete cascade sessions + roles; audit để lại (append-only)
    for (const id of createdUserIds) {
      await db.delete(users).where(eq(users.id, id));
    }
    await closeDb({ pool, db });
  });

  async function seedUser(email: string, tableRoles: string[], arrayRoles: string[]): Promise<string> {
    const id = randomUUID();
    createdUserIds.push(id);
    await db.insert(users).values({
      id,
      email,
      displayName: 'IT ' + email,
      roles: arrayRoles,
      passwordHash: await hashPasswordScrypt('it-pass-1'),
      firebaseUid: `it-${id}`,
    });
    for (const role of tableRoles) {
      await db.insert(userRoles).values({ userId: id, role });
    }
    return id;
  }

  it('migration 001: users có cột S2 (firebase_uid/email_verified/locale/deleted_at) + 3 bảng mới', async () => {
    const cols = await db.execute(
      sql`select table_name, column_name from information_schema.columns where table_schema='auth' order by table_name, ordinal_position`,
    );
    const names = cols.rows.map((r) => `${(r as { table_name: string }).table_name}.${(r as { column_name: string }).column_name}`);
    for (const must of [
      'users.firebase_uid', 'users.email_verified', 'users.locale', 'users.deleted_at',
      'sessions.id', 'sessions.user_id', 'sessions.refresh_token_hash', 'sessions.expires_at', 'sessions.revoked_at',
      'roles.user_id', 'roles.role',
      'audit_events.id', 'audit_events.occurred_at', 'audit_events.actor', 'audit_events.action', 'audit_events.after',
    ]) {
      expect(names).toContain(must);
    }
    // password_hash nullable (SSO-only) — information_schema.is_nullable
    const nullable = await db.execute(
      sql`select is_nullable from information_schema.columns where table_schema='auth' and table_name='users' and column_name='password_hash'`,
    );
    expect(nullable.rows[0]?.is_nullable).toBe('YES');
  });

  it('insertSession + getRoles: auth.roles là nguồn sự thật; rỗng → fallback users.roles', async () => {
    const withTable = await seedUser(`it-roles-${randomUUID()}@example.com`, ['teacher'], ['user']);
    const legacy = await seedUser(`it-legacy-${randomUUID()}@example.com`, [], ['admin']);

    await store.insertSession({
      id: randomUUID(),
      userId: withTable,
      tokenHash: `hash-${withTable}`,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const rows = await db.select().from(sessions).where(and(eq(sessions.userId, withTable), eq(sessions.refreshTokenHash, `hash-${withTable}`)));
    expect(rows).toHaveLength(1);

    expect(await store.getRoles(withTable)).toEqual(['teacher']); // bảng thắng
    expect(await store.getRoles(legacy)).toEqual(['admin']); // fallback mảng legacy
  });

  it('rotation: ok → cũ revoked + mới cùng row; expires_at qua khứ KHÔNG thắng CAS', async () => {
    const uid = await seedUser(`it-rot-${randomUUID()}@example.com`, [], ['user']);
    await store.insertSession({ id: randomUUID(), userId: uid, tokenHash: 'expired-h', expiresAt: new Date(Date.now() - 1000) });
    const result = await store.rotateSession('expired-h', {
      id: randomUUID(),
      tokenHash: 'next-h',
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    });
    expect(result).toEqual({ status: 'reuse', userId: uid }); // TTL enforce tại CAS
    const all = await db.select().from(sessions).where(eq(sessions.userId, uid));
    expect(all).toHaveLength(1);
    expect(all[0].revokedAt).not.toBeNull();
  });

  it('REUSE trên postgres → revoke-all + concurrent rotate ĐÚNG 1 thắng CAS (atomic)', async () => {
    const uid = await seedUser(`it-race-${randomUUID()}@example.com`, [], ['user']);
    await store.insertSession({ id: randomUUID(), userId: uid, tokenHash: 'race-h', expiresAt: new Date(Date.now() + 3600_000) });

    const mkNext = () => ({ id: randomUUID(), tokenHash: `next-${randomUUID()}`, expiresAt: new Date(Date.now() + 3600_000) });
    const [a, b] = await Promise.all([
      store.rotateSession('race-h', mkNext()),
      store.rotateSession('race-h', mkNext()),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual(['ok', 'reuse']); // ĐÚNG 1 thắng — CAS atomic trong tx

    // strict: winner đã revoke-old rồi… thua CAS = reuse → revoke-all → 0 live
    const live = await db.select().from(sessions).where(and(eq(sessions.userId, uid), sql`revoked_at is null`));
    expect(live).toHaveLength(0);
  });

  it('logout idempotent (0 rows lần 2) + appendAudit ghi row audit_events thật', async () => {
    const uid = await seedUser(`it-lo-${randomUUID()}@example.com`, [], ['user']);
    await store.insertSession({ id: randomUUID(), userId: uid, tokenHash: 'lo-h', expiresAt: new Date(Date.now() + 3600_000) });
    await store.revokeByTokenHash('lo-h');
    await store.revokeByTokenHash('lo-h'); // no-op
    const live = await db.select().from(sessions).where(and(eq(sessions.userId, uid), sql`revoked_at is null`));
    expect(live).toHaveLength(0);

    await store.appendAudit({ actor: 'it@test', action: 'login', target: uid });
    const audit = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.action, 'login'), eq(auditEvents.target, uid)));
    expect(audit.length).toBeGreaterThanOrEqual(1);
    expect(audit[0].occurredAt).toBeInstanceOf(Date);
  });
});
