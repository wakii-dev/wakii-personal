// store.drizzle.integration.test.ts — DrizzleExchangeStore CHẠY TRÊN POSTGRES
// THẬT: unique firebase_uid/email (23505), adopt CAS guard firebase_uid IS NULL,
// roles fallback users.roles, insert session + audit thật. KHÔNG migration —
// DB test phải đã migrate schema auth (boot auth-svc 1 lần, hoặc CI job
// services-auth-svc chạy trước; xem README §Integration). Gate env
// AUTH_BRIDGE_TEST_DATABASE_URL — thiếu = skip (unit suite vẫn xanh không DB).
// Khuyến nghị chạy trên DB THROWAWAY (row test xoá ở afterAll).
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb } from './db/client.js';
import { DrizzleExchangeStore } from './store.drizzle.js';
import { users } from './db/schema.js';
import { placeholderEmail } from './exchange.js';

const TEST_URL = process.env.AUTH_BRIDGE_TEST_DATABASE_URL ?? '';
const d = TEST_URL ? describe : describe.skip;

d('DrizzleExchangeStore — postgres thật (§15 T3: find-or-create + adopt + audit)', () => {
  const { pool, db } = createDb(TEST_URL);
  const store = new DrizzleExchangeStore(db);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    // smoke: schema auth phải reachable (auth-svc đã migrate)
    await db.execute(sql`select 1 from auth.users limit 1`);
  });

  afterAll(async () => {
    // user delete cascade sessions + roles; audit_events append-only để lại
    for (const id of createdUserIds) {
      await db.delete(users).where(eq(users.id, id));
    }
    await closeDb({ pool, db });
  });

  it('insertSsoUser → user SSO-only (password_hash NULL) + tìm lại theo firebase_uid', async () => {
    const uid = `it-${randomUUID()}`;
    const created = await store.insertSsoUser({
      id: randomUUID(),
      email: placeholderEmail(uid),
      displayName: uid,
      firebaseUid: uid,
      emailVerified: false,
    });
    createdUserIds.push(created.id);

    const found = await store.findUserByFirebaseUid(uid);
    expect(found?.id).toBe(created.id);
    expect(found?.deleted).toBe(false);

    const raw = await db.execute(sql`select password_hash from auth.users where id = ${created.id}`);
    expect(raw.rows[0]?.password_hash).toBeNull();
  });

  it('unique firebase_uid: insert trùng → 23505; adopt CAS guard firebase_uid IS NULL', async () => {
    const uid = `it-${randomUUID()}`;
    const first = await store.insertSsoUser({
      id: randomUUID(),
      email: placeholderEmail(uid),
      displayName: uid,
      firebaseUid: uid,
      emailVerified: false,
    });
    createdUserIds.push(first.id);

    await expect(
      store.insertSsoUser({
        id: randomUUID(),
        email: `other-${uid}`,
        displayName: 'x',
        firebaseUid: uid,
        emailVerified: false,
      }),
    ).rejects.toThrow(/duplicate key|unique constraint/i);

    // user auth-real chưa có firebase_uid → adopt ok; adopt lần nữa bằng uid khác → false (đã binding)
    const legacyId = randomUUID();
    createdUserIds.push(legacyId);
    await db.insert(users).values({
      id: legacyId,
      email: `legacy-${uid}`,
      displayName: 'Legacy',
      roles: ['user'],
      passwordHash: null,
    });
    expect(await store.adoptFirebaseUid(legacyId, `${uid}-2`)).toBe(true);
    expect(await store.adoptFirebaseUid(legacyId, `${uid}-3`)).toBe(false);
  });

  it('getRoles: auth.roles là nguồn sự thật; user không có row roles → fallback users.roles', async () => {
    const uid = `it-${randomUUID()}`;
    const created = await store.insertSsoUser({
      id: randomUUID(),
      email: placeholderEmail(uid),
      displayName: uid,
      firebaseUid: uid,
      emailVerified: false,
    });
    createdUserIds.push(created.id);

    expect(await store.getRoles(created.id)).toEqual(['user']); // từ insertRole sau khi exchange mount

    // user legacy không có row auth.roles → fallback mảng users.roles
    const legacyId = randomUUID();
    createdUserIds.push(legacyId);
    await db.insert(users).values({
      id: legacyId,
      email: `legacy-roles-${uid}`,
      displayName: 'Legacy Roles',
      roles: ['teacher'],
      passwordHash: null,
    });
    expect(await store.getRoles(legacyId)).toEqual(['teacher']);
  });

  it('insertSession + appendAudit → row thật trong auth.sessions / auth.audit_events', async () => {
    const uid = `it-${randomUUID()}`;
    const created = await store.insertSsoUser({
      id: randomUUID(),
      email: placeholderEmail(uid),
      displayName: uid,
      firebaseUid: uid,
      emailVerified: false,
    });
    createdUserIds.push(created.id);

    const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    await store.insertSession({ id: randomUUID(), userId: created.id, tokenHash: `it-${randomUUID()}`, expiresAt: expires });
    await store.appendAudit({ actor: uid, action: 'exchange', target: created.id, after: { roles: ['user'] } });

    const session = await db.execute(sql`select count(*)::int as n from auth.sessions where user_id = ${created.id}`);
    expect(session.rows[0]?.n).toBe(1);
    const audit = await db.execute(sql`select action from auth.audit_events where target = ${created.id} and action = 'exchange'`);
    expect(audit.rows.length).toBe(1);
  });
});
