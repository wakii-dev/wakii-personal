// kafka.go — autosave buffer + Kafka producer (S3a-T5, master plan §16 T5).
//
// FE đẩy draft diff qua WS → buffer theo attempt → flush batch ra topic
// `session-events` (MỖI 5s HOẶC 50 events tùy cái nào đến trước — Appendix C:
// Postgres nhận write mượt qua exams-svc consumer, không bao giờ thấy storm).
// 1 envelope = 1 batch nhiều events CÙNG attempt — key = attemptId (thứ tự
// per-attempt trong 1 partition, upsert serial — contracts/events/session-events.md).
//
// Envelope {schemaVersion,id,type,occurredAt,payload} đúng conventions/09 rule 3;
// `id` UUIDv4 = khóa idempotency của consumer (end-state upsert — replay an toàn).
// Producer ĐI TRỰC TIẾP (không DB outbox — service không có DB; deviation có chủ
// đích, duyệt ở review T5): retry ×3 rồi DROP batch + log error — mất tối đa 5s
// draft, submit là đường durable-accept thật (§3.5). Lazy-connect (rule 1):
// KAFKA_BROKERS rỗng → producer noop + boot warn LỚN (main.go), KHÔNG crash.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/segmentio/kafka-go"
)

const (
	// TopicSessionEvents — topic duy nhất của service (session-events.md).
	TopicSessionEvents = "session-events"

	// Flush interval / size — master plan T5: "every 5s or 50 events".
	flushInterval = 5 * time.Second
	flushEvents   = 50

	producerRetries = 3
	// var (không const) — test thu nhỏ backoff để retry path chạy nhanh.
)

var producerRetryBackoff = 500 * time.Millisecond

// AutosaveEvent — 1 draft diff của 1 câu (shape `events[i]` trong
// session.autosaved.schema.json). `semantic` KHÔNG nhận từ client — consumer
// resolve server-side từ form (session-events.md quy tắc 2).
type AutosaveEvent struct {
	QuestionUuid string          `json:"questionUuid"`
	Payload      json.RawMessage `json:"payload"`
	Seq          *int64          `json:"seq,omitempty"`
	ClientTs     *string         `json:"clientTs,omitempty"`
}

// autosaveEntry — 1 lần Add vào buffer (1 WS draft.diff message của FE).
type autosaveEntry struct {
	events []AutosaveEvent
	at     time.Time
}

// autosaveQueue — buffer per-attempt: userID của session + các entry theo thứ tự.
type autosaveQueue struct {
	userID  string
	entries []autosaveEntry
	events  int
}

// Envelope — conventions/09 rule 3 (mirror contracts/events/session-events.md).
type Envelope struct {
	SchemaVersion int             `json:"schemaVersion"`
	ID            string          `json:"id"`
	Type          string          `json:"type"`
	OccurredAt    string          `json:"occurredAt"`
	Payload       EnvelopePayload `json:"payload"`
}

type EnvelopePayload struct {
	AttemptID string          `json:"attemptId"`
	UserID    string          `json:"userId,omitempty"`
	BatchID   string          `json:"batchId,omitempty"`
	Events    []AutosaveEvent `json:"events"`
}

// Producer — trừu tượng cho test; kafkaProducer là impl kafka-go.
type Producer interface {
	Send(ctx context.Context, key string, value []byte) error
	Close() error
}

// kafkaProducer — kafka-go Writer, balancer Hash theo key (attemptId) để
// per-attempt ordering giữ nguyên trong partition.
type kafkaProducer struct {
	writer *kafka.Writer
}

// ensureTopic — belt thứ 2 sau kafka-init (pattern EnsureTopics của go-svc cũ):
// tạo `session-events` 4 partitions nếu chưa có, nâng lên 4 nếu broker đã
// auto-create sai (consumer subscribe trước kafka-init → broker
// auto.create.topics tạo 1 partition — race thật, gặp trên stack 2026-10-31).
// Lỗi chỉ warn — lazy-connect: broker chưa lên = retry ở lần flush, không crash.
func ensureTopic(log logger, brokers ...string) bool {
	client := &kafka.Client{Addr: kafka.TCP(brokers...)}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	const desired = 4

	partitionsOf := func() int {
		meta, err := client.Metadata(ctx, &kafka.MetadataRequest{Topics: []string{TopicSessionEvents}})
		if err != nil {
			return -1 // broker chưa lên — flush sau sẽ thấy, không crash (rule 1)
		}
		for _, t := range meta.Topics {
			if t.Name == TopicSessionEvents {
				return len(t.Partitions)
			}
		}
		return 0
	}

	switch n := partitionsOf(); {
	case n >= desired:
		return true // kafka-init thắng race — topic đúng shape
	case n > 0:
		// broker auto-create thiếu partition — create-partitions lên đủ 4
		// (assignments nil = broker tự pick — single-node thì ra broker 0)
		if _, err := client.CreatePartitions(ctx, &kafka.CreatePartitionsRequest{
			Topics: []kafka.TopicPartitionsConfig{{
				Name:  TopicSessionEvents,
				Count: int32(desired),
			}},
		}); err != nil {
			log("warn", "ensureTopic create-partitions failed (flush sẽ retry)", map[string]any{"err": err.Error()})
			return false
		}
		return partitionsOf() >= desired
	default:
		resp, err := client.CreateTopics(ctx, &kafka.CreateTopicsRequest{
			Topics: []kafka.TopicConfig{{Topic: TopicSessionEvents, NumPartitions: desired, ReplicationFactor: 1}},
		})
		var terr error
		if resp != nil {
			terr = resp.Errors[TopicSessionEvents]
		}
		if err == nil && terr != nil {
			var kerr kafka.Error
			if !(errors.As(terr, &kerr) && kerr == kafka.TopicAlreadyExists) {
				log("warn", "ensureTopic create failed (flush sẽ retry)", map[string]any{"err": terr.Error()})
			}
		} else if err != nil {
			log("warn", "ensureTopic create failed (flush sẽ retry)", map[string]any{"err": err.Error()})
			return false
		}
		return partitionsOf() >= desired
	}
}

// ensureTopicRetry — boot-time background: broker chưa lên thì thử lại (×5,
// backoff 2s×attempt) — vẫn không được thì thôi, flush path tự chịu (rule 1).
func ensureTopicRetry(log logger, brokers ...string) {
	for attempt := 1; attempt <= 5; attempt++ {
		if ensureTopic(log, brokers...) {
			log("info", "topic session-events ready (4 partitions)", nil)
			return
		}
		time.Sleep(time.Duration(attempt) * 2 * time.Second)
	}
	log("warn", "topic session-events CHƯA chắc chắn sau retries — autosave flush sẽ tự retry (conventions/09 r1)", nil)
}

func newKafkaProducer(brokers []string) *kafkaProducer {
	return &kafkaProducer{
		writer: &kafka.Writer{
			Addr:                   kafka.TCP(brokers...),
			Balancer:               &kafka.Hash{},
			BatchTimeout:           50 * time.Millisecond,
			RequiredAcks:           kafka.RequireOne,
			AllowAutoTopicCreation: false, // topic do kafka-init + ensureTopic bảo đảm
		},
	}
}

func (p *kafkaProducer) Send(ctx context.Context, key string, value []byte) error {
	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicSessionEvents,
		Key:   []byte(key),
		Value: value,
	})
}

func (p *kafkaProducer) Close() error { return p.writer.Close() }

// noopProducer — KAFKA_BROKERS rỗng: drop im lặng ở đường Send, nhưng boot đã
// warn LỚN + status log định kỳ đếm degradedFlushes (conventions/09 r1 — không
// fallback im lặng KHÔNG báo).
type noopProducer struct{}

func (p *noopProducer) Send(_ context.Context, _ string, _ []byte) error { return nil }
func (p *noopProducer) Close() error                                     { return nil }

// Metrics — bộ đếm cho status log định kỳ (main.go) + verify load test.
type Metrics struct {
	FlushedBatches  atomic.Int64
	FlushedEvents   atomic.Int64
	DroppedBatches  atomic.Int64
	DegradedFlushes atomic.Int64 // noopProducer drop (không broker cấu hình)
}

// flushJob — 1 batch chờ gửi Kafka (queue đã tách khỏi buffer).
type flushJob struct {
	attemptID string
	q         *autosaveQueue
}

// AutosaveBuffer — buffer per-attempt + flush 5s/50-events + retry ×3.
// Concurrency: Add từ nhiều WS session, tick từ 1 goroutine — mutex bảo vệ
// queues; flush CHẠY WORKER POOL (32 goroutines chung 1 kafka.Writer): exam-day
// 10k conns × 1 diff/5s = 400 batch/s — flush tuần tự ~30/s KHÔNG theo kịp
// (đo thật 2026-10-31: 1596 batch/60s = backlog); 8 workers ≈ 165/s, 32 ≈
// 650/s — dư dả cho target.
type AutosaveBuffer struct {
	mu           sync.Mutex
	queues       map[string]*autosaveQueue
	producer     Producer
	degraded     bool // true = noopProducer (không broker)
	log          logger
	now          func() time.Time
	tickInterval time.Duration // inject cho test (mặc định 1s)
	workers      int           // flush worker pool (mặc định 8)
	jobs         chan flushJob
	metrics      Metrics
	stop         chan struct{}
	stopped      sync.WaitGroup
	drainOnce    sync.Once
}

func newAutosaveBuffer(producer Producer, degraded bool, log logger) *AutosaveBuffer {
	return &AutosaveBuffer{
		queues:       map[string]*autosaveQueue{},
		producer:     producer,
		degraded:     degraded,
		log:          log,
		now:          time.Now,
		tickInterval: time.Second,
		workers:      32,
		jobs:         make(chan flushJob, 8192),
		stop:         make(chan struct{}),
	}
}

func (b *AutosaveBuffer) start() {
	// tick — dồn queue hết hạn vào jobs chan (KHÔNG flush trực tiếp — pool làm)
	b.stopped.Add(1)
	go func() {
		defer b.stopped.Done()
		t := time.NewTicker(b.tickInterval)
		defer t.Stop()
		for {
			select {
			case <-b.stop:
				return
			case <-t.C:
				b.tick()
			}
		}
	}()
	// flush workers — gửi song song; kafka.Writer chung tự coalesce batch.
	// Exit theo stop (KHÔNG close jobs — Add đang block trên chan sẽ panic).
	for i := 0; i < b.workers; i++ {
		b.stopped.Add(1)
		go func() {
			defer b.stopped.Done()
			for {
				select {
				case <-b.stop:
					return
				case job := <-b.jobs:
					b.send(job.attemptID, job.q)
				}
			}
		}()
	}
}

// Add — đẩy draft diff vào buffer; đủ 50 events → flush ngay (không chờ 5s).
func (b *AutosaveBuffer) Add(attemptID, userID string, events []AutosaveEvent) {
	if len(events) == 0 {
		return
	}
	b.mu.Lock()
	q := b.queues[attemptID]
	if q == nil {
		q = &autosaveQueue{userID: userID}
		b.queues[attemptID] = q
	}
	q.entries = append(q.entries, autosaveEntry{events: events, at: b.now()})
	q.events += len(events)
	flush := q.events >= flushEvents
	if flush {
		// take toàn bộ queue — buffer tiếp từ 0.
		delete(b.queues, attemptID)
	}
	b.mu.Unlock()
	if flush {
		b.enqueue(attemptID, q)
	}
}

// enqueue — đưa batch vào worker pool. Blocking khi pool đầy 8192: backpressure
// có chủ đích — WS ack chậm đi thay vì bỏ rơi draft (submit mới là đường durable).
func (b *AutosaveBuffer) enqueue(attemptID string, q *autosaveQueue) {
	if b.degraded {
		// Không broker cấu hình — không gửi đi đâu được; đếm để status log báo
		// rõ (không im lặng). FE vẫn nhận ack: buffer chấp nhận, wire chưa có.
		b.metrics.DegradedFlushes.Add(1)
		b.metrics.DroppedBatches.Add(1)
		return
	}
	if b.workers == 0 {
		// chế độ sync (test) — gửi inline, determinstic không đợi worker
		b.send(attemptID, q)
		return
	}
	select {
	case <-b.stop:
		b.metrics.DroppedBatches.Add(1)
	case b.jobs <- flushJob{attemptID: attemptID, q: q}:
	}
}

// tick — flush mọi queue mà entry cũ nhất đã ≥5s (master plan T5).
func (b *AutosaveBuffer) tick() {
	cutoff := b.now().Add(-flushInterval)
	type due struct {
		attemptID string
		q         *autosaveQueue
	}
	var dueQueues []due
	b.mu.Lock()
	for id, q := range b.queues {
		if len(q.entries) == 0 || q.entries[0].at.After(cutoff) {
			continue
		}
		dueQueues = append(dueQueues, due{attemptID: id, q: q})
		delete(b.queues, id)
	}
	b.mu.Unlock()
	for _, d := range dueQueues {
		b.enqueue(d.attemptID, d.q)
	}
}

// send — worker body: build envelope + retry ×3 rồi drop (conventions/09 r7).
func (b *AutosaveBuffer) send(attemptID string, q *autosaveQueue) {
	if b.degraded {
		b.metrics.DegradedFlushes.Add(1)
		b.metrics.DroppedBatches.Add(1)
		return
	}
	var events []AutosaveEvent
	for _, e := range q.entries {
		events = append(events, e.events...)
	}
	if len(events) == 0 {
		return
	}
	env := Envelope{
		SchemaVersion: 1,
		ID:            uuid.NewString(),
		Type:          "session.autosaved",
		OccurredAt:    b.now().UTC().Format(time.RFC3339Nano),
		Payload: EnvelopePayload{
			AttemptID: attemptID,
			UserID:    q.userID,
			BatchID:   uuid.NewString(),
			Events:    events,
		},
	}
	value, err := json.Marshal(env)
	if err != nil {
		b.log("error", "autosave marshal failed — batch dropped", map[string]any{
			"attemptId": attemptID, "err": err.Error(),
		})
		b.metrics.DroppedBatches.Add(1)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var lastErr error
	for attempt := 1; attempt <= producerRetries; attempt++ {
		if err = b.producer.Send(ctx, attemptID, value); err == nil {
			b.metrics.FlushedBatches.Add(1)
			b.metrics.FlushedEvents.Add(int64(len(events)))
			return
		}
		lastErr = err
		if ctx.Err() != nil {
			break
		}
		select {
		case <-ctx.Done():
		case <-time.After(producerRetryBackoff * time.Duration(attempt)):
		}
	}
	b.log("error", "autosave flush failed after retries — batch DROPPED (draft loss ≤5s; submit là đường durable §3.5)", map[string]any{
		"attemptId": attemptID, "events": len(events), "err": errString(lastErr),
	})
	b.metrics.DroppedBatches.Add(1)
}

// Drain — flush mọi queue còn lại lúc shutdown (graceful). Idempotent:
// gọi 2 lần (shutdown + test cleanup) KHÔNG panic double-close. Gửi ĐỒNG BỘ
// (không qua pool): sau close(stop), enqueue sẽ rơi vào nhánh drop.
func (b *AutosaveBuffer) Drain() {
	b.drainOnce.Do(func() { close(b.stop) }) // tick goroutine thoát
	b.mu.Lock()
	remaining := make(map[string]*autosaveQueue, len(b.queues))
	for id, q := range b.queues {
		if len(q.entries) > 0 {
			remaining[id] = q
		}
		delete(b.queues, id)
	}
	b.mu.Unlock()
	for id, q := range remaining {
		b.send(id, q)
	}
	// jobs chan KHÔNG close (Add block trên nó lúc shutdown = panic) —
	// workers thoát theo stop; job còn kẹt trong chan ≤ mất draft 5s (hợp đồng).
	b.stopped.Wait()
}

func (b *AutosaveBuffer) closeProducer() error { return b.producer.Close() }

func errString(err error) string {
	if err == nil {
		return ""
	}
	return fmt.Sprint(err)
}
