// legacy-mirror.ts — dual-write mirror consumer (S3a T6 Step 2): group
// `exams-legacy-mirror` đọc `exam-events`, filter CHỈ `exam.submitted`, POST
// sang legacy qua bridge. Port Y HỆT pattern scoring/worker.ts (conventions/09
// rule 5/6/7): manual commit sau khi mirror xong; retry ×3 in-memory → hết lượt
// message gốc + metadata vào `task-events.dlq`; idempotent theo attempt
// (recordMirrored ON CONFLICT DO NOTHING + bridge upsert — replay broker là
// mặc định).
//
// ROLLBACK (T7 Step 2): `dualWriteOn()` được check PER-MESSAGE → flag off =
// consumer vẫn chạy nhưng no-op + commit (không DLQ, không mất offset) — bật
// lại không cần rewind. KHÔNG mirror khi flag off (default — captain DoD).
import { Kafka, type Consumer, type Kafka as KafkaType } from 'kafkajs';
import type { LogFn } from '../types/log.js';
import type { MirrorSubmissionPayload } from './legacy-bridge.js';
import { EXAM_EVENTS_TOPIC } from '../outbox-relay.js';

export const MIRROR_GROUP = 'exams-legacy-mirror';
export const DLQ_TOPIC = 'task-events.dlq'; // DLQ chung boilerplate (conventions/09 rule 7)
const RETRY_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 200;
const CONNECT_RETRY_MS = 5000;

/** Envelope exam-events (exam-events.md) — chỉ `exam.submitted` được mirror. */
interface Envelope {
  schemaVersion?: number;
  id?: string;
  type?: string;
  occurredAt?: string;
  payload?: {
    attemptId?: unknown;
    submissionId?: unknown;
    formId?: unknown;
    vertical?: unknown;
    userId?: unknown;
    answerCount?: unknown;
    submittedAt?: unknown;
    [k: string]: unknown;
  };
}

export interface MirrorDeps {
  /** Flag check PER-MESSAGE — rollback = flag off là instant (không restart worker). */
  dualWriteOn(): boolean;
  bridge: {
    mirrorSubmission(payload: MirrorSubmissionPayload): Promise<void>;
  };
  /** Log mirror thành công (exams.legacy_mirror_log — idempotent theo attempt). */
  recordMirrored(attemptId: string, submissionId: string): Promise<void>;
  dlq: { send(value: string): Promise<void> };
  commit(): Promise<void>; // offset commit — CHỈ sau khi mirror + log xong
  log: LogFn;
  delay?(ms: number): Promise<void>;
}

/** Xử lý 1 message thô — pure logic cho unit test (không cần broker). */
export async function handleMirrorMessage(raw: string, deps: MirrorDeps): Promise<void> {
  const delay = deps.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let envelope: Envelope;
  try {
    envelope = JSON.parse(raw) as Envelope;
  } catch {
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_json' }, original: raw }));
    await deps.commit();
    return;
  }

  // Filter-by-type (exam-events.md) — type khác: KHÔNG mirror, vẫn commit.
  if (envelope.type !== 'exam.submitted') {
    await deps.commit();
    return;
  }

  // Rollback path (T7 Step 2) — flag off: no-op + commit, KHÔNG DLQ (message
  // không phải lỗi; khi bật lại, offset đã chạy qua → attempt đó không mirror.
  // Chấp nhận được: flag off nghĩa là đã ROLLBACK về legacy-authoritative —
  // attempt mới sinh ra SAU rollback chỉ tồn tại ở 1 phía; runbook ghi rõ cửa
  // sổ này (cần replay outbox nếu muốn mirror lùi lại).
  if (!deps.dualWriteOn()) {
    await deps.commit();
    return;
  }

  // formId + vertical là payload BẮT BUỘC của exam.submitted (exam-events.md)
  // — shape lệch hợp đồng → DLQ, không retry vô nghĩa.
  const attemptId = typeof envelope.payload?.attemptId === 'string' ? envelope.payload.attemptId : null;
  const submissionId =
    typeof envelope.payload?.submissionId === 'string' ? envelope.payload.submissionId : null;
  const formId = typeof envelope.payload?.formId === 'string' ? envelope.payload.formId : null;
  const vertical = typeof envelope.payload?.vertical === 'string' ? envelope.payload.vertical : null;
  if (!attemptId || !submissionId || !formId || !vertical) {
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_payload' }, original: envelope }));
    await deps.commit();
    return;
  }

  const payload: MirrorSubmissionPayload = {
    attemptId,
    submissionId,
    formId,
    vertical,
    ...(typeof envelope.payload?.userId === 'string' ? { userId: envelope.payload.userId } : {}),
    ...(typeof envelope.payload?.answerCount === 'number' ? { answerCount: envelope.payload.answerCount } : {}),
    ...(typeof envelope.payload?.submittedAt === 'string' ? { submittedAt: envelope.payload.submittedAt } : {}),
  };

  // Retry ×3 in-memory (rule 7) — lỗi bridge tạm thì qua; hết lượt → DLQ + commit.
  let lastErr: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      await deps.bridge.mirrorSubmission(payload);
      await deps.recordMirrored(attemptId, submissionId);
      await deps.commit();
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_ATTEMPTS) await delay(RETRY_BACKOFF_MS * attempt);
    }
  }

  deps.log('error', 'legacy mirror failed after retries — to DLQ', {
    envelopeId: envelope.id,
    attemptId,
    err: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
  await deps.dlq.send(
    JSON.stringify({
      dlq: { reason: 'mirror_failed_after_retries', error: String(lastErr) },
      original: envelope,
    }),
  );
  await deps.commit();
}

export class LegacyMirrorWorker {
  private readonly kafka: KafkaType;
  private consumer: Consumer | null = null;
  private stopped = false;

  constructor(
    private readonly brokers: string[],
    private readonly deps: Pick<MirrorDeps, 'dualWriteOn' | 'bridge' | 'recordMirrored' | 'dlq'>,
    private readonly log: LogFn,
  ) {
    this.kafka = new Kafka({ clientId: 'exams-svc-legacy-mirror', brokers });
  }

  /** Connect + subscribe + run — lazy/retry (conventions/09 rule 1), mirror của
   *  ScoringWorker.start (UNKNOWN_TOPIC_OR_PARTITION retriable — pattern CI). */
  async start(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: MIRROR_GROUP });
    while (!this.stopped) {
      try {
        await consumer.connect();
        break;
      } catch (err) {
        this.log('warn', 'legacy-mirror consumer connect failed — retry', {
          err: err instanceof Error ? err.message : String(err),
        });
        await new Promise<void>((r) => setTimeout(r, CONNECT_RETRY_MS));
      }
    }
    if (this.stopped) return;
    this.consumer = consumer;

    while (!this.stopped) {
      try {
        await consumer.subscribe({ topic: EXAM_EVENTS_TOPIC, fromBeginning: true });
        await consumer.run({
          autoCommit: false, // manual commit SAU khi mirror xong (rule 5)
          eachMessage: async ({ topic, partition, message }) => {
            await handleMirrorMessage(message.value?.toString() ?? '', {
              ...this.deps,
              commit: async () => {
                await consumer.commitOffsets([
                  { topic, partition, offset: (BigInt(message.offset) + 1n).toString() },
                ]);
              },
              log: this.log,
            });
          },
        });
        break;
      } catch (err) {
        this.log('warn', 'legacy-mirror consumer subscribe/run failed — retry', {
          err: err instanceof Error ? err.message : String(err),
        });
        await new Promise<void>((r) => setTimeout(r, CONNECT_RETRY_MS));
      }
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.consumer) {
      await this.consumer.disconnect();
      this.consumer = null;
    }
  }
}
