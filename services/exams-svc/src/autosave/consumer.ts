// autosave/consumer.ts — exams-svc consumer cho topic `session-events`
// (S3a-T5, master plan §16 T5: exam-session-svc buffer 5s/50-events → topic
// này → consumer NÀY upsert `exams.answers`). Group `exams-autosave`,
// filter-by-type: CHỈ `session.autosaved` (contracts/events/session-events.md —
// conventions/09 rule 6). Xử lý = repo.applyAutosaveBatch (1 tx: guard attempt
// còn `open` + resolve semantic từ form + delete-else-insert per question —
// upsert latest-wins idempotent theo end-state, replay an toàn). Manual offset
// commit SAU khi DB tx (rule 5). Retry ×3 in-memory → hết lượt: message gốc +
// metadata vào `task-events.dlq` rồi commit (rule 7). Lazy-connect (rule 1).
import { Kafka, type Consumer, type Kafka as KafkaType } from 'kafkajs';
import type { LogFn } from '../types/log.js';

export const AUTOSAVE_GROUP = 'exams-autosave';
export const AUTOSAVE_TOPIC = 'session-events';
export const DLQ_TOPIC = 'task-events.dlq'; // DLQ chung boilerplate (conventions/09 rule 7)
const RETRY_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 200;
const CONNECT_RETRY_MS = 5000;

/** Event trong payload envelope (session.autosaved.schema.json). */
export interface AutosaveEventInput {
  questionUuid: string;
  payload: unknown;
  seq?: number;
  clientTs?: string;
}

interface Envelope {
  schemaVersion?: number;
  id?: string;
  type?: string;
  occurredAt?: string;
  payload?: { attemptId?: unknown; events?: unknown; [k: string]: unknown };
}

export type ApplyResult = 'applied' | 'skipped_closed' | 'skipped_missing';

export interface AutosaveDeps {
  /** 1 tx DB: guard + upsert. Resolve bình thường kể cả skip (skip = hành vi
   *  đúng với draft sau submit — KHÔNG phải lỗi để retry). */
  apply(attemptId: string, events: AutosaveEventInput[]): Promise<ApplyResult>;
  dlq: { send(value: string): Promise<void> };
  commit(): Promise<void>; // offset commit — CHỈ gọi sau khi DB op xong
  log: LogFn;
  delay?(ms: number): Promise<void>;
}

/** Xử lý 1 message thô — pure logic cho unit test (không cần broker). */
export async function handleMessage(raw: string, deps: AutosaveDeps): Promise<void> {
  const delay = deps.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let envelope: Envelope;
  try {
    envelope = JSON.parse(raw) as Envelope;
  } catch {
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_json' }, original: raw }));
    await deps.commit();
    return;
  }

  // Filter-by-type (session-events.md) — type khác: KHÔNG xử lý, vẫn commit.
  if (envelope.type !== 'session.autosaved') {
    await deps.commit();
    return;
  }

  const attemptId =
    typeof envelope.payload?.attemptId === 'string' ? envelope.payload.attemptId : null;
  const eventsRaw = envelope.payload?.events;
  if (!attemptId || !Array.isArray(eventsRaw) || eventsRaw.length === 0) {
    // Shape lệch hợp đồng — retry vô nghĩa: thẳng DLQ + commit.
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_payload' }, original: envelope }));
    await deps.commit();
    return;
  }
  const events: AutosaveEventInput[] = [];
  for (const e of eventsRaw as Record<string, unknown>[]) {
    if (typeof e?.questionUuid !== 'string' || e.questionUuid === '') {
      await deps.dlq.send(
        JSON.stringify({ dlq: { reason: 'invalid_event_missing_questionUuid' }, original: envelope }),
      );
      await deps.commit();
      return;
    }
    events.push({
      questionUuid: e.questionUuid,
      payload: e.payload ?? null,
      seq: typeof e.seq === 'number' ? e.seq : undefined,
      clientTs: typeof e.clientTs === 'string' ? e.clientTs : undefined,
    });
  }

  // Retry ×3 (conventions/09 rule 7). `apply` trả `skipped_*` cho guard
  // attempt đóng/thiếu (hành vi đúng — không retry); throw = lỗi DB → retry.
  let lastErr: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      const result = await deps.apply(attemptId, events);
      deps.log('info', 'autosave batch applied', {
        envelopeId: envelope.id,
        attemptId,
        events: events.length,
        result,
      });
      await deps.commit();
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_ATTEMPTS) await delay(RETRY_BACKOFF_MS * attempt);
    }
  }

  deps.log('error', 'autosave processing failed after retries — to DLQ', {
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

export class AutosaveConsumer {
  private readonly kafka: KafkaType;
  private consumer: Consumer | null = null;
  private stopped = false;

  constructor(
    private readonly brokers: string[],
    private readonly deps: Pick<AutosaveDeps, 'apply' | 'dlq'>,
    private readonly log: LogFn,
  ) {
    this.kafka = new Kafka({ clientId: 'exams-svc-autosave', brokers });
  }

  /** Connect + subscribe + run — lazy/retry (conventions/09 rule 1): broker
   *  chưa lên HOẶC topic chưa có = warn + retry, KHÔNG crash (scoring worker
   *  pattern — UNKNOWN_TOPIC_OR_PARTITION retriable). */
  async start(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: AUTOSAVE_GROUP });
    while (!this.stopped) {
      try {
        await consumer.connect();
        break;
      } catch (err) {
        this.log('warn', 'autosave consumer connect failed — retry', {
          err: err instanceof Error ? err.message : String(err),
        });
        await new Promise<void>((r) => setTimeout(r, CONNECT_RETRY_MS));
      }
    }
    if (this.stopped) return;
    this.consumer = consumer;

    while (!this.stopped) {
      try {
        await consumer.subscribe({ topic: AUTOSAVE_TOPIC, fromBeginning: true });
        await consumer.run({
          autoCommit: false, // manual commit SAU khi DB tx (conventions/09 rule 5)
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
        break;
      } catch (err) {
        this.log('warn', 'autosave consumer subscribe/run failed — retry', {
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
