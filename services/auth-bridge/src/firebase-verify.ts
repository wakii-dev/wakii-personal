// firebase-verify.ts — verify Firebase ID token (RS256) qua JWKS public keys
// (master plan §15 T3 Step 2: "validates against Firebase public keys").
//
// jose createRemoteJWKSet: fetch + cache JWKS với self-heal chuẩn OIDC — kid lạ
// (Google rotate key giữa chừng, §F4) trigger refetch ngay, không đợi cache hết
// hạn. Cache 1h mặc định của createRemoteJWKSet tự hồi phục theo F4; cooldown
// 5s chặn refetch-storm khi attacker gửi kid rác liên tục.
//
// Claims bắt buộc (Firebase ID token spec): iss = https://securetoken.google.
// com/<project>, aud = <project>, sub = uid, exp. KHÔNG chấp nhận token của
// project khác ngay cả khi signature đúng (iss/aud pin theo project id env).
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type RemoteJWKSetOptions } from 'jose';

export interface FirebasePrincipal {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

export class FirebaseTokenError extends Error {}

export const FIREBASE_ISSUER_PREFIX = 'https://securetoken.google.com/';

export interface FirebaseVerifier {
  verify(idToken: string): Promise<FirebasePrincipal>;
}

export function firebaseIssuer(projectId: string): string {
  return FIREBASE_ISSUER_PREFIX + projectId;
}

/**
 * Remote verifier — compose dùng (FIREBASE_JWKS_URL default endpoint Google).
 * JWKS_URL inject được → unit test trỏ vào fixture server cục bộ (RS256 key
 * sinh lúc test, KHÔNG commit key nào).
 */
export function createFirebaseVerifier(projectId: string, jwksUrl: string, options?: RemoteJWKSetOptions): FirebaseVerifier {
  const JWKS = createRemoteJWKSet(new URL(jwksUrl), options);
  const issuer = firebaseIssuer(projectId);
  return {
    async verify(idToken: string): Promise<FirebasePrincipal> {
      let payload: JWTPayload;
      try {
        ({ payload } = await jwtVerify(idToken, JWKS, {
          issuer,
          audience: projectId,
          algorithms: ['RS256'],
        }));
      } catch (err) {
        // signature sai / issuer-audience lệch / hết hạn / garbage — chung một
        // kết luận 401, không phân biệt nguyên nhân cho caller (không leak).
        throw new FirebaseTokenError(
          `Firebase token rejected: ${err instanceof Error ? err.name : 'unknown'}`,
        );
      }
      if (typeof payload.sub !== 'string' || payload.sub === '') {
        throw new FirebaseTokenError('Firebase token rejected: missing sub');
      }
      return {
        uid: payload.sub,
        email: typeof payload.email === 'string' && payload.email ? payload.email : null,
        displayName: typeof payload.name === 'string' && payload.name ? payload.name : null,
        emailVerified: payload.email_verified === true,
      };
    },
  };
}
