// scripts/load/s3a-exam-session.k6.js — load-gen exam-session-svc WS (S3a-T7).
//
// ⚠️ STAGING-ONLY: script bắn 10k WS connections + autosave draft.diff vào
// exam-session-svc — KHÔNG chạy trên môi trường exam thật, KHÔNG kèm kỳ thi thật
// (R5 gate CHỜ-BẠN — docs/runbooks/s3a-cutover.md §3). Load-gen chỉ diễn ra khi
// stack staging đã khoá scope và có on-call.
//
// Model exam-day (master plan §16 T5 Step 3 + Appendix C, cùng model với
// services/exam-session-svc/cmd/loadtest — harness Go song hành):
//   - start-herd: 10k connects với ramp 28 handshakes/s (≈6 phút)
//   - steady: mỗi conn gửi 1 draft.diff mỗi 60s → 10k × 1/60s ≈ 167 msg/s
//     (autosave buffer 5s/50 flush → topic session-events ≈ 140–170 msg/s)
//
// ⚠️ HANDSHAKE GUARD: exam-session-svc rate-limit 10 handshakes/s/IP (burst 40)
// — load-gen từ ít IP PHẢI nới trước khi bấm (restart exam-session-svc):
//   HANDSHAKE_RATE=50 HANDSHAKE_BURST=200 docker compose up -d exam-session-svc
//   (compose env `${HANDSHAKE_RATE:-10}` — exam-day giữ default, load-gen nới)
//
// Chạy (API `k6/ws` blocking — có từ k6 cũ tới v2; đã smoke trên k6 v2.2.0):
//   # smoke local (~1 phút, chứng minh script + protocol sống):
//   k6 run -e VUS=5 -e RAMP_HERD=5 -e SOAK_SECS=30 -e DRAFT_INTERVAL=2 \
//          scripts/load/s3a-exam-session.k6.js
//   # full model 10k (STAGING-ONLY — xem banner trên):
//   k6 run -e TOKEN_MODE=mint -e JWT_SECRET=<secret> scripts/load/s3a-exam-session.k6.js
// So sánh số liệu với Go harness: `go run ./cmd/loadtest -secret <JWT_SECRET> …`
//
// TOKEN_MODE:
//   login (mặc định) — login thật qua gateway (auth-svc, iss=wakii-auth) —
//     path e2e realistic; NHƯNG scrypt ≈100ms/login CPU-bound (§15) → ở ramp cao
//     login sẽ thành nút cổ chai TRƯỚC khi WS thành nút cổ chai.
//   mint — tự mint HS256 (cùng shape với cmd/loadtest mintToken: sub uuid cố định,
//     iss=wakii-auth, exp +2h) — cần JWT_SECRET; KHÔNG dùng secret thật ngoài staging.
//
// Kết quả in qua handleSummary — paste vào docs/runbooks/s3a-cutover.md (mục
// load-gen) khi chạy staging thật. Gates: zero connect-fail · zero error-frame ·
// checks >99% · ack/sent ≥ 0.9 (ngưỡng aligned với cmd/loadtest exit rule).

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend, Rate } from 'k6/metrics';
// k6 v2+ : `k6/websockets` · k6 v0.5x–v1.x : đổi dòng dưới thành `k6/net/websockets`
// (cùng API WebSocket — chỉ khác đường module; đã smoke trên k6 v2.2.0).
import ws from 'k6/ws';
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import exec from 'k6/execution';

// ---- config (env-overridable — pattern s1-baseline.k6.js) ----
const VUS = Number(__ENV.VUS || 10000); // 10k concurrent exam sessions
const RAMP_HERD = Number(__ENV.RAMP_HERD || 28); // handshakes/s — Appendix C start-herd
const SOAK_SECS = Number(__ENV.SOAK_SECS || 600); // giữ load sau ramp
const DRAFT_INTERVAL = Number(__ENV.DRAFT_INTERVAL || 60); // s giữa 2 draft.diff/conn
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
const WS_PATH = __ENV.WS_PATH || '/api/exam-session/v1/ws';
const TOKEN_MODE = __ENV.TOKEN_MODE || 'login'; // login | mint
const JWT_SECRET = __ENV.JWT_SECRET || '';
const EMAIL = __ENV.EMAIL || 'alice@demo.local';
const PASSWORD = __ENV.PASSWORD || 'demo-password';
const HOLD_SECS = Number(__ENV.HOLD_SECS || Math.min(SOAK_SECS, 300)); // mỗi conn sống bao lâu trước khi đóng (VU nối lại = iteration mới)

if (TOKEN_MODE === 'mint' && !JWT_SECRET) {
  throw new Error('TOKEN_MODE=mint cần JWT_SECRET (hoặc dùng TOKEN_MODE=login — mặc định)');
}

const rampSecs = Math.max(1, Math.ceil(VUS / RAMP_HERD)); // 10k/28 ≈ 357s herd

// ---- metrics ----
const tReady = new Trend('s3a_ws_ready_ms', true); // connect→frame 'ready' đầu tiên
const tAck = new Trend('s3a_ws_ack_ms', true); // draft.diff→ack
const cConnects = new Counter('s3a_ws_connects');
const cConnectFails = new Counter('s3a_ws_connect_fails'); // handshake fail/429/400/token hỏng
const cDrafts = new Counter('s3a_ws_drafts_sent');
const cAcks = new Counter('s3a_ws_acks');
const cErrFrames = new Counter('s3a_ws_error_frames'); // frame type=error từ server
const cUnexpected = new Counter('s3a_ws_unexpected_close');
const ackRate = new Rate('s3a_ws_ack_rate'); // threshold-rate trên sample per-draft

export const options = {
  scenarios: {
    exam_sessions: {
      executor: 'ramping-vus',
      startVUs: 0,
      gracefulRampDown: '30s',
      stages: [
        { duration: `${rampSecs}s`, target: VUS }, // start-herd 28 hs/s → 10k
        { duration: `${SOAK_SECS}s`, target: VUS }, // steady state
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    s3a_ws_connect_fails: ['count==0'],
    s3a_ws_error_frames: ['count==0'],
    s3a_ws_unexpected_close: ['count==0'],
    's3a_ws_ready_ms': ['p(95)<500'],
    's3a_ws_ack_ms': ['p(95)<200'],
    s3a_ws_ack_rate: ['rate>0.9'], // ≥90% draft có ack (aligned cmd/loadtest exit rule)
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};

// ---- helpers ----
function mkUuid() {
  // server bắt attemptId uuid-parse được (session.go: uuid.Parse) — v4 từ k6/crypto.
  // k6 v2: randomBytes trả ArrayBuffer → bọc Uint8Array trước.
  const b = new Uint8Array(crypto.randomBytes(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function b64urlJson(obj) {
  return encoding.b64encode(JSON.stringify(obj), 'url').replace(/=+$/, ''); // strip padding == rawurl (JWT segment)
}

function mintToken() {
  // cùng shape cmd/loadtest mintToken — iss trong allowlist session.go
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlJson({ alg: 'HS256', typ: 'JWT' });
  const payload = b64urlJson({
    sub: '22222222-2222-4222-8222-222222222222',
    iss: 'wakii-auth',
    iat: now,
    exp: now + 2 * 3600,
  });
  const sig = crypto.hmac('sha256', JWT_SECRET, `${head}.${payload}`, 'binary');
  return `${head}.${payload}.${encoding.b64encode(sig, 'url').replace(/=+$/, '')}`;
}

let vuToken = ''; // per-VU cache (module scope = context riêng từng VU)
function getToken() {
  if (TOKEN_MODE === 'mint') {
    if (!vuToken) vuToken = mintToken();
    return vuToken;
  }
  if (vuToken) return vuToken;
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '10s', tags: { name: 'POST /api/auth/login', traffic: 'session' } },
  );
  check(res, { 'login 200': (r) => r.status === 200 });
  if (res.status === 200) {
    try {
      vuToken = res.json().accessToken || '';
    } catch (e) {
      vuToken = '';
    }
  }
  return vuToken;
}

// ---- kịch bản: 1 iteration = 1 exam session sống HOLD_SECS rồi đóng ----
// API `k6/ws` (blocking): ws.connect giữ conn đến khi socket đóng — đúng model
// session dài (API `k6/websockets` của k6 v2 defer event qua cuối iteration —
// không giữ được conn dài, đã probe và bỏ).
export default function () {
  const token = getToken();
  if (!token) {
    cConnectFails.add(1);
    sleep(1);
    return;
  }
  const url = `${BASE_URL.replace(/^http/, 'ws')}${WS_PATH}?attemptId=${mkUuid()}&token=${encodeURIComponent(token)}`;
  const t0 = Date.now();
  let readyAt = 0;
  let connected = false;
  let draftSeq = 0; // số draft ĐÃ GỬI
  let ackedSeq = -1; // ack in-order 1:1 per conn (gorilla writePump tuần tự)
  const pendingAt = {}; // draftSeq → ts gửi (đo ack latency)

  try {
    ws.connect(
      url,
      {},
      (socket) => {
        connected = true;
        cConnects.add(1);
        socket.on('message', (m) => {
          let msg;
          try {
            msg = JSON.parse(m);
          } catch (e) {
            return;
          }
          if (msg.type === 'ready') {
            if (!readyAt) {
              readyAt = Date.now();
              tReady.add(readyAt - t0);
            }
          } else if (msg.type === 'ack') {
            ackedSeq++;
            cAcks.add(1);
            ackRate.add(true);
            const sent = pendingAt[ackedSeq];
            if (sent) tAck.add(Date.now() - sent);
          } else if (msg.type === 'error') {
            cErrFrames.add(1);
          }
        });
        // draft.diff định kỳ — model autosave (1 event/conn/interval ≈ 167 msg/s @10k)
        socket.setInterval(() => {
          pendingAt[draftSeq] = Date.now();
          socket.send(
            JSON.stringify({
              type: 'draft.diff',
              events: [
                {
                  questionUuid: `q-${exec.vu.idInTest % 500}`,
                  payload: `draft-${draftSeq}`,
                  seq: draftSeq,
                },
              ],
            }),
          );
          draftSeq++;
          cDrafts.add(1);
        }, DRAFT_INTERVAL * 1000);
        socket.setTimeout(() => socket.close(), HOLD_SECS * 1000);
      },
    );
  } catch (e) {
    cConnectFails.add(1);
    ackRate.add(false);
    sleep(1);
    return;
  }
  if (!connected) {
    // handshake bị từ chối (401 token hỏng / 400 attemptId lệch / 429 rate-limit):
    // k6/ws KHÔNG throw, chỉ bỏ qua callback — phát hiện bằng flag.
    cConnectFails.add(1);
    ackRate.add(false);
    sleep(1);
    return;
  }
  // đóng giữa chừng với draft chưa ack → đếm đủ vào ack-rate (đúng nghĩa per-draft)
  const missing = draftSeq - (ackedSeq + 1);
  for (let i = 0; i < missing; i++) ackRate.add(false);
  sleep(0.5); // nhịp nối lại giữa 2 session của cùng VU
}

// ---- lifecycle ----
export function setup() {
  // fail-fast TRƯỚC khi herd bấm vào: token path + exam-session readyz.
  // LƯU Ý: gateway auth-gate TOÀN BỘ /api/exam-session/* (jwt-check presence —
  // kể cả readyz/healthz) → probe PHẢI mang token, không GET naked được.
  let token = '';
  if (TOKEN_MODE === 'mint') {
    token = mintToken();
  } else {
    const res = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ email: EMAIL, password: PASSWORD }),
      { headers: { 'Content-Type': 'application/json' }, timeout: '10s' },
    );
    check(res, { 'setup login 200': (r) => r.status === 200 });
    if (res.status !== 200) throw new Error('setup: login thất bại — kiểm tra auth-svc');
    token = res.json().accessToken || '';
  }
  const ready = http.get(`${BASE_URL}/api/exam-session/readyz`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: '10s',
  });
  if (ready.status !== 200) {
    throw new Error(
      `setup: ${BASE_URL}/api/exam-session/readyz → ${ready.status} — boot compose + kiểm tra exam-session-svc trước khi load-gen`,
    );
  }
  console.log(
    `STAGING-ONLY load-gen: VUs=${VUS} ramp=${rampSecs}s (≈${RAMP_HERD} hs/s) soak=${SOAK_SECS}s ` +
      `draft=${DRAFT_INTERVAL}s hold=${HOLD_SECS}s token=${TOKEN_MODE} — ` +
      'đảm bảo HANDSHAKE_RATE/BURST đã nới trên exam-session-svc!',
  );
}

export function handleSummary(data) {
  // k6 v2: values nằm dưới .values (data.metrics[name].values.{count,rate,med,p(95),...})
  const m = (name) => data.metrics[name]?.values || {};
  const n1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : '—');
  const n0 = (v) => (typeof v === 'number' ? Math.round(v) : '—');
  const checks = m('checks');
  const lines = [
    '',
    '## S3a exam-session WS summary — paste vào runbook s3a-cutover (mục load-gen)',
    '',
    `Run: ${new Date().toISOString()} · BASE_URL=${BASE_URL} · VUs=${VUS} · ramp=${rampSecs}s (≈${RAMP_HERD} hs/s) · soak=${SOAK_SECS}s · draft=${DRAFT_INTERVAL}s · hold=${HOLD_SECS}s · token=${TOKEN_MODE}`,
    '',
    '| Metric | p50 (ms) | p95 (ms) | avg (ms) | max (ms) |',
    '|---|---|---|---|---|',
    `| WS connect→ready | ${n1(m('s3a_ws_ready_ms').med)} | ${n1(m('s3a_ws_ready_ms')['p(95)'])} | ${n1(m('s3a_ws_ready_ms').avg)} | ${n1(m('s3a_ws_ready_ms').max)} |`,
    `| draft.diff→ack | ${n1(m('s3a_ws_ack_ms').med)} | ${n1(m('s3a_ws_ack_ms')['p(95)'])} | ${n1(m('s3a_ws_ack_ms').avg)} | ${n1(m('s3a_ws_ack_ms').max)} |`,
    '',
    `- connects: ${n0(m('s3a_ws_connects').count)} · connect-fails: ${n0(m('s3a_ws_connect_fails').count)} (gate ==0)`,
    `- drafts sent: ${n0(m('s3a_ws_drafts_sent').count)} · acks: ${n0(m('s3a_ws_acks').count)} · ack-rate: ${n1((m('s3a_ws_ack_rate').rate || 0) * 100)}% (gate >90%)`,
    `- error frames: ${n0(m('s3a_ws_error_frames').count)} (gate ==0) · unexpected closes: ${n0(m('s3a_ws_unexpected_close').count)} (gate ==0)`,
    `- checks pass: ${checks.rate != null ? `${Math.round(checks.rate * 1000) / 10}%` : '—'} (gate >99%)`,
    '',
    '⚠️ STAGING-ONLY — kết quả không thay thế soak 6 tuần/zero-diff của runbook §1.',
    '',
  ];
  return { stdout: lines.join('\n') + '\n' };
}
