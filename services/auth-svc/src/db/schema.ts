// schema.ts — drizzle definition của schema `auth` (epic VU-59 — auth-svc owns
// schema riêng, spec §Kiến trúc). users (seed từ contracts/auth/users.json GIỮ
// UUID) + refresh_tokens (opaque rotation CAS — token-contract.md §2–3) thuộc
// epic auth-real; sessions/roles/audit_events + cột S2 trên users thuộc Slice 2
// identity (master plan §15 T1 — migration 001_auth.sql).
// KHÔNG có canonical DDL trong contracts/db (schema này thuộc auth-svc, khác
// tasks-schema.sql của node-svc) — cấu trúc định nghĩa tại đây + migrations.
import { sql } from 'drizzle-orm';
import { bigserial, boolean, index, jsonb, pgSchema, primaryKey, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

export const authSchema = pgSchema('auth');

export const users = authSchema.table('users', {
  id: uuid('id').primaryKey(), // seeded users giữ nguyên UUID fixture users.json
  // lowercase-normalized ở tầng route TRƯỚC lưu/lookup — unique chặn race 409
  email: varchar('email', { length: 255 }).notNull(),
  displayName: text('display_name').notNull(),
  // roles: nguồn sự thật khi sign JWT v2 — mirror token claims (token-contract §1);
  // S2 (§15 T1) nguồn sự thật vai mới = bảng auth.roles (userRoles dưới đây)
  roles: text('roles').array().notNull().default(sql`'{"user"}'::text[]`),
  passwordHash: text('password_hash').notNull(), // argon2id (auth-real) HOẶC composite scrypt (migrated) — KHÔNG bao giờ ra response.
  // ⚠️ def giữ notNull (auth-real register luôn set) dù migration 001 DROP NOT
  // NULL (SSO-only user) — SessionUserWithHash mới xử lý null ở tầng S2.
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  // ---- Slice 2 identity (§15 T1) — cột thêm bởi 001_auth.sql ----
  firebaseUid: text('firebase_uid'), // join key với Firebase trong transition
  emailVerified: boolean('email_verified').notNull().default(false),
  locale: text('locale').notNull().default('vi'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }), // soft-delete
}, (t) => [
  uniqueIndex('users_email_unique').on(t.email),
  uniqueIndex('users_firebase_uid_unique').on(t.firebaseUid),
]);

export const refreshTokens = authSchema.table('refresh_tokens', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // sha256 hex của raw token — lookup key + CAS target; DB KHÔNG có raw
  tokenHash: varchar('token_hash', { length: 64 }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), // now + 7d
  revokedAt: timestamp('revoked_at', { withTimezone: true }), // NULL = còn sống
  replacedBy: uuid('replaced_by'), // rotation: trỏ id token mới (không FK — token mới có thể đã bị purge)
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('refresh_tokens_token_hash_unique').on(t.tokenHash),
  index('idx_refresh_tokens_user_id').on(t.userId),
]);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type NewRefreshTokenRow = typeof refreshTokens.$inferInsert;

// ---------------------------------------------------------------------------
// Slice 2 identity (master plan §15 T1) — bảng mới bởi 001_auth.sql
// ---------------------------------------------------------------------------

/** Session refresh S2 — TTL 30d, sha256 at rest, rotation revoke-old (§15 T1 Step 3). */
export const sessions = authSchema.table('sessions', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  refreshTokenHash: text('refresh_token_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }), // NULL = còn sống
}, (t) => [
  uniqueIndex('sessions_refresh_token_hash_unique').on(t.refreshTokenHash),
  index('idx_sessions_user_id').on(t.userId),
]);

/** Vai S2 — nguồn sự thật mới cho claims `roles[]` (fallback users.roles legacy). */
export const userRoles = authSchema.table('roles', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.role] })]);

/** Audit evidence-grade (§3.9) — MỌI login/refresh/fail ghi 1 row; KHÔNG vào Loki. */
export const auditEvents = authSchema.table('audit_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  actor: text('actor'),
  action: text('action').notNull(),
  target: text('target'),
  before: jsonb('before'),
  after: jsonb('after'),
});

export type SessionS2Row = typeof sessions.$inferSelect;
export type NewSessionS2Row = typeof sessions.$inferInsert;
