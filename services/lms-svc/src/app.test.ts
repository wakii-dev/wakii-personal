// app.test.ts — convention smoke tests (health shape conventions/02, error
// envelope conventions/04, JWT guard conventions/08 rule 4 — pattern
// content-svc/exams-svc) + domain CRUD 4 entity (course → class → assignment →
// memory) + store luật: unique subClassKey 409, ref không tồn tại 422, delete
// chặn khi còn con 409, paged list. Store = InMemoryLmsStore — không cần DB.
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { InMemoryLmsStore } from './store.memory.js';

const SECRET = 'test-secret-not-real-32chars-xxxxxxx';
const env = loadEnv({ PORT: '3006', JWT_SECRET: SECRET, LOG_LEVEL: 'warn' });
const BASE = '/api/lms/v1';
const EP = (e: string): string => BASE + '/' + e;

function token(overrides: Record<string, unknown> = {}): string {
  return jwt.sign(
    { sub: '11111111-1111-4111-8111-111111111111', email: 'alice@demo.local', roles: ['student'], iss: 'auth-mock', ...overrides },
    SECRET,
    { expiresIn: '5m' },
  );
}

const AUTH = { authorization: 'Bearer ' + token() };

async function makeApp() {
  const store = new InMemoryLmsStore();
  const app = buildApp({ env, repo: store, readiness: () => store.ready() });
  return { app, store };
}

describe('health (conventions/02)', () => {
  it('healthz {"status":"ok"} — naked + mirror /api/lms (rule 6)', async () => {
    const { app } = await makeApp();
    const naked = await app.inject({ method: 'GET', url: '/healthz' });
    expect(naked.statusCode).toBe(200);
    expect(naked.json()).toEqual({ status: 'ok' });
    const mirror = await app.inject({ method: 'GET', url: '/api/lms/healthz' });
    expect(mirror.statusCode).toBe(200);
    await app.close();
  });

  it('readyz 200 khi store sống (mock mode)', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: '/readyz' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });
});

describe('auth guard (conventions/08 rule 4)', () => {
  it('missing/invalid token → 401 envelope conventions/04', async () => {
    const { app } = await makeApp();
    const none = await app.inject({ method: 'GET', url: EP('courses') });
    expect(none.statusCode).toBe(401);
    expect(none.json().error.code).toBe('UNAUTHORIZED');
    const bad = await app.inject({ method: 'GET', url: EP('courses'), headers: { authorization: 'Bearer nope' } });
    expect(bad.statusCode).toBe(401);
    await app.close();
  });
});

describe('lms CRUD chain', () => {
  async function seeded() {
    const { app, store } = await makeApp();
    const course = (
      await app.inject({ method: 'POST', url: EP('courses'), headers: AUTH, payload: { name: 'IELTS Foundation', syllabusCode: 'IELTS-F' } })
    ).json();
    const cls = (
      await app.inject({
        method: 'POST',
        url: EP('classes'),
        headers: AUTH,
        payload: { courseId: course.id, subClassKey: 'IELTS-F-2026-01-A' },
      })
    ).json();
    return { app, store, course, cls };
  }

  it('course → class → assignment → memory tạo + đọc theo contract', async () => {
    const { app, cls } = await seeded();
    const asg = (
      await app.inject({
        method: 'POST',
        url: EP('assignments'),
        headers: AUTH,
        payload: { subClassKey: cls.subClassKey, type: 'WRITING_TASK_2', title: 'Week 1 homework' },
      })
    ).json();
    expect(asg.status).toBe('UNOPENED');
    expect(asg.publishStatus).toBe('DRAFT');

    const mem = (
      await app.inject({
        method: 'POST',
        url: EP('memories'),
        headers: AUTH,
        payload: { courseId: cls.courseId, subClassKey: cls.subClassKey },
      })
    ).json();
    expect(mem.status).toBe('PENDING_APPROVAL');

    const got = await app.inject({ method: 'GET', url: EP('assignments') + '/' + asg.id, headers: AUTH });
    expect(got.statusCode).toBe(200);
    expect(got.json().title).toBe('Week 1 homework');
    await app.close();
  });

  it('POST course thiếu name/syllabusCode → 400 VALIDATION_ERROR envelope', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'POST', url: EP('courses'), headers: AUTH, payload: { name: '' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    await app.close();
  });

  it('subClassKey trùng → 409 CONFLICT; courseId/ref không tồn tại → 422', async () => {
    const { app } = await seeded();
    const dup = await app.inject({
      method: 'POST',
      url: EP('classes'),
      headers: AUTH,
      payload: { courseId: 'x', subClassKey: 'IELTS-F-2026-01-A' },
    });
    // courseId 'x' không tồn tại → 422 trước khi chạm luật unique
    expect(dup.statusCode).toBe(422);
    const real = (await app.inject({ method: 'GET', url: EP('classes'), headers: AUTH })).json().items[0];
    const dup2 = await app.inject({
      method: 'POST',
      url: EP('classes'),
      headers: AUTH,
      payload: { courseId: real.courseId, subClassKey: 'IELTS-F-2026-01-A' },
    });
    expect(dup2.statusCode).toBe(409);
    await app.close();
  });

  it('delete course còn class con → 409; delete class còn assignment → 409; xong hết → 204 sạch', async () => {
    const { app, cls } = await seeded();
    const course = cls.courseId;
    await app.inject({
      method: 'POST',
      url: EP('assignments'),
      headers: AUTH,
      payload: { subClassKey: cls.subClassKey, type: 'SPEAKING_PART_1', title: 'q1' },
    });
    expect((await app.inject({ method: 'DELETE', url: EP('courses') + '/' + course, headers: AUTH })).statusCode).toBe(409);
    expect((await app.inject({ method: 'DELETE', url: EP('classes') + '/' + cls.id, headers: AUTH })).statusCode).toBe(409);
    const asgs = (await app.inject({ method: 'GET', url: EP('assignments'), headers: AUTH })).json().items;
    for (const a of asgs) {
      expect((await app.inject({ method: 'DELETE', url: EP('assignments') + '/' + a.id, headers: AUTH })).statusCode).toBe(204);
    }
    expect((await app.inject({ method: 'DELETE', url: EP('classes') + '/' + cls.id, headers: AUTH })).statusCode).toBe(204);
    expect((await app.inject({ method: 'DELETE', url: EP('courses') + '/' + course, headers: AUTH })).statusCode).toBe(204);
    await app.close();
  });

  it('list paged: page/size + filter status', async () => {
    const { app } = await makeApp();
    for (const name of ['A', 'B', 'C']) {
      await app.inject({ method: 'POST', url: EP('courses'), headers: AUTH, payload: { name, syllabusCode: 'S-' + name, status: name === 'C' ? 'IN_PROGRESS' : 'UPCOMING' } });
    }
    const p1 = (await app.inject({ method: 'GET', url: EP('courses') + '?page=1&size=2', headers: AUTH })).json();
    expect(p1.totalElements).toBe(3);
    expect(p1.items).toHaveLength(2);
    const filtered = (await app.inject({ method: 'GET', url: EP('courses') + '?status=IN_PROGRESS', headers: AUTH })).json();
    expect(filtered.totalElements).toBe(1);
    await app.close();
  });

  it('GET id không tồn tại → 404 NOT_FOUND envelope', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: EP('courses') + '/00000000-0000-4000-8000-000000000000', headers: AUTH });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await app.close();
  });
});
