// scripts/load/s1-baseline.k6.js — S1 baseline soak (master plan §14 Task 6 / VU-67-T6).
// 1000 VU · 15 phút soak qua gateway :8080 (cổng duy nhất — nguyên tắc vàng #2):
//   60% browse        GET /                                    (shell MF host)
//   30% attempt flow  login → speech-token → POST grading-job  (202 async §3.5)
//   10% result poll   GET grading-jobs/:id                     (job do chính VU đó tạo)
// Gates (thresholds): p95 browse < 300ms · zero 5xx · zero conn-error · checks > 99%.
// Kết quả p50/p95 in qua handleSummary — paste vào docs/runbooks/s1-baseline.md
// (các số đó seed alert thresholds trong docs/runbooks/ops-baseline.md, §12.4).
//
// Thiết kế: MỘT scenario, rút thăm mỗi iteration (60/30/10) — KHÔNG tách 3 scenario
// vì k6 không share mutable state cross-VU: poller cần jobId thật → ring buffer
// 32 id/VU từ những iteration attempt trước (per-VU module scope = context riêng
// của VU đó; sau vài iteration đầu mỗi VU đã có token + job để poll).
// HTTP path của job KHÔNG đi qua Kafka (POST tạo job trực tiếp, §3.5 in miniature).

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import exec from 'k6/execution';

// 202 (enqueue job) là expected — không thể http_req_failed / expected_response=false.
// (k6 ≥ v0.26; API theo source k6: setResponseCallback + expectedStatuses trên default export.)
http.setResponseCallback(http.expectedStatuses(200, 202));

// ---- config (env-overridable — xem bảng trong docs/runbooks/s1-baseline.md) ----
const VUS = Number(__ENV.VUS || 1000);
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
const EMAIL = __ENV.EMAIL || 'alice@demo.local'; // demo login (CLAUDE.md / Run demo)
const PASSWORD = __ENV.PASSWORD || 'demo-password';
const PROMPT = __ENV.PROMPT || 'Describe your typical morning routine in English.';
const REQ_TIMEOUT = __ENV.REQ_TIMEOUT || '10s';

// Paths mặc định = rail qua gateway (nginx pass-through, service mount đúng prefix).
const PATHS = {
  browse: __ENV.BROWSE_PATH || '/',
  login: __ENV.LOGIN_PATH || '/api/auth/login',
  speechToken: __ENV.SPEECH_TOKEN_PATH || '/api/ai-grading-svc/ai/v1/speech-token',
  jobs: __ENV.JOBS_PATH || '/api/ai-grading-svc/ai/v1/grading/jobs',
};

// Custom metrics — per-endpoint trends/counters (tên ổn định cho handleSummary;
// gate browse dùng builtin http_req_duration filter theo tag `traffic`).
const tBrowse = new Trend('s1_browse_ms', true);
const tLogin = new Trend('s1_login_ms', true);
const tSpeech = new Trend('s1_speech_ms', true);
const tJobPost = new Trend('s1_job_post_ms', true);
const tJobPoll = new Trend('s1_job_poll_ms', true);
const cBrowse = new Counter('s1_browse_reqs');
const cLogin = new Counter('s1_login_reqs');
const cSpeech = new Counter('s1_speech_reqs');
const cJobPost = new Counter('s1_job_post_reqs');
const cJobPoll = new Counter('s1_job_poll_reqs');
const fiveXX = new Counter('s1_5xx'); // gate: count==0
const connErrors = new Counter('s1_conn_errors'); // refusal/timeout = stack gục

export const options = {
  scenarios: {
    s1_soak: {
      executor: 'ramping-vus',
      startVUs: 0,
      gracefulRampDown: '30s',
      stages: [
        { duration: __ENV.RAMP_UP || '2m', target: VUS }, // ramp lên 1000 VU
        { duration: __ENV.SOAK || '15m', target: VUS }, // SOAK — chốt baseline
        { duration: __ENV.RAMP_DOWN || '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    'http_req_duration{traffic:browse}': ['p(95)<300'], // gate T6: p95 browse < 300ms
    s1_5xx: ['count==0'], // gate T6: zero 5xx
    s1_conn_errors: ['count==0'],
    checks: ['rate>0.99'], // status sai (401/404/5xx…) → rớt gate
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};

// ---- per-VU state (module scope = context riêng của từng VU trong k6) ----
let vuToken = ''; // token của lần login attempt gần nhất — poll cần header Bearer
const jobRing = []; // jobId do VU này tạo — ring cap 32
const RING_CAP = 32;

// ---- helpers ----
function jitter(base) {
  const b = Number(base) || 0;
  return Math.max(0.2, b * (0.8 + Math.random() * 0.4)); // ±20%, floor 0.2s
}

function mkAttemptId() {
  // k6 không có crypto.randomUUID — id đủ khác biệt cho attemptId (service không
  // validate format uuid ở route này).
  return `vu-${exec.vu.idInTest}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Một request đo đạc đầy đủ: tag name+traffic (cardinality cố định — jobId nằm
 *  ngoài tag), ghi trend/counter, đếm 5xx + conn error vào gate counters. */
function req(method, url, name, traffic, trend, counter, params = {}, body) {
  const res = http.request(method, url, body, {
    timeout: REQ_TIMEOUT,
    ...params,
    tags: { name, traffic, ...(params.tags || {}) },
  });
  trend.add(res.timings.duration);
  counter.add(1);
  if (res.status >= 500) fiveXX.add(1, { name });
  if (res.status === 0) connErrors.add(1, { name });
  return res;
}

function jsonHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers };
}

// ---- flows ----
export default function () {
  const roll = Math.random();
  if (roll < 0.6) doBrowse();
  else if (roll < 0.9) doAttempt();
  else doPoll();
}

function doBrowse() {
  const res = req('GET', BASE_URL + PATHS.browse, 'GET /', 'browse', tBrowse, cBrowse);
  check(res, { 'browse 200': (r) => r.status === 200 });
  sleep(jitter(__ENV.SLEEP_BROWSE || 5));
}

function doAttempt() {
  // 1) login — user thật, credentials demo (auth-svc: 200 {user, accessToken, refreshToken})
  const loginRes = req(
    'POST',
    BASE_URL + PATHS.login,
    'POST /api/auth/login',
    'attempt',
    tLogin,
    cLogin,
    jsonHeaders(''),
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
  );
  const loginOk = check(loginRes, { 'login 200': (r) => r.status === 200 });
  sleep(jitter(0.5));

  if (loginOk) {
    try {
      const body = loginRes.json();
      vuToken = (body && body.accessToken) || '';
    } catch (e) {
      vuToken = ''; // body lạ — bỏ qua flow này, iteration sau thử lại
    }
  } else {
    vuToken = '';
  }
  if (!vuToken) {
    sleep(jitter(__ENV.SLEEP_FLOW || 6));
    return;
  }

  // 2) speech-token (fake mode TTL 10 phút — không key Azure thật khi GRADING_PROVIDER=fake)
  const stRes = req(
    'POST',
    BASE_URL + PATHS.speechToken,
    'POST /ai/v1/speech-token',
    'attempt',
    tSpeech,
    cSpeech,
    jsonHeaders(vuToken),
  );
  check(stRes, { 'speech-token 200': (r) => r.status === 200 });
  sleep(jitter(0.5));

  // 3) enqueue grading job — 202 { jobId } (async contract §3.5 in miniature;
  //    kind=speaking có provider trong fake mode)
  const jobRes = req(
    'POST',
    BASE_URL + PATHS.jobs,
    'POST /ai/v1/grading/jobs',
    'attempt',
    tJobPost,
    cJobPost,
    jsonHeaders(vuToken),
    JSON.stringify({ attemptId: mkAttemptId(), kind: 'speaking', prompt: PROMPT }),
  );
  const jobOk = check(jobRes, { 'job 202': (r) => r.status === 202 });
  if (jobOk) {
    try {
      const j = jobRes.json();
      if (j && j.jobId) {
        jobRing.push(j.jobId);
        if (jobRing.length > RING_CAP) jobRing.shift();
      }
    } catch (e) {
      // body không parse được — bỏ qua, không giết iteration
    }
  }
  sleep(jitter(__ENV.SLEEP_FLOW || 6));
}

function doPoll() {
  if (jobRing.length === 0 || !vuToken) {
    doBrowse(); // VU chưa có job/token (iteration đầu) — rơi về browse, giữ shape 60/30/10
    return;
  }
  const id = jobRing[Math.floor(Math.random() * jobRing.length)];
  const res = req(
    'GET',
    `${BASE_URL}${PATHS.jobs}/${id}`,
    'GET /ai/v1/grading/jobs/:id',
    'poll',
    tJobPoll,
    cJobPoll,
    { headers: { Authorization: `Bearer ${vuToken}` } },
  );
  check(res, { 'poll 200': (r) => r.status === 200 });
  sleep(jitter(__ENV.SLEEP_POLL || 5));
}

// ---- lifecycle ----
export function setup() {
  // Fail-fast: gateway/shell chưa sống thì abort TRƯỚC khi 1000 VU bấm vào.
  const res = http.get(BASE_URL + PATHS.browse, {
    timeout: REQ_TIMEOUT,
    tags: { name: 'setup GET /', traffic: 'setup' },
  });
  if (res.status !== 200) {
    throw new Error(
      `setup: ${BASE_URL}${PATHS.browse} trả status=${res.status} (mong 200) — boot compose (orca.yaml run.compose) + e2e PASS trước khi soak`,
    );
  }
}

export function handleSummary(data) {
  const m = (name) => data.metrics[name] || {};
  const n1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : '—');
  const n0 = (v) => (typeof v === 'number' ? Math.round(v) : '—');
  const row = (label, dur, cnt) =>
    `| ${label} | ${n1(m(dur).med)} | ${n1(m(dur)['p(95)'])} | ${n1(m(dur).avg)} | ${n1(m(cnt).rate)} | ${n1(m(dur).max)} |`;

  const checks = m('checks');
  const total = m('http_reqs');

  const lines = [
    '',
    '## S1 baseline summary — paste vào docs/runbooks/s1-baseline.md',
    '',
    `Run: ${new Date().toISOString()} · BASE_URL=${BASE_URL} · VUs=${VUS} · soak=${__ENV.SOAK || '15m'} (ramp ${__ENV.RAMP_UP || '2m'})`,
    '',
    '| Endpoint | p50 (ms) | p95 (ms) | avg (ms) | rps | max (ms) |',
    '|---|---|---|---|---|---|',
    row('GET / (browse)', 's1_browse_ms', 's1_browse_reqs'),
    row('POST /api/auth/login', 's1_login_ms', 's1_login_reqs'),
    row('POST /ai/v1/speech-token', 's1_speech_ms', 's1_speech_reqs'),
    row('POST /ai/v1/grading/jobs', 's1_job_post_ms', 's1_job_post_reqs'),
    row('GET /ai/v1/grading/jobs/:id (poll)', 's1_job_poll_ms', 's1_job_poll_reqs'),
    '',
    `- Tổng requests: ${n0(total.count)} (≈${n1(total.rate)} rps)`,
    `- 5xx: ${n0(m('s1_5xx').count)} (gate ==0) · conn errors: ${n0(m('s1_conn_errors').count)} (gate ==0)`,
    `- checks pass: ${checks.rate != null ? `${Math.round(checks.rate * 1000) / 10}%` : '—'} (gate >99%)`,
    '',
  ];
  return { stdout: lines.join('\n') + '\n' };
}
