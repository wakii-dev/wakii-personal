// Barrel auth-client (S2-T4) — consume qua `@wakii/fe-shared/auth-client` (subpath,
// precedent question) HOẶC named export từ barrel chính fe-shared.
export {
  authTokenStorage,
  createAuthClient,
  type AuthClient,
  type AuthClientOptions,
  type AuthUser,
} from './auth-client.js';

export * from './rbac/index.js';
