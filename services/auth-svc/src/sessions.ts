// sessions.ts — S2 session surface v1 (master plan §15 Slice 2 Task 1, Step 3):
//   POST /api/auth/v1/login    200 {user, accessToken, refreshToken} | 401
//   POST /api/auth/v1/refresh  200 {accessToken, refreshToken} | 401 (reuse → revoke-all)
//   POST /api/auth/v1/logout   204 idempotent
// KHÁC surface v2 (routes/auth.ts — contract pin, ĐỪNG đụng): access JWT TTL 15m
// `iss=wakii-auth`, refresh TTL 30d, password verify dispatch argon2 (auth-real)
// vs scrypt Firebase-compatible (user migrated), và MỌI login/refresh/fail ghi
// row auth.audit_events (evidence-grade — master plan §3.9, không vào Loki).
// Store inject qua opts → unit test chạy InMemorySessionStore, không cần postgres.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { newRefreshToken, sha256Hex, verifyPassword as verifyArgon2 } from './auth-crypto.js';
import { HttpError } from './routes/auth.js';
import { hashPasswordScrypt, verifyPassword as verifyScrypt } from './scrypt.js';

// iss của surface S2 — dual-issuer transition (§15 T3 gateway chấp nhận cả
// 'firebase' + 'wakii-auth'). KHÔNG liên quan JWT_ISSUER='auth-mock' PINNED
// của v2 (plugins/auth.ts — token-contract §8, đổi là follow-up riêng).
export const WAKII_ISSUER = 'wakii-auth';

// TTL pin theo brief §15 T1 Step 3 (khác v2: 30m access + 7d refresh).
export const S2_ACCESS_TOKEN_TTL = '15m';
export const S2_REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export interface SessionUserWithHash extends SessionUser {
  /** null = user SSO-only / migrated thiếu hash → không login password được */
  passwordHash: string | null;
}

export interface NewSessionInput {
  id: string;
  userId: string;
  tokenHash: string; // sha256 hex — DB không bao giờ chứa raw (như v2 §2)
  expiresAt: Date;
}

export type SessionRotateResult =
  | { status: 'ok'; userId: string }
  | { status: 'reuse'; userId: string } // 0 rows → đã revoke-all user (strict, token-contract §3)
  | { status: 'unknown' };

export interface AuditEntry {
  actor: string | null;
  action: string;
  target: string | null;
  before?: unknown;
  after?: unknown;
}

export interface SessionStore {
  findUserByEmail(email: string): Promise<SessionUserWithHash | null>;
  findUserById(id: string): Promise<SessionUser | null>;
  /** roles từ auth.roles; fallback users.roles (mảng legacy) khi table rỗng. */
  getRoles(userId: string): Promise<string[]>;
  insertSession(input: NewSessionInput): Promise<void>;
  /** CAS rotation 1 tx (mirror repo.drizzle.ts §3) — 'ok' trả userId. */
  rotateSession(oldTokenHash: string, next: Omit<NewSessionInput, 'userId'>): Promise<SessionRotateResult>;
  revokeByTokenHash(tokenHash: string): Promise<void>;
  appendAudit(entry: AuditEntry): Promise<void>;
}

// Dummy verify cho email lạ — timing equalization: 401 không phân biệt email
// tồn tại (scrypt là population chính của S2 — migrated users).
const DUMMY_SCRYPT: string = await hashPasswordScrypt(`dummy-${randomUUID()}`);

/** Dispatch theo định dạng hash: '$argon2*' = auth-real, composite = scrypt migrated. */
export async function verifyStoredPassword(storedHash: string | null, password: string): Promise<boolean> {
  if (!storedHash) return false; // SSO-only — không có gì để verify
  if (storedHash.startsWith('$argon2')) return verifyArgon2(storedHash, password);
  const sep = storedHash.indexOf(':');
  if (sep > 0) {
    return verifyScrypt(password, storedHash.slice(0, sep), storedHash.slice(sep + 1));
  }
  return false; // placeholder/định dạng lạ — không verify được
}

const loginBodySchema = {
  type: 'object',
  required: ['email', 'password'],
  properties: {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 1 },
  },
} as const;

const refreshBodySchema = {
  type: 'object',
  required: ['refreshToken'],
  properties: { refreshToken: { type: 'string', minLength: 1 } },
} as const;

interface Deps {
  store: SessionStore;
  jwtSecret: string;
}

function signAccessToken(sub: string, roles: string[], jwtSecret: string): string {
  return jwt.sign({ sub, roles, iss: WAKII_ISSUER }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: S2_ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'], // '15m' — pin §15 T1 Step 3
  });
}

export function registerSessionRoutes(app: FastifyInstance, deps: Deps): void {
  const { store, jwtSecret } = deps;

  app.post('/login', { schema: { body: loginBodySchema } }, async (request) => {
    const body = request.body as { email: string; password: string };
    const email = body.email.trim().toLowerCase();
    const user = await store.findUserByEmail(email);
    if (!user) {
      // timing equalization — verify THẬT vào dummy scrypt (population chính S2)
      await verifyStoredPassword(DUMMY_SCRYPT, body.password);
      await store.appendAudit({ actor: email, action: 'login_fail', target: null });
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid credentials');
    }
    const passwordOk = await verifyStoredPassword(user.passwordHash, body.password);
    if (!passwordOk) {
      await store.appendAudit({ actor: email, action: 'login_fail', target: null });
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid credentials');
    }
    const roles = await store.getRoles(user.id);
    const refreshToken = newRefreshToken();
    await store.insertSession({
      id: randomUUID(),
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + S2_REFRESH_TTL_MS),
    });
    await store.appendAudit({ actor: email, action: 'login', target: user.id, after: { roles } });
    return {
      user: { id: user.id, email: user.email, displayName: user.displayName, roles },
      accessToken: signAccessToken(user.id, roles, jwtSecret),
      refreshToken,
    };
  });

  app.post('/refresh', { schema: { body: refreshBodySchema } }, async (request) => {
    const { refreshToken } = request.body as { refreshToken: string };
    // Sinh raw token mới TRƯỚC (mirror v2) — repo/store chỉ thấy hash.
    const nextRaw = newRefreshToken();
    const result = await store.rotateSession(sha256Hex(refreshToken), {
      id: randomUUID(),
      tokenHash: sha256Hex(nextRaw),
      expiresAt: new Date(Date.now() + S2_REFRESH_TTL_MS),
    });
    if (result.status === 'unknown') {
      await store.appendAudit({ actor: null, action: 'refresh_fail', target: null });
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
    }
    if (result.status === 'reuse') {
      await store.appendAudit({ actor: result.userId, action: 'refresh_fail', target: result.userId, after: { reason: 'reuse' } });
      throw new HttpError(401, 'UNAUTHORIZED', 'Refresh token reuse detected — all sessions revoked');
    }
    const user = await store.findUserById(result.userId);
    if (!user) {
      await store.appendAudit({ actor: result.userId, action: 'refresh_fail', target: result.userId });
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
    }
    const roles = await store.getRoles(user.id);
    await store.appendAudit({ actor: user.id, action: 'refresh', target: user.id });
    return { accessToken: signAccessToken(user.id, roles, jwtSecret), refreshToken: nextRaw };
  });

  app.post('/logout', { schema: { body: refreshBodySchema } }, async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken: string };
    await store.revokeByTokenHash(sha256Hex(refreshToken));
    await store.appendAudit({ actor: null, action: 'logout', target: null });
    reply.status(204);
    return null;
  });
}
