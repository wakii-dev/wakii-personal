// ============================================================================
// jwt-check.test.js — Slice 2 Task 3 Step 3: ma trận 4 case bắt buộc
//   (fb-token, wakii-token, expired, garbage) → expected 204 / 204 / 401 / 401.
// Chạy: node --test platform/gateway/  (node:test builtin — 0 deps, đúng tính
// chất platform component của jwt-check).
// 2 lớp: presenceCheck (unit) + HTTP thật qua /check (auth_request contract).
// ============================================================================
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { presenceCheck, FB_ISSUER_PREFIX, WAKII_ISSUER, ISSUERS } = require('./jwt-check.js');
// issuer v2 đang sống — test mint token auth-mock trực tiếp (không qua export)
const AUTH_MOCK_ISSUER = 'auth-mock';

const SECRET = 'jwt-check-test-secret';
const NOW = 1_700_000_000; // giây — cố định cho test deterministic
const FB_ISSUER = `${FB_ISSUER_PREFIX}wakii-demo`; // strict-mode issuer (module default = DEV mode)

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function makeJwt(claims, { sign = true } = {}) {
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const payload = b64url(claims);
  const sig = sign
    ? crypto.createHmac('sha256', SECRET).update(`${header}.${payload}`).digest('base64url')
    : 'not-a-real-signature';
  return `${header}.${payload}.${sig}`;
}

// base tính bằng giây — suite HTTP dùng thời gian THẬT (presenceCheck mặc định Date.now())
const fbToken = (base = NOW) =>
  makeJwt({
    iss: FB_ISSUER,
    aud: 'wakii-demo',
    sub: 'firebase-uid-abc123',
    user_id: 'firebase-uid-abc123',
    email: 'legacy@dol.vn',
    email_verified: true,
    iat: base,
    exp: base + 3600,
    auth_time: base,
  });

const wakiiToken = (base = NOW) =>
  makeJwt({
    sub: '11111111-1111-4111-8111-111111111111',
    roles: ['user'],
    iss: WAKII_ISSUER,
    iat: base,
    exp: base + 900, // 15m — token-contract §9
  });

const expiredToken = (base = NOW) =>
  makeJwt({ sub: 'u', iss: WAKII_ISSUER, iat: base - 1800, exp: base - 900 });

describe('presenceCheck — ma trận Slice 2 T3 (204/204/401/401, strict FB_PROJECT)', () => {
  it('fb-token (issuer Firebase khớp project) → chấp nhận', () => {
    assert.equal(presenceCheck(`Bearer ${fbToken()}`, NOW * 1000, 'wakii-demo'), true);
  });

  it('wakii-token (issuer wakii-auth) → chấp nhận', () => {
    assert.equal(presenceCheck(`Bearer ${wakiiToken()}`, NOW * 1000, 'wakii-demo'), true);
  });

  it('expired (exp trong quá khứ) → từ chối', () => {
    assert.equal(presenceCheck(`Bearer ${expiredToken()}`, NOW * 1000, 'wakii-demo'), false);
  });

  it('garbage (không phải JWT) → từ chối', () => {
    assert.equal(presenceCheck('Bearer garbage-token', NOW * 1000, 'wakii-demo'), false);
  });
});

describe('presenceCheck — FB_PROJECT_ID unset → DEV mode (ENRICH captain: signature-only là việc lớp 2)', () => {
  it('auth-mock (issuer v2 đang sống — shell/e2e) → chấp nhận, KHÔNG break hiện trạng (DoD e)', () => {
    const t = makeJwt({ sub: '11111111-1111-4111-8111-111111111111', email: 'alice@demo.local', roles: ['admin'], iss: AUTH_MOCK_ISSUER, iat: NOW, exp: NOW + 1800 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, 'wakii-demo'), true);
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, ''), true);
  });

  it('issuer securetoken MỌI project → chấp nhận (presence-only)', () => {
    const t = makeJwt({ iss: 'https://securetoken.google.com/any-project', sub: 'u', iat: NOW, exp: NOW + 900 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, ''), true);
  });

  it('issuer securetoken prefix sai → vẫn từ chối', () => {
    const t = makeJwt({ iss: 'https://accounts.google.com/o/oauth2', sub: 'u', iat: NOW, exp: NOW + 900 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, ''), false);
  });

  it('wakii-token vẫn chấp nhận ở DEV mode', () => {
    assert.equal(presenceCheck(`Bearer ${wakiiToken()}`, NOW * 1000, ''), true);
  });

  it('strict mode: issuer Firebase project KHÁC → từ chối', () => {
    const t = makeJwt({ iss: 'https://securetoken.google.com/other-project', sub: 'u', iat: NOW, exp: NOW + 900 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, 'wakii-demo'), false);
  });
});

describe('presenceCheck — fail-closed biên (extra)', () => {
  it('issuer lạ → từ chối', () => {
    const t = makeJwt({ sub: 'u', iss: 'https://evil.example/', iat: NOW, exp: NOW + 900 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000), false);
  });

  it('thiếu exp → từ chối (presence check vẫn bắt token có hạn)', () => {
    const t = makeJwt({ sub: 'u', iss: WAKII_ISSUER, iat: NOW });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000), false);
  });

  it('payload payload không parse được (base64 rác) → từ chối', () => {
    const t = `eyJhbGciOiJIUzI1NiJ9.!!!khong-base64!!!.c2ln`;
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000), false);
  });

  it('không có header / sai scheme → từ chối', () => {
    assert.equal(presenceCheck(undefined, NOW * 1000), false);
    assert.equal(presenceCheck('', NOW * 1000), false);
    assert.equal(presenceCheck(`Basic ${fbToken()}`, NOW * 1000), false);
  });

  it('sub rỗng → từ chối', () => {
    const t = makeJwt({ sub: '', iss: WAKII_ISSUER, iat: NOW, exp: NOW + 900 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000), false);
  });
});

describe('ISSUERS switch — rollback S2-T5 (§15 T5 Step 1): flip env, test 4 case lại sau flip', () => {
  // Rollback = ISSUERS thiếu 'wakii-auth' (compose JWT_CHECK_ISSUERS=auth-mock,firebase
  // + up -d jwt-check). Ma trận bắt buộc sau flip: fb 204 · wakii 401 · expired 401 ·
  // garbage 401 — CỘNG auth-mock 204 (v2 đang sống KHÔNG được gãy, DoD e).
  const ROLLED_BACK = { 'auth-mock': true, 'wakii-auth': false, firebase: true };

  it('fb-token → VẪN chấp nhận sau flip', () => {
    assert.equal(presenceCheck(`Bearer ${fbToken()}`, NOW * 1000, 'wakii-demo', ROLLED_BACK), true);
  });

  it('wakii-token → TỪ CHỐI sau flip (rollback có hiệu lực)', () => {
    assert.equal(presenceCheck(`Bearer ${wakiiToken()}`, NOW * 1000, 'wakii-demo', ROLLED_BACK), false);
  });

  it('expired → từ chối (switch không mở lỗ cho token hết hạn)', () => {
    assert.equal(presenceCheck(`Bearer ${expiredToken()}`, NOW * 1000, 'wakii-demo', ROLLED_BACK), false);
  });

  it('garbage → từ chối', () => {
    assert.equal(presenceCheck('Bearer garbage-token', NOW * 1000, 'wakii-demo', ROLLED_BACK), false);
  });

  it('auth-mock (v2 đang sống) → VẪN chấp nhận — legacy không đụng (DoD e)', () => {
    const t = makeJwt({ sub: 'u-v2', roles: ['user'], iss: AUTH_MOCK_ISSUER, iat: NOW, exp: NOW + 1800 });
    assert.equal(presenceCheck(`Bearer ${t}`, NOW * 1000, 'wakii-demo', ROLLED_BACK), true);
  });

  it('ISSUERS env parse: rác/khoảng trắng → chỉ phần tử sạch được bật; unset = đủ 3', () => {
    assert.deepEqual(ISSUERS, ['auth-mock', 'wakii-auth', 'firebase']); // module-level default (env unset)
    const onlyMock = { 'auth-mock': true, 'wakii-auth': false, firebase: false };
    const tMock = makeJwt({ sub: 'u', iss: AUTH_MOCK_ISSUER, iat: NOW, exp: NOW + 900 });
    const tFb = fbToken();
    assert.equal(presenceCheck(`Bearer ${tMock}`, NOW * 1000, 'wakii-demo', onlyMock), true);
    assert.equal(presenceCheck(`Bearer ${tFb}`, NOW * 1000, 'wakii-demo', onlyMock), false); // firebase tắt → từ chối cả fb
  });
});

describe('GET /check — HTTP contract của nginx auth_request', () => {
  let server;
  let baseUrl;

  before(async () => {
    // jwt-check.js chỉ start server khi chạy trực tiếp (require.main === module) —
    // test tự nhúng cùng logic bằng http server giả lập đúng 2 endpoint.
    server = http.createServer((req, res) => {
      const ok = presenceCheck(req.headers.authorization);
      res.writeHead(ok ? 204 : 401);
      res.end();
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/check`;
  });

  after(() => new Promise((resolve) => server.close(resolve)));

  async function statusOf(auth) {
    const res = await fetch(baseUrl, { headers: auth ? { authorization: auth } : {} });
    await res.arrayBuffer(); // drain
    return res.status;
  }

  const nowSec = () => Math.floor(Date.now() / 1000);

  it('fb-token → 204', async () => {
    assert.equal(await statusOf(`Bearer ${fbToken(nowSec())}`), 204);
  });
  it('wakii-token → 204', async () => {
    assert.equal(await statusOf(`Bearer ${wakiiToken(nowSec())}`), 204);
  });
  it('expired → 401', async () => {
    assert.equal(await statusOf(`Bearer ${expiredToken()}`), 401);
  });
  it('garbage → 401', async () => {
    assert.equal(await statusOf('Bearer garbage'), 401);
  });
  it('thiếu header → 401 (fail-closed)', async () => {
    assert.equal(await statusOf(undefined), 401);
  });
});
