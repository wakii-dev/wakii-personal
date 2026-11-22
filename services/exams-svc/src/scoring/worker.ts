// worker.ts — exams-svc scoring worker (ONE authoritative scorer — §3.5/R3).
// Group `exams-scoring`, filter-by-type: CHỈ xử lý `exam.submitted`
// (conventions/09 rule 6 + exam-events.md) — type khác (kể cả `exam.scored` do
// chính worker emit) commit + bỏ qua. Xử lý = repo.scoreSubmission (engine +
// transform → results + status + outbox `exam.scored` trong 1 tx; idempotent
// theo results PK attempt_id — replay KHÔNG emit event thứ hai). Manual offset
// commit SAU khi DB tx xong (rule 5). Lỗi retry ×3 in-memory → hết lượt: message
// gốc + metadata vào `task-events.dlq` rồi commit (rule 7 — không block partition).
import { Kafka, type Consumer, type Kafka as KafkaType } from 'kafkajs';
import type { LogFn } from '../types/log.js';
import { EXAM_EVENTS_TOPIC } from '../outbox-relay.js';

export const SCORING_GROUP = 'exams-scoring';
export const DLQ_TOPIC = 'task-events.dlq'; // DLQ chung boilerplate (conventions/09 rule 7)
const RETRY_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 200; // ×3 in-memory — backoff ngắn (demo scale)
const CONNECT_RETRY_MS = 5000;

/** Envelope exam-events — chỉ `exam.submitted` được xử lý. */
interface Envelope {
  schemaVersion?: number;
  id?: string;
  type?: string;
  occurredAt?: string;
  payload?: { attemptId?: unknown; submissionId?: unknown; [k: string]: unknown };
}

export interface ScoringDeps {
  /** DB tx: results + status + outbox `exam.scored`. Resolve bình thường kể cả
   *  replay (idempotent — event cũ xử lại là hành vi đúng). */
  score(attemptId: string, submissionId: string): Promise<void>;
  dlq: { send(value: string): Promise<void> };
  commit(): Promise<void>; // offset commit — CHỈ gọi sau khi DB op xong
  log: LogFn;
  delay?(ms: number): Promise<void>;
}

/** Xử lý 1 message thô — pure logic cho unit test (không cần broker). */
export async function handleMessage(raw: string, deps: ScoringDeps): Promise<void> {
  const delay = deps.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let envelope: Envelope;
  try {
    envelope = JSON.parse(raw) as Envelope;
  } catch {
    // JSON hỏng — retry vô nghĩa: thẳng DLQ (message gốc + metadata) + commit.
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_json' }, original: raw }));
    await deps.commit();
    return;
  }

  // Filter-by-type (exam-events.md) — type khác: KHÔNG xử lý, vẫn commit.
  if (envelope.type !== 'exam.submitted') {
    await deps.commit();
    return;
  }

  const attemptId = typeof envelope.payload?.attemptId === 'string' ? envelope.payload.attemptId : null;
  const submissionId =
    typeof envelope.payload?.submissionId === 'string' ? envelope.payload.submissionId : null;
  if (!attemptId || !submissionId) {
    // Payload thiếu field bắt buộc — shape lệch hợp đồng: DLQ, không retry.
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_payload' }, original: envelope }));
    await deps.commit();
    return;
  }

  // Retry ×3 in-memory (conventions/09 rule 7) — lỗi DB/form tạm thì qua; hết
  // lượt → DLQ message gốc + metadata rồi commit (không requeue, không block).
  let lastErr: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      await deps.score(attemptId, submissionId);
      await deps.commit();
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_ATTEMPTS) await delay(RETRY_BACKOFF_MS * attempt);
    }
  }

  deps.log('error', 'scoring processing failed after retries — to DLQ', {
    envelopeId: envelope.id,
    attemptId,
    err: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
  await deps.dlq.send(
    JSON.stringify({
      dlq: { reason: 'processing_failed_after_retries', error: String(lastErr) },
      original: envelope,
    }),
  );
  await deps.commit();
}

export class ScoringWorker {
  private readonly kafka: KafkaType;
  private consumer: Consumer | null = null;
  private stopped = false;

  constructor(
    private readonly brokers: string[],
    private readonly deps: Pick<ScoringDeps, 'score' | 'dlq'>,
    private readonly log: LogFn,
  ) {
    this.kafka = new Kafka({ clientId: 'exams-svc-scoring', brokers });
  }

  /** Connect + subscribe + run — lazy/retry (conventions/09 rule 1): broker
   *  chưa lên HOẶC topic chưa auto-create xong = warn + retry, KHÔNG crash. */
  async start(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: SCORING_GROUP });
    while (!this.stopped) {
      try {
        await consumer.connect();
        break;
      } catch (err) {
        this.log('warn', 'scoring consumer connect failed — retry', {
          err: err instanceof Error ? err.message : String(err),
        });
        await new Promise<void>((r) => setTimeout(r, CONNECT_RETRY_MS));
      }
    }
    if (this.stopped) return;
    this.consumer = consumer;

    // subscribe + run PHỦ retry riêng: demo dùng auto-create topic — subscribe
    // trước khi topic `exam-events` được broker tạo xong → kafkajs ném
    // UNKNOWN_TOPIC_OR_PARTITION (retriable) ra ngoài → warn + retry, không crash
    // (node-svc compensation-consumer pattern, CI run 38365465140).
    while (!this.stopped) {
      try {
        await consumer.subscribe({ topic: EXAM_EVENTS_TOPIC, fromBeginning: true });
        await consumer.run({
          autoCommit: false, // manual commit SAU khi DB op xong (conventions/09 rule 5)
          eachMessage: async ({ topic, partition, message }) => {
            await handleMessage(message.value?.toString() ?? '', {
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
        break; // run trả về bình thường (stopped/disconnect)
      } catch (err) {
        this.log('warn', 'scoring consumer subscribe/run failed — retry', {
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
