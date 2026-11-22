// schema.ts — drizzle definition CHỈ 4 bảng auth-bridge đụng (schema `auth`
// thuộc auth-svc — bridge KHÔNG DDL, không migration; định nghĩa mirror
// services/auth-svc/src/db/schema.ts + migration 001_auth.sql).
// Khác auth-svc: passwordHash NULLABLE ở tầng type — DB thật sau 001 đã
// DROP NOT NULL (SSO-only user của bridge sinh ra đúng ở trạng thái đó).
import { sql } from 'drizzle-orm';
import { bigserial, boolean, index, jsonb, pgSchema, primaryKey, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

export const authSchema = pgSchema('auth');

export const users = authSchema.table('users', {
  id: uuid('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull(),
  displayName: text('display_name').notNull(),
  roles: text('roles').array().notNull().default(sql`'{"user"}'::text[]`),
  // nullable = user SSO-only (bridge tạo khi legacy app đổi token lần đầu,
  // không có password nào verify được — login password bị chặn ở auth-svc).
  passwordHash: text('password_hash'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  firebaseUid: text('firebase_uid'),
  emailVerified: boolean('email_verified').notNull().default(false),
  locale: text('locale').notNull().default('vi'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('users_email_unique').on(t.email),
  uniqueIndex('users_firebase_uid_unique').on(t.firebaseUid),
]);

export const sessions = authSchema.table('sessions', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  refreshTokenHash: text('refresh_token_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('sessions_refresh_token_hash_unique').on(t.refreshTokenHash),
  index('idx_sessions_user_id').on(t.userId),
]);

export const userRoles = authSchema.table('roles', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.role] })]);

export const auditEvents = authSchema.table('audit_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  actor: text('actor'),
  action: text('action').notNull(),
  target: text('target'),
  before: jsonb('before'),
  after: jsonb('after'),
});

export type BridgeUserRow = typeof users.$inferSelect;
export type NewBridgeUserRow = typeof users.$inferInsert;
