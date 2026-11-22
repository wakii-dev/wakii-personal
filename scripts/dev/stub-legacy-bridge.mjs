// stub-legacy-bridge.mjs — legacy bridge GIẢ cho rollback drill S3a (T7) local.
//
// ⚠️ KHÔNG dùng ngoài local drill / dev — đây KHÔNG phải legacy doltech thật
// (legacy CHƯA có endpoint này — seam ADR-0008, docs/runbooks/s3a-cutover.md §0/§4).
// Contract khớp `services/exams-svc/src/sync/legacy-bridge.ts` (HttpLegacyBridge):
//   POST /v1/legacy/exams/mirror-submissions  → { mirrored: true }   (dual-write mirror)
//   GET  /v1/legacy/exams/counts              → { attempts, results } (reconciliation)
//   GET  /v1/legacy/exams/attempts?limit=N    → sample array          (reconciliation)
//   GET  /v1/legacy/exams/attempts/:id        → 200 view | 404        (reads 'legacy')
// Data giữ in-memory Map — restart stub = reset (drill khởi động stub mới mỗi pass).
//
// Chạy:  node scripts/dev/stub-legacy-bridge.mjs 3099
// exams-svc (container) trỏ EXAMS_LEGACY_BRIDGE_URL=http://host.docker.internal:3099.
import { createServer } from 'node:http';

const port = Number(process.argv[2] || 3099);
const attempts = new Map();

const server = createServer((req, res) => {
  const ok = (b) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(b));
  };
  if (req.method === 'POST' && req.url === '/v1/legacy/exams/mirror-submissions') {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      const p = JSON.parse(b);
      attempts.set(p.attemptId, p); // upsert idempotent theo attemptId (contract bridge)
      console.log(JSON.stringify({ level: 'info', msg: 'mirrored', attemptId: p.attemptId, total: attempts.size }));
      ok({ mirrored: true });
    });
  } else if (req.url === '/v1/legacy/exams/counts') {
    ok({ attempts: attempts.size, results: attempts.size });
  } else if (req.url?.startsWith('/v1/legacy/exams/attempts?')) {
    ok(
      [...attempts.values()].map((p) => ({
        attemptId: p.attemptId,
        status: 'scored',
        submittedAt: p.submittedAt ?? null,
        rawScore: 0,
      })),
    );
  } else if (req.url?.startsWith('/v1/legacy/exams/attempts/')) {
    // ĐÚNG shape AttemptView (legacy-bridge.ts getAttempt contract — field `id`,
    // không phải attemptId như sample list) — bridge map thẳng vào toAttemptView.
    const a = attempts.get(req.url.split('/').pop());
    res.statusCode = a ? 200 : 404;
    ok(a ? { id: a.attemptId, status: 'scored', submittedAt: a.submittedAt ?? null } : { error: 'NOT_FOUND' });
  } else {
    res.statusCode = 404;
    ok({ error: 'NOT_FOUND' });
  }
});

server.listen(port, () => {
  console.log(JSON.stringify({ level: 'info', msg: 'stub legacy bridge listening', port }));
});
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => process.exit(0));
}
