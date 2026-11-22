// consumer.ts — Kafka consumer topic `grading-events` (VU-66/T4, contracts/events/
// grading-events.md). Mẫu compensation-consumer.ts (node-svc): handleMessage PURE
// cho unit test (không broker) + GradingEventConsumer lazy-connect/retry
// (conventions/09 rule 1 — broker chưa lên = warn + retry, KHÔNG crash, KHÔNG vào
// readyz). Filter-by-type: CHỈ `grading.requested` — group `ai-grading-jobs`.
// Idempotent theo envelope id (rule 4): replay KHÔNG sinh job thứ hai — job được
// ghi qua GradingJobStore dùng chung với routes/grading.ts (GET handle thấy được).
// Manual offset commit SAU khi job ghi vào store (rule 5). Lỗi store retry ×3
// in-memory → `task-events.dlq` (rule 7) rồi commit — KHÔNG block partition.
import { Kafka, type Consumer, type Kafka as KafkaType, type Producer } from 'kafkajs';
import type { GradingKind, GradingProvider } from './provider.js';
import { startJob, type EnqueueInput, type GradingJobStore } from '../routes/grading.js';

export const GRADING_GROUP = 'ai-grading-jobs';
export const GRADING_TOPIC = 'grading-events';
const DLQ_TOPIC = 'task-events.dlq'; // DLQ chung boilerplate (conventions/09 rule 7)
const RETRY_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 200; // ×3 in-memory — backoff ngắn (demo scale)
const CONNECT_RETRY_MS = 5000;

export type LogFn = (
  level: 'debug' | 'info' | 'warn' | 'error',
  msg: string,
  fields?: Record<string, unknown>,
) => void;

/** Envelope chuẩn contracts/events (grading-events.md) — payload cho `grading.requested`. */
interface GradingEnvelope {
  schemaVersion?: number;
  id?: string;
  type?: string;
  occurredAt?: string;
  payload?: {
    attemptId?: unknown;
    kind?: unknown;
    prompt?: unknown;
    audioRef?: unknown;
    text?: unknown;
    [k: string]: unknown;
  };
}

export interface GradingConsumerDeps {
  store: GradingJobStore;
  providers: readonly GradingProvider[];
  dlq: { send(value: string): Promise<void> };
  commit(): Promise<void>; // offset commit — CHỈ gọi sau khi job ghi vào store
  log: LogFn;
  delay?(ms: number): Promise<void>;
}

function str(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

/** Xử lý 1 message thô — pure logic cho unit test (không cần broker). */
export async function handleMessage(raw: string, deps: GradingConsumerDeps): Promise<void> {
  const delay = deps.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let envelope: GradingEnvelope;
  try {
    envelope = JSON.parse(raw) as GradingEnvelope;
  } catch {
    // JSON hỏng — retry vô nghĩa: thẳng DLQ (message gốc + metadata) + commit.
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'invalid_json' }, original: raw }));
    await deps.commit();
    return;
  }

  // Filter-by-type (grading-events.md) — type khác: KHÔNG xử lý, vẫn commit.
  if (envelope.type !== 'grading.requested') {
    await deps.commit();
    return;
  }

  const { attemptId, kind, prompt, audioRef, text } = envelope.payload ?? {};
  if (!str(envelope.id) || !str(attemptId) || !str(kind) || !str(prompt)) {
    // Shape lệch hợp đồng (envelope.id là KHÓA IDEMPOTENCY — grading-events.md):
    // DLQ, không retry.
    await deps.dlq.send(
      JSON.stringify({ dlq: { reason: 'invalid_payload' }, original: envelope }),
    );
    await deps.commit();
    return;
  }

  // Kind lạ/không có adapter — cùng semantic route 422 NO_PROVIDER: deterministic,
  // retry vô nghĩa → DLQ + commit.
  const validKind = kind as GradingKind;
  const provider = deps.providers.find((p) => p.kinds.includes(validKind));
  if (!provider) {
    await deps.dlq.send(JSON.stringify({ dlq: { reason: 'no_provider' }, original: envelope }));
    await deps.commit();
    return;
  }

  // Replay idempotent — job cho eventId này đã tồn tại: bỏ qua, offset vẫn tiến.
  if (deps.store.getByEvent(envelope.id)) {
    await deps.commit();
    return;
  }

  const input: EnqueueInput = {
    attemptId,
    kind: validKind,
    prompt,
    audioRef: str(audioRef) ? audioRef : undefined,
    text: str(text) ? text : undefined,
  };

  // Retry ×3 in-memory (conventions/09 rule 7) — lỗi store tạm thời thì qua;
  // hết lượt → DLQ message gốc + metadata rồi commit (không requeue, không block).
  let job: ReturnType<GradingJobStore['createFromEvent']>;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      job = deps.store.createFromEvent(envelope.id, input);
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_ATTEMPTS) await delay(RETRY_BACKOFF_MS * attempt);
    }
  }

  if (!job) {
    if (lastErr === undefined) {
      // undefined + không lỗi = replay race (dedupe trong createFromEvent) — bình thường.
      await deps.commit();
      return;
    }
    deps.log('error', 'grading job processing failed after retries — to DLQ', {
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
    return;
  }

  // Job đã ghi (queued) — commit xong mới kick provider (lỗi grade = trạng thái
  // job 'failed' nhìn qua handle, KHÔNG DLQ — fake path giữ §3.5 retry contract).
  startJob(job, provider, input);
  await deps.commit();
}

/** kafkajs producer cho DLQ — lazy-connect (conventions/09 rule 1): connect fail =
 *  throw → caller log warn; send fail sau connect → drop producer, lần sau connect lại. */
export class KafkaDlqPublisher {
  private producer: Producer | null = null;
  private readonly kafka: KafkaType;

  constructor(
    brokers: string[],
    private readonly log: LogFn,
  ) {
    this.kafka = new Kafka({ clientId: 'ai-grading-dlq', brokers });
  }

  async send(value: string): Promise<void> {
    if (!this.producer) {
      this.producer = this.kafka.producer();
      await this.producer.connect();
      this.log('info', 'dlq producer connected');
    }
    try {
      await this.producer.send({ topic: DLQ_TOPIC, messages: [{ key: null, value }] });
    } catch (err) {
      this.producer = null; // connection chết — tick sau connect lại từ đầu
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    if (this.producer) {
      await this.producer.disconnect();
      this.producer = null;
    }
  }
}

export class GradingEventConsumer {
  private readonly kafka: KafkaType;
  private consumer: Consumer | null = null;
  private stopped = false;

  constructor(
    private readonly brokers: string[],
    private readonly deps: Pick<GradingConsumerDeps, 'store' | 'providers' | 'dlq'>,
    private readonly log: LogFn,
  ) {
    this.kafka = new Kafka({ clientId: 'ai-grading-grading', brokers });
  }

  /** Connect + subscribe + run — lazy/retry (conventions/09 rule 1): broker chưa
   *  lên HOẶC topic chưa auto-create xong = warn + retry, KHÔNG crash. Trả promise
   *  chạy dài; caller void (+ .catch phòng thủ ở call site — node-svc pattern). */
  async start(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: GRADING_GROUP });
    while (!this.stopped) {
      try {
        await consumer.connect();
        break;
      } catch (err) {
        this.log('warn', 'grading consumer connect failed — retry', {
          err: err instanceof Error ? err.message : String(err),
        });
        await new Promise<void>((r) => setTimeout(r, CONNECT_RETRY_MS));
      }
    }
    if (this.stopped) return;
    this.consumer = consumer;

    // subscribe + run PHỦ retry riêng: demo auto-create topic — subscribe trước
    // khi topic xong → UNKNOWN_TOPIC_OR_PARTITION ra ngoài subscribe() (node-svc
    // CI crash lesson) → vòng lặp biến thành warn + retry, không crash.
    while (!this.stopped) {
      try {
        await consumer.subscribe({ topic: GRADING_TOPIC, fromBeginning: true });
        // auto.offset.reset: earliest cho group mới — idempotency (eventId) lo duplicates.
        await consumer.run({
          autoCommit: false, // manual commit SAU khi job ghi vào store (rule 5)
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
        this.log('warn', 'grading consumer subscribe/run failed — retry', {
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
