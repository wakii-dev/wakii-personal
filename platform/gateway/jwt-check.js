// ============================================================================
// jwt-check.js — gateway dual-issuer presence check (Slice 2 Task 3, master
// plan §15 T3; WAKII-MASTER-PLAN §4 platform/gateway/jwt-check.js).
//
// Biến thể CHỌN: auth_request → sidecar nhỏ (file này), KHÔNG phải njs —
// quyết định platform (ADR-0005 fail-closed + conventions/08 rule 4):
//   • nginx:1.27-alpine stock KHÔNG mang module njs — biến thể njs đòi image
//     gateway riêng (rebuild + drift với upstream); auth_request là module
//     chuẩn có sẵn (verified: nginx -V | grep auth_request_module).
//   • Gateway VẪN không phải biên bảo mật (token-contract.md §6): sidecar
//     decode-only — kiểm ISSUER + exp, KHÔNG verify signature. Verify thật
//     (HS256 JWT_SECRET hoặc Firebase RS256) thuộc về từng service / auth-bridge.
//   • Fail-closed: header thiếu / JWT hỏng / issuer lạ / hết hạn / sidecar
//     chết (auth_request 503) → request KHÔNG qua gateway.
//
// Issuer chấp nhận — dual-issuer transition S2–S6 + issuer v2 đang sống:
//   • "auth-mock"                                    — token v2 epic auth-real (shell + e2e đang dùng —
//                                                    token-contract §1 pin; bỏ = break hiện trạng, DoD e)
//   • "wakii-auth"                                   — token S2 (auth-svc /v1/*, auth-bridge exchange)
//   • "https://securetoken.google.com/<FB_PROJECT>"  — Firebase ID token (legacy apps, đến S6)
//
// API (chỉ trong mạng compose — jwt-check KHÔNG expose port ra host):
//   GET /check    — target của nginx auth_request: 204 chấp nhận | 401 từ chối
//   GET /healthz  — compose healthcheck (gateway depends_on service_healthy)
// ============================================================================

'use strict';

const http = require('node:http');

const PORT = Number(process.env.PORT || '8092');
// FB_PROJECT_ID (ENRICH captain S2-T3): SET → iss phải khớp exact
// `https://securetoken.google.com/<project>` (strict, cutover); UNSET → DEV mode —
// chấp nhận MỌI issuer `https://securetoken.google.com/*` (signature vẫn là việc
// của service/lớp 2 — presence check chỉ là noise-guard) + warn lúc boot.
// CHỜ-BẠN #2 (goal-state): project thật biết lúc cutover Task 5.
const FB_PROJECT_ID = (process.env.FB_PROJECT_ID || '').trim();
const FB_ISSUER_PREFIX = 'https://securetoken.google.com/';
const FB_ISSUER = FB_PROJECT_ID ? FB_ISSUER_PREFIX + FB_PROJECT_ID : null;
const WAKII_ISSUER = 'wakii-auth'; // trùng sessions.ts (auth-svc S2) — đổi 2 nơi cùng commit
const AUTH_MOCK_ISSUER = 'auth-mock'; // issuer v2 PINNED (token-contract §1 — shell/e2e đang sống)

function base64UrlDecode(segment) {
  return Buffer.from(segment, 'base64url');
}

/**
 * Presence check decode-only: trả iss/exp/sub hợp lệ hay không.
 * KHÔNG verify signature — layer 2 (từng service) là biên bảo mật thật.
 * @param fbProject project Firebase đang cấu hình; null/'' = DEV mode (mọi issuer
 *                  securetoken.google.com/* đều pass — signature là việc lớp 2).
 */
function presenceCheck(authHeader, nowMs, fbProject = FB_PROJECT_ID) {
  if (typeof authHeader !== 'string') return false;
  const m = /^Bearer[ ]+(\S+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const parts = m[1].split('.');
  if (parts.length !== 3) return false; // header.payload.signature
  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch {
    return false; // payload không parse được = garbage
  }
  if (payload === null || typeof payload !== 'object') return false;
  const iss = payload.iss;
  if (iss === AUTH_MOCK_ISSUER || iss === WAKII_ISSUER) {
    // issuer v2 + S2 — ok, rơi xuống check exp/sub
  } else {
    const issFirebase = fbProject
      ? iss === FB_ISSUER_PREFIX + fbProject
      : typeof iss === 'string' && iss.startsWith(FB_ISSUER_PREFIX);
    if (!issFirebase) return false;
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= (nowMs ?? Date.now())) return false;
  if (typeof payload.sub !== 'string' || payload.sub === '') return false;
  return true;
}

function send(res, status, body) {
  if (body === undefined) {
    res.writeHead(status);
    res.end();
    return;
  }
  const data = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(data);
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    send(res, 200, { status: 'ok' });
    return;
  }
  if (req.method !== 'GET' || (req.url !== '/check' && req.url !== '/check/')) {
    send(res, 404, { error: { code: 'NOT_FOUND', message: 'Not found', requestId: null, details: null } });
    return;
  }
  // auth_request subrequest mang nguyên header của request gốc — chỉ cần Authorization
  const ok = presenceCheck(req.headers.authorization);
  if (ok) {
    send(res, 204);
  } else {
    // 401 trần (không envelope) — gateway bọc bằng @unauthorized qua error_page
    send(res, 401);
  }
});

// node:test đích thân module — export để test matrix 204/204/401/401 không cần listen
module.exports = { presenceCheck, FB_ISSUER, FB_ISSUER_PREFIX, WAKII_ISSUER };

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    // conventions/03 — JSON log 1 dòng (sidecar không pino: 0-dep platform component)
    if (!FB_PROJECT_ID) {
      process.stdout.write(
        `${JSON.stringify({ ts: new Date().toISOString(), level: 'warn', service: 'jwt-check', msg: 'FB_PROJECT_ID unset — DEV mode: accepts any securetoken.google.com/* issuer (strict iss/aud at cutover, CHỜ-BẠN #2)' })}\n`,
      );
    }
    process.stdout.write(
      `${JSON.stringify({ ts: new Date().toISOString(), level: 'info', service: 'jwt-check', msg: 'listening', port: PORT, firebaseIssuer: FB_ISSUER ?? `${FB_ISSUER_PREFIX}* (dev mode)`, wakiiIssuer: WAKII_ISSUER })}\n`,
    );
  });
}
