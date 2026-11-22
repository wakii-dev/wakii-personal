// app.test.ts — convention smoke tests (health shape conventions/02, error
// envelope conventions/04, JWT guard conventions/08 rule 4 — pattern exams-svc/
// pdf-svc) + domain: GET /v1/pages/:slug (variant fallback locale/region, SEO
// urlInfo, composed sections), GET /v1/blogs (paged Spring-envelope) +
// /v1/blogs/:slug, dictionary new/stats/detail/search. Store = in-memory fake
// seed cùng nguồn seed.data.ts — không cần DB/network.
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { InMemoryContentStore } from './repo.js';
import { SEED_PAGES, SEED_BLOGS, SEED_DICTIONARY } from './seed.data.js';

const SECRET = 'test-secret-not-real-32chars-xxxxxxx';
const env = loadEnv({
  PORT: '8084',
  JWT_SECRET: SECRET,
  LOG_LEVEL: 'warn',
});
const BASE = '/api/content';
const UUID = '11111111-1111-4111-8111-111111111111';

function token(overrides: Record<string, unknown> = {}): string {
  // iss mặc định 'auth-mock' (v2 pin §1) — token thật từ auth-svc luôn mang iss.
  return jwt.sign({ sub: UUID, email: 'alice@demo.local', roles: ['student'], iss: 'auth-mock', ...overrides }, SECRET, { expiresIn: '5m' });
}

const AUTH = { authorization: 'Bearer ' + token() };

async function makeApp() {
  const store = new InMemoryContentStore();
  await store.seed(SEED_PAGES, SEED_BLOGS, SEED_DICTIONARY);
  const app = buildApp({ env, repo: store, readiness: () => store.ready() });
  return { app, store };
}

describe('health (conventions/02)', () => {
  it('healthz returns {"status":"ok"} — naked + mirror (rule 6)', async () => {
    const { app } = await makeApp();
    const naked = await app.inject({ method: 'GET', url: '/healthz' });
    expect(naked.statusCode).toBe(200);
    expect(naked.json()).toEqual({ status: 'ok' });
    const mirror = await app.inject({ method: 'GET', url: BASE + '/healthz' });
    expect(mirror.statusCode).toBe(200);
    await app.close();
  });

  it('readyz 200 khi store đã seed; unseeded store → 503 DEPENDENCY_DOWN', async () => {
    const { app } = await makeApp();
    const ok = await app.inject({ method: 'GET', url: '/readyz' });
    expect(ok.statusCode).toBe(200);
    await app.close();

    const emptyStore = new InMemoryContentStore();
    const b = buildApp({ env, repo: emptyStore, readiness: () => emptyStore.ready() });
    const down = await b.inject({ method: 'GET', url: '/readyz' });
    expect(down.statusCode).toBe(503);
    expect(down.json().error.code).toBe('DEPENDENCY_DOWN');
    await b.close();
  });
});

describe('JWT guard (conventions/08 rule 4)', () => {
  it('missing token → 401 envelope; bad token → 401 — trên cả 3 domain surfaces', async () => {
    const { app } = await makeApp();
    for (const url of [
      `${BASE}/v1/pages/%2F`,
      `${BASE}/v1/blogs`,
      `${BASE}/v1/dictionary/new`,
    ]) {
      const noToken = await app.inject({ method: 'GET', url });
      expect(noToken.statusCode).toBe(401);
      expect(noToken.json().error.code).toBe('UNAUTHORIZED');
    }
    const bad = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/blogs`,
      headers: { authorization: 'Bearer not-a-jwt' },
    });
    expect(bad.statusCode).toBe(401);
    await app.close();
  });

  it('dual-issuer (token-contract §6 T3b): iss=wakii-auth → 200; iss lạ → 401', async () => {
    const { app } = await makeApp();
    const wakii = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/blogs`,
      headers: { authorization: 'Bearer ' + token({ iss: 'wakii-auth' }) },
    });
    expect(wakii.statusCode).toBe(200);

    const wrong = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/blogs`,
      headers: { authorization: 'Bearer ' + token({ iss: 'not-a-known-issuer' }) },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error.code).toBe('UNAUTHORIZED');
    await app.close();
  });
});

describe('error envelope (conventions/04)', () => {
  it('route lạ → 404 envelope NOT_FOUND với requestId', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: BASE + '/v1/nope', headers: AUTH });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    expect(res.json().error.requestId).toBeTruthy();
    await app.close();
  });
});

describe('GET /v1/pages/:slug — doltech page model', () => {
  it('trả published page: urlInfo 3 nhánh SEO + sections composed theo ordering', async () => {
    const { app } = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/pages/${encodeURIComponent('/')}?locale=vi&region=global`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.type).toBe('LANDING_HOME');
    expect(body.locale).toBe('vi');
    expect(body.status).toBe('published');
    expect(body.urlInfo.seo.dol.title).toContain('Wakii');
    expect(body.urlInfo.seo.google.schemaHtml).toContain('application/ld+json');
    expect(body.urlInfo.canonical).toBe('/');
    expect(body.sections.map((s: { type: string }) => s.type)).toEqual(['hero', 'features', 'testimonials', 'faq', 'cta']);
    await app.close();
  });

  it('variant fallback: hỏi (en, china) — chỉ có (en, global) → vẫn resolve en (locale ưu tiên trước region)', async () => {
    const { app } = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/pages/${encodeURIComponent('/')}?locale=en&region=china`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().locale).toBe('en');
    expect(res.json().region).toBe('global');
    await app.close();
  });

  it('slug lạ / chưa publish → 404 NOT_FOUND envelope', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: BASE + '/v1/pages/khong-ton-tai', headers: AUTH });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await app.close();
  });
});

describe('GET /v1/blogs — paged list (Spring PageBlogDTO envelope)', () => {
  it('trả content + totalElements/totalPages/number/size; sắp theo publishedAt desc', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: `${BASE}/v1/blogs?page=0&size=2`, headers: AUTH });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.content).toHaveLength(2);
    expect(body.totalElements).toBe(3);
    expect(body.totalPages).toBe(2);
    expect(body.number).toBe(0);
    expect(body.size).toBe(2);
    expect(body.content[0].slug).toBe('/blog/linear-thinking-la-gi'); // mới nhất trước
    await app.close();
  });

  it('category filter (doltech contentGroup)', async () => {
    const { app } = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/blogs?category=IELTS_INFO_BLOG`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().totalElements).toBe(2);
    await app.close();
  });

  it('GET /v1/blogs/:slug — detail có body sections + urlInfo SEO; slug lạ 404', async () => {
    const { app } = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/blogs/${encodeURIComponent('/blog/ielts-writing-task-2-structure')}`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.category).toBe('WRITING_IELTS_BLOG');
    expect(body.urlInfo.seo.dol.timeToRead).toBe('7 phút');
    expect(body.body.map((s: { type: string }) => s.type)).toContain('sample-answer');

    const missing = await app.inject({ method: 'GET', url: BASE + '/v1/blogs/khong-co', headers: AUTH });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe('NOT_FOUND');
    await app.close();
  });
});

describe('GET /v1/dictionary/* — EV dictionary', () => {
  it('/new — từ mới nhất trước, đủ size', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: BASE + '/v1/dictionary/new?size=3', headers: AUTH });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.words).toHaveLength(3);
    expect(body.words[0].slug).toBe('/tu-dien/community'); // createdAt mới nhất
    await app.close();
  });

  it('/stats — tổng entry + tổng views', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: BASE + '/v1/dictionary/stats', headers: AUTH });
    expect(res.statusCode).toBe(200);
    expect(res.json().totalEntries).toBe(SEED_DICTIONARY.length);
    expect(res.json().totalViews).toBe(
      SEED_DICTIONARY.reduce((s, e) => s + Number(e.stats.views ?? 0), 0),
    );
    await app.close();
  });

  it('/:slug — detail có relatives + server-composed suggestions', async () => {
    const { app } = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: `${BASE}/v1/dictionary/${encodeURIComponent('/tu-dien/communication')}`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.word).toBe('communication');
    expect(body.viWord).toBe('giao tiếp');
    expect(body.relatives).toHaveLength(3);
    expect(body.suggestions.map((s: { word: string }) => s.word)).toContain('community');
    expect(body.pronunciation).toContain('/kə');
    await app.close();
  });

  it('/search?q= — prefix match thắng substring; q rỗng → 400 VALIDATION_ERROR', async () => {
    const { app } = await makeApp();
    const res = await app.inject({ method: 'GET', url: BASE + '/v1/dictionary/search?q=commun', headers: AUTH });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.query).toBe('commun');
    // 'communication' + 'community' prefix — exact-knowledge không lọt vào top
    expect(body.results.map((r: { word: string }) => r.word)).toEqual(['communication', 'community']);

    const vi = await app.inject({ method: 'GET', url: BASE + '/v1/dictionary/search?q=' + encodeURIComponent('kiến thức'), headers: AUTH });
    expect(vi.statusCode).toBe(200);
    expect(vi.json().results[0].word).toBe('knowledge');

    const empty = await app.inject({ method: 'GET', url: BASE + '/v1/dictionary/search', headers: AUTH });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe('VALIDATION_ERROR');
    await app.close();
  });
});
