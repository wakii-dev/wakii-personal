// routes/grading.ts — S1 surfaces: speech-token (short-lived, never long-lived
// keys to browser — §3.3) + grading jobs (enqueue → provider → status, the
// §3.5 async contract in miniature). Persistence: in-memory for the S1
// opening; lands in Postgres schema ai_grading when report-svc ingest wiring
// arrives (next batch) — marked TODO-PERSIST, not forgotten.
import type { FastifyInstance } from 'fastify';
import { randomUUID, createHmac } from 'node:crypto';
import { resolveProvider } from '../grading/external.js';
import type { GradingKind } from '../grading/provider.js';

interface JobRecord {
  id: string;
  attemptId: string;
  kind: GradingKind;
  status: 'queued' | 'done' | 'failed';
  result?: { score: number; subscores: Record<string, number> };
  error?: string;
  provider?: string;
  createdAt: string;
}

export function registerGradingRoutes(app: FastifyInstance, store: Map<string, JobRecord>) {
  const providers = resolveProvider(process.env);

  // Short-lived speech token. Fake mode (no AZURE key) returns a dev token so
  // the FE flow is fully exercisable without secrets.
  app.post('/ai/v1/speech-token', async (_req, reply) => {
    const ttlSec = 600;
    const key = process.env.AZURE_SPEECH_KEY;
    if (!key) {
      return {
        mode: 'fake',
        token: `dev-${createHmac('sha256', 'dev-only').update(randomUUID()).digest('hex').slice(0, 24)}`,
        expiresIn: ttlSec,
        note: 'AZURE_SPEECH_KEY chưa có — token dev, không dùng được với Azure thật',
      };
    }
    // Real path: Azure Speech REST issue token (region-scoped, TTL ≤10min).
    // Wiring with first real key; surface locked now.
    void key;
    return reply.code(501).send({ error: { code: 'NOT_WIRED', message: 'real token issuance lands with first AZURE_SPEECH_KEY' } });
  });

  app.post<{ Body: { attemptId: string; kind: GradingKind; prompt: string; audioRef?: string; text?: string } }>(
    '/ai/v1/grading/jobs',
    async (req, reply) => {
      const { attemptId, kind, prompt, audioRef, text } = req.body ?? ({} as any);
      if (!attemptId || !kind || !prompt) {
        return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'attemptId, kind, prompt là bắt buộc' } });
      }
      const provider = providers.find((p) => p.kinds.includes(kind));
      if (!provider) {
        return reply.code(422).send({ error: { code: 'NO_PROVIDER', message: `không có provider cho kind="${kind}" (mode=${process.env.GRADING_PROVIDER ?? 'fake'})` } });
      }
      const job: JobRecord = { id: randomUUID(), attemptId, kind, status: 'queued', createdAt: new Date().toISOString() };
      store.set(job.id, job);
      // Process async — 202 contract in miniature (§3.5): accepted now, result by handle.
      void provider
        .grade({ kind, prompt, audioRef, text })
        .then((out) => {
          job.status = 'done';
          job.provider = provider.name;
          job.result = { score: out.score, subscores: out.subscores };
        })
        .catch((e: Error) => {
          job.status = 'failed';
          job.error = e.message.slice(0, 200);
        });
      return reply.code(202).send({ jobId: job.id, status: job.status, provider: provider.name });
    }
  );

  app.get<{ Params: { id: string } }>('/ai/v1/grading/jobs/:id', async (req, reply) => {
    const job = store.get(req.params.id);
    if (!job) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'job không tồn tại (in-memory store — TODO-PERSIST)' } });
    return job;
  });
}
