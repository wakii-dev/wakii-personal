// wakii-token.ts — mint wakii JWT + refresh token (mirror EXACT sessions.ts của
// auth-svc — token-contract.md §9: HS256, claims sub/roles, iss=wakii-auth,
// access 15m, refresh 30d opaque 256-bit chỉ lưu sha256).
// Bridge là service transition (REMOVED at S6) — mã sign này CHẾT cùng bridge;
// auth-svc vẫn là nơi cấp token chính (đừng "khử trùng" sang thư viện chung).
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const WAKII_ISSUER = 'wakii-auth'; // trùng sessions.ts (auth-svc) + jwt-check.js — đổi cả 3 nơi cùng commit
export const S2_ACCESS_TOKEN_TTL = '15m'; // pin master plan §15 T1 Step 3
export const S2_REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày

export interface WakiiClaims {
  sub: string; // UUID auth.users — mirror S2 (sub=UUID, rehearsal §5)
  roles: string[];
}

export function signWakiiAccessToken(claims: WakiiClaims, jwtSecret: string): string {
  return jwt.sign({ sub: claims.sub, roles: claims.roles, iss: WAKII_ISSUER }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: S2_ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export function newRefreshToken(): string {
  return randomBytes(32).toString('base64url'); // 256-bit entropy — token-contract §2
}
