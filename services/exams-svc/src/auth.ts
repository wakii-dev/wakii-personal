// auth.ts — the service verifies the JWT itself (HS256 signature + expiry). The
// gateway only does a presence check — real verification is each service's job
// (conventions/08 rule 4, contracts/auth/token-contract.md §4).
import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  sub: string;
  email: string;
  roles: string[];
}

export function verifyJwt(token: string, secret: string): AuthUser {
  const payload = jwt.verify(token, secret) as Record<string, unknown>;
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
