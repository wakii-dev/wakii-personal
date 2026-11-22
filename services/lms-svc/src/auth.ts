// auth.ts — the service verifies the JWT itself (HS256 signature + expiry + iss).
// The gateway only does a presence check — real verification is each service's job
// (conventions/08 rule 4, contracts/auth/token-contract.md §4).
// Port y hệt content-svc/src/auth.ts (dual-issuer transition S2–S6).
import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';

// Issuer chấp nhận — dual-issuer transition S2–S6 (token-contract §6 + §9, T3b):
// 'auth-mock' (v2 §1 PINNED — legacy vẫn sống) + 'wakii-auth' (S2 /api/auth/v1/*).
export const JWT_ISSUERS = ['auth-mock', 'wakii-auth'] as const;

export interface AuthUser {
  sub: string;
  email: string;
  roles: string[];
}

export function verifyJwt(token: string, secret: string): AuthUser {
  const payload = jwt.verify(token, secret, {
    algorithms: ['HS256'], // pin theo token-contract §1 — cả 2 issuer đều ký HS256
    issuer: [...JWT_ISSUERS], // jsonwebtoken verify nhận mảng issuer
  }) as Record<string, unknown>;
  return {
    sub: String(payload.sub ?? ''),
    email: String(payload.email ?? ''),
    roles: Array.isArray(payload.roles) ? payload.roles.map(String) : [],
  };
}

function unauthorized(reply: FastifyReply, requestId: string, message: string): void {
  reply.status(401).send({
    error: { code: 'UNAUTHORIZED', message, requestId, details: null },
  });
}

/** preHandler guard — missing/invalid/expired token → 401 envelope (conventions/04). */
export function requireAuth(secret: string) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const header = request.headers.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      unauthorized(reply, request.id, 'Missing Authorization header');
      return;
    }
    try {
      verifyJwt(token, secret);
    } catch {
      unauthorized(reply, request.id, 'Invalid or expired token');
    }
  };
}
