// env.test.ts — fail-fast config (conventions/06): thiếu bắt buộc → throw; giá
// trị sai → throw; FIREBASE_PROJECT_ID UNSET = DEV mode (ENRICH captain) —
// signature-only + warn, strict bật lại khi set (cutover Task 5, CHỜ-BẠN #2).
import { describe, expect, it } from 'vitest';
import { DEFAULT_FIREBASE_JWKS_URL, loadEnv } from './env.js';

const BASE = {
  DATABASE_URL: 'postgres://auth_bridge:pw@postgres:5432/boilerplate',
  JWT_SECRET: 'secret-test',
  PORT: '3005',
};

describe('loadEnv (auth-bridge)', () => {
  it('đủ env → parse đúng; FIREBASE_PROJECT_ID unset → null (DEV mode)', () => {
    const env = loadEnv({ ...BASE } as NodeJS.ProcessEnv);
    expect(env).toMatchObject({
      port: 3005,
      firebaseProjectId: null,
      firebaseJwksUrl: DEFAULT_FIREBASE_JWKS_URL,
      corsDevOrigin: '',
      logLevel: 'info',
    });
  });

  it('thiếu JWT_SECRET / DATABASE_URL → throw liệt kê tên biến', () => {
    expect(() => loadEnv({ PORT: '3005' } as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET.*DATABASE_URL|DATABASE_URL.*JWT_SECRET/s);
  });

  it('PORT sai → throw nhắc conventions/05', () => {
    expect(() => loadEnv({ ...BASE, PORT: 'khong-phai-so' } as NodeJS.ProcessEnv)).toThrow(/conventions\/05/);
  });

  it('LOG_LEVEL sai → throw', () => {
    expect(() => loadEnv({ ...BASE, LOG_LEVEL: 'loud' } as NodeJS.ProcessEnv)).toThrow(/LOG_LEVEL/);
  });

  it('FIREBASE_PROJECT_ID set → strict iss/aud (CHỜ-BẠN #2 — cutover Task 5)', () => {
    const env = loadEnv({ ...BASE, FIREBASE_PROJECT_ID: 'dol-vn-prod', FIREBASE_JWKS_URL: 'https://example.com/jwk' } as NodeJS.ProcessEnv);
    expect(env.firebaseProjectId).toBe('dol-vn-prod');
    expect(env.firebaseJwksUrl).toBe('https://example.com/jwk');
  });
});
