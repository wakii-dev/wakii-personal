// env.test.ts — fail-fast config (conventions/06): thiếu bắt buộc → throw; giá
// trị sai → throw; default có chủ đích (FIREBASE_PROJECT_ID/JWKS) được pin.
import { describe, expect, it } from 'vitest';
import { DEFAULT_FIREBASE_JWKS_URL, loadEnv } from './env.js';

const BASE = {
  DATABASE_URL: 'postgres://auth_bridge:pw@postgres:5432/boilerplate',
  JWT_SECRET: 'secret-test',
  PORT: '8091',
};

describe('loadEnv (auth-bridge)', () => {
  it('đủ env → parse đúng', () => {
    const env = loadEnv({ ...BASE } as NodeJS.ProcessEnv);
    expect(env).toMatchObject({
      port: 8091,
      firebaseProjectId: 'wakii-demo',
      firebaseJwksUrl: DEFAULT_FIREBASE_JWKS_URL,
      corsDevOrigin: '',
      logLevel: 'info',
    });
  });

  it('thiếu JWT_SECRET / DATABASE_URL → throw liệt kê tên biến', () => {
    expect(() => loadEnv({ PORT: '8091' } as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET.*DATABASE_URL|DATABASE_URL.*JWT_SECRET/s);
  });

  it('PORT sai → throw nhắc conventions/05', () => {
    expect(() => loadEnv({ ...BASE, PORT: 'khong-phai-so' } as NodeJS.ProcessEnv)).toThrow(/conventions\/05/);
  });

  it('LOG_LEVEL sai → throw', () => {
    expect(() => loadEnv({ ...BASE, LOG_LEVEL: 'loud' } as NodeJS.ProcessEnv)).toThrow(/LOG_LEVEL/);
  });

  it('FIREBASE_PROJECT_ID override được (CHỜ-BẠN #2 — project thật lúc cutover)', () => {
    const env = loadEnv({ ...BASE, FIREBASE_PROJECT_ID: 'dol-vn-prod', FIREBASE_JWKS_URL: 'https://example.com/jwk' } as NodeJS.ProcessEnv);
    expect(env.firebaseProjectId).toBe('dol-vn-prod');
    expect(env.firebaseJwksUrl).toBe('https://example.com/jwk');
  });
});
