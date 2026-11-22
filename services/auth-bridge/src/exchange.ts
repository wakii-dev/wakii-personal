// exchange.ts — POST /api/auth/v1/exchange (contract: contracts/openapi/
// auth-bridge.yaml): Firebase ID token in → validate JWKS RS256 → find-or-create
// session theo firebase_uid → wakii JWT out (master plan §15 T3 Step 2).
//
// Đây là "the ONLY consumer-side change legacy apps may ever adopt" — surface
// ổn định S2–S6, bridge xoá ở S6 thì route gateway = 1 dòng nginx xoá theo.
//
// Flow user resolution (find-or-create):
//   1. auth.users theo firebase_uid (đường chính — user đã import/migrate)
//   2. chưa có + token có email → ADOPT user cùng email (backfill firebase_uid —
//      đúng semantics import-firebase §6: giữ chain VU-67, không tạo trùng)
//   3. chưa có → CREATE user SSO-only (password_hash NULL — login password bị
//      chặn tự nhiên ở auth-svc; role 'user' vào CẢ users.roles lẫn auth.roles)
// User soft-deleted → 'disabled' → 401, KHÔNG tạo lại (audit exchange_fail).
// Mọi nhánh (kể cả fail) ghi 1 row auth.audit_events — §F4 "audit exchange".
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { FirebasePrincipal, FirebaseVerifier } from './firebase-verify.js';
import { HttpError } from './http-error.js';
import { rateLimitPreHandler } from './rate-limit.js';
import { newRefreshToken, sha256Hex, signWakiiAccessToken, S2_REFRESH_TTL_MS } from './wakii-token.js';

export interface ExchangeUser {
  id: string;
  email: string;
  displayName: string;
  /** soft-delete flag — lookup KHÔNG lọc deleted để route phân biệt 401 disabled
   *  với 404-not-found (tạo lại user đã xoá là hành vi sai). */
  deleted: boolean;
}

export interface AuditEntry {
  actor: string | null;
  action: string;
  target: string | null;
  after?: unknown;
}

export interface NewBridgeSessionInput {
  id: string;
  userId: string;
  tokenHash: string; // sha256 hex — DB không bao giờ chứa raw (token-contract §2)
  expiresAt: Date;
}

export interface ExchangeStore {
  findUserByFirebaseUid(uid: string): Promise<ExchangeUser | null>;
  findUserByEmail(email: string): Promise<ExchangeUser | null>;
  /** Backfill firebase_uid (guard firebase_uid IS NULL) — false = thua race adopt. */
  adoptFirebaseUid(userId: string, uid: string): Promise<boolean>;
  insertSsoUser(input: {
    id: string;
    email: string;
    displayName: string;
    firebaseUid: string;
    emailVerified: boolean;
  }): Promise<ExchangeUser>;
  insertRole(userId: string, role: string): Promise<void>; // idempotent ON CONFLICT DO NOTHING
  /** roles từ auth.roles; rỗng → fallback users.roles (mirror DrizzleSessionStore). */
  getRoles(userId: string): Promise<string[]>;
  insertSession(input: NewBridgeSessionInput): Promise<void>;
  appendAudit(entry: AuditEntry): Promise<void>;
}

/** Placeholder email cho Firebase token không có email (user anonymous) —
 *  email là NOT NULL + unique trong auth.users; user này SSO-only, không login
 *  password được, không nhận mail — chỉ cần định danh ổn định theo uid. */
export function placeholderEmail(uid: string): string {
  return `firebase-${uid}@sso.wakii.local`;
}

export interface ExchangeDeps {
  store: ExchangeStore;
  verifyFirebaseToken: FirebaseVerifier['verify'];
  jwtSecret: string;
}

export interface ExchangeResponse {
  user: { id: string; email: string; displayName: string; roles: string[] };
  accessToken: string;
  refreshToken: string;
}

/** Path MOUNTED đầy đủ — bridge nhận pass-through từ gateway (conventions/02
 * rule 5: service mount đúng prefix gateway). Contract: auth-bridge.yaml. */
export const EXCHANGE_PATH = '/api/auth/v1/exchange';

const exchangeBodySchema = {
  type: 'object',
  required: ['idToken'],
  properties: { idToken: { type: 'string', minLength: 1 } },
} as const;

/**
 * Nhánh resolution find-or-create. Trả user hoặc 'disabled' (soft-deleted).
 * Nhánh insert/adopt thua race → re-resolve theo uid đúng 1 lần (người thắng
 * race chắc chắn nhìn thấy row).
 */
async function resolveUser(store: ExchangeStore, principal: FirebasePrincipal): Promise<ExchangeUser | 'disabled'> {
  const byUid = await store.findUserByFirebaseUid(principal.uid);
  if (byUid) return byUid.deleted ? 'disabled' : byUid;

  if (principal.email) {
    const byEmail = await store.findUserByEmail(principal.email.toLowerCase());
    if (byEmail) {
      if (byEmail.deleted) return 'disabled'; // xoá rồi — không adopt lại, không tạo trùng email
      const adopted = await store.adoptFirebaseUid(byEmail.id, principal.uid);
      if (adopted) return byEmail;
      const winner = await store.findUserByFirebaseUid(principal.uid);
      if (winner) return winner.deleted ? 'disabled' : winner;
      return 'disabled'; // mail box vừa bị xoá giữa chừng — an toàn nhất là chặn
    }
  }

  try {
    const created = await store.insertSsoUser({
      id: randomUUID(),
      email: (principal.email ?? placeholderEmail(principal.uid)).toLowerCase(),
      displayName: principal.displayName ?? principal.email ?? principal.uid,
      firebaseUid: principal.uid,
      emailVerified: principal.emailVerified,
    });
    await store.insertRole(created.id, 'user');
    return created;
  } catch (err) {
    // Race: 2 exchange song song cùng uid (hoặc email bị user khác vừa chiếm) →
    // unique violation. Người thắng race đã có row theo firebase_uid.
    const winner = await store.findUserByFirebaseUid(principal.uid);
    if (winner) return winner.deleted ? 'disabled' : winner;
    throw err;
  }
}

export function registerExchangeRoute(app: FastifyInstance, deps: ExchangeDeps): void {
  const { store, verifyFirebaseToken, jwtSecret } = deps;

  // in-memory token bucket (lớp 2 — gateway limit_req là lớp 1, xem rate-limit.ts)
  const limiter = rateLimitPreHandler();
  app.post('/exchange', { preHandler: limiter.preHandler, schema: { body: exchangeBodySchema } }, async (request): Promise<ExchangeResponse> => {
    const { idToken } = request.body as { idToken: string };

    let principal: FirebasePrincipal;
    try {
      principal = await verifyFirebaseToken(idToken);
    } catch {
      await store.appendAudit({ actor: null, action: 'exchange_fail', target: null, after: { reason: 'invalid_token' } });
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid Firebase token');
    }

    const resolved = await resolveUser(store, principal);
    if (resolved === 'disabled') {
      await store.appendAudit({ actor: principal.uid, action: 'exchange_fail', target: null, after: { reason: 'disabled' } });
      throw new HttpError(401, 'UNAUTHORIZED', 'Account is not available for exchange');
    }

    const roles = await store.getRoles(resolved.id);
    const refreshToken = newRefreshToken();
    await store.insertSession({
      id: randomUUID(),
      userId: resolved.id,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + S2_REFRESH_TTL_MS),
    });
    await store.appendAudit({ actor: principal.uid, action: 'exchange', target: resolved.id, after: { roles } });

    return {
      user: { id: resolved.id, email: resolved.email, displayName: resolved.displayName, roles },
      accessToken: signWakiiAccessToken({ sub: resolved.id, roles }, jwtSecret),
      refreshToken,
    };
  });
}
