// kafka_test.go — autosave buffer: flush 50-events / 5s / drain, envelope shape
// (schema session.autosaved.schema.json), key=attemptId, retry→drop, degraded.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"sync"
	"testing"
	"time"
)

// fakeProducer — bắt message thay vì gửi broker.
type fakeProducer struct {
	mu   sync.Mutex
	sent []fakeSent
	fail bool // true = Send luôn lỗi (retry path)
}

type fakeSent struct {
	key   string
	value []byte
}

func (f *fakeProducer) Send(_ context.Context, key string, value []byte) error {
	if f.fail {
		return errors.New("broker down")
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sent = append(f.sent, fakeSent{key: key, value: value})
	return nil
}
func (f *fakeProducer) Close() error { return nil }

func (f *fakeProducer) all() []fakeSent {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]fakeSent(nil), f.sent...)
}

func ev(q string) AutosaveEvent {
	return AutosaveEvent{QuestionUuid: q, Payload: json.RawMessage(`"B"`)}
}

var uuidRe = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

func newTestBuffer(p Producer, tick time.Duration) *AutosaveBuffer {
	b := newAutosaveBuffer(p, false, func(_, _ string, _ map[string]any) {})
	b.tickInterval = tick
	b.workers = 0 // sync mode — flush inline, test determinstic + race-free (không worker thừa đọc global backoff)
	return b
}

// 50 events → flush NGAY, 1 envelope, đủ field schema, key = attemptId.
func TestFlushAt50Events(t *testing.T) {
	p := &fakeProducer{}
	b := newTestBuffer(p, time.Hour) // tick không bao giờ — flush chỉ nhờ ngưỡng
	b.start()
	defer func() { close(b.stop) }()

	events := make([]AutosaveEvent, 0, flushEvents)
	for i := 0; i < flushEvents; i++ {
		events = append(events, ev("q-x"))
	}
	b.Add("11111111-1111-4111-8111-111111111111", "user-a", events)

	sent := p.all()
	if len(sent) != 1 {
		t.Fatalf("muốn 1 flush ngay ở ngưỡng 50, có %d", len(sent))
	}
	if sent[0].key != "11111111-1111-4111-8111-111111111111" {
		t.Fatalf("key phải = attemptId, có %q", sent[0].key)
	}
	var env Envelope
	if err := json.Unmarshal(sent[0].value, &env); err != nil {
		t.Fatalf("envelope JSON hỏng: %v", err)
	}
	if env.SchemaVersion != 1 || env.Type != "session.autosaved" {
		t.Fatalf("envelope sai shape: %+v", env)
	}
	if !uuidRe.MatchString(env.ID) {
		t.Fatalf("id phải UUIDv4, có %q", env.ID)
	}
	if _, err := time.Parse(time.RFC3339, env.OccurredAt); err != nil {
		t.Fatalf("occurredAt phải RFC3339: %v", err)
	}
	if env.Payload.AttemptID != "11111111-1111-4111-8111-111111111111" {
		t.Fatalf("payload.attemptId sai: %q", env.Payload.AttemptID)
	}
	if env.Payload.UserID != "user-a" {
		t.Fatalf("payload.userId sai: %q", env.Payload.UserID)
	}
	if len(env.Payload.Events) != flushEvents {
		t.Fatalf("events sai: %d", len(env.Payload.Events))
	}
	if env.Payload.Events[0].QuestionUuid != "q-x" {
		t.Fatalf("event[0].questionUuid sai: %q", env.Payload.Events[0].QuestionUuid)
	}
	if b.metrics.FlushedBatches.Load() != 1 || b.metrics.FlushedEvents.Load() != flushEvents {
		t.Fatalf("metrics sai: batches=%d events=%d",
			b.metrics.FlushedBatches.Load(), b.metrics.FlushedEvents.Load())
	}
}

// entry cũ ≥5s → flush ở tick; entry mới hơn → giữ lại.
func TestFlushAt5Seconds(t *testing.T) {
	p := &fakeProducer{}
	b := newTestBuffer(p, 10*time.Millisecond)
	b.start()
	defer func() { close(b.stop) }()

	base := time.Now()
	b.now = func() time.Time { return base } // Add lúc t0
	b.Add("22222222-2222-4222-8222-222222222222", "user-b", []AutosaveEvent{ev("q-1")})

	b.now = func() time.Time { return base.Add(4 * time.Second) }
	b.tick()
	if got := len(p.all()); got != 0 {
		t.Fatalf("chưa đủ 5s — không được flush, có %d", got)
	}
	b.now = func() time.Time { return base.Add(6 * time.Second) }
	b.tick()
	sent := p.all()
	if len(sent) != 1 {
		t.Fatalf("quá 5s — phải flush 1 batch, có %d", len(sent))
	}
	var env Envelope
	_ = json.Unmarshal(sent[0].value, &env)
	if env.Payload.UserID != "user-b" || len(env.Payload.Events) != 1 {
		t.Fatalf("tick-flush sai payload: %+v", env.Payload)
	}
}

// Drain — flush mọi queue còn lại lúc shutdown (graceful — main.go).
func TestDrainFlushesRemainder(t *testing.T) {
	p := &fakeProducer{}
	b := newTestBuffer(p, time.Hour)
	b.start()
	b.Add("33333333-3333-4333-8333-333333333333", "user-c", []AutosaveEvent{ev("q-2"), ev("q-3")})
	b.Drain()
	sent := p.all()
	if len(sent) != 1 {
		t.Fatalf("drain phải flush 1 batch, có %d", len(sent))
	}
	var env Envelope
	_ = json.Unmarshal(sent[0].value, &env)
	if len(env.Payload.Events) != 2 {
		t.Fatalf("drain events sai: %d", len(env.Payload.Events))
	}
}

// producer chết → retry ×3 → DROP + đếm (không block, không requeue vô hạn — rule 7).
func TestProducerRetriesThenDrops(t *testing.T) {
	old := producerRetryBackoff
	producerRetryBackoff = time.Millisecond
	defer func() { producerRetryBackoff = old }()

	p := &fakeProducer{fail: true}
	b := newTestBuffer(p, time.Hour)
	b.start()
	defer func() { close(b.stop) }()
	// 50 events → flush NGAY trong Add (đường retry chạy sync, không đợi tick)
	events := make([]AutosaveEvent, flushEvents)
	for i := range events {
		events[i] = ev("q-4")
	}
	b.Add("44444444-4444-4444-8444-444444444444", "user-d", events)
	if b.metrics.DroppedBatches.Load() != 1 {
		t.Fatalf("phải drop đúng 1 batch sau retries, có %d", b.metrics.DroppedBatches.Load())
	}
	if len(p.all()) != 0 {
		t.Fatalf("không message nào được gửi, có %d", len(p.all()))
	}
}

// degraded (KAFKA_BROKERS rỗng) — noop drop + đếm degradedFlushes, không crash.
func TestDegradedNoBroker(t *testing.T) {
	p := &fakeProducer{}
	b := newAutosaveBuffer(&noopProducer{}, true, func(_, _ string, _ map[string]any) {})
	b.producer = p // noop thật sự; p chỉ để assert KHÔNG được gọi
	b.tickInterval = time.Hour
	b.start()
	defer func() { close(b.stop) }()
	// 50 events → đường flush NGAY (đếm degraded) — 1 event sẽ chờ tick 1h
	events := make([]AutosaveEvent, flushEvents)
	for i := range events {
		events[i] = ev("q-5")
	}
	b.Add("55555555-5555-4555-8555-555555555555", "user-e", events)
	if b.metrics.DegradedFlushes.Load() != 1 || len(p.all()) != 0 {
		t.Fatalf("degraded flush sai: degraded=%d sent=%d",
			b.metrics.DegradedFlushes.Load(), len(p.all()))
	}
}

// Add rỗng / nhiều attempt — tách queue đúng, không trộn events chéo attempt.
// NB: Drain() tự close(b.stop) — KHÔNG defer close nữa (double-close = panic).
func TestBufferPerAttemptIsolation(t *testing.T) {
	p := &fakeProducer{}
	b := newTestBuffer(p, time.Hour)
	b.start()
	b.Add("66666666-6666-4666-8666-666666666666", "u1", []AutosaveEvent{ev("q-a")})
	b.Add("77777777-7777-4777-8777-777777777777", "u2", []AutosaveEvent{ev("q-b")})
	b.Add("66666666-6666-4666-8666-666666666666", "u1", []AutosaveEvent{ev("q-c")})
	b.Drain()
	sent := p.all()
	if len(sent) != 2 {
		t.Fatalf("2 attempt = 2 batch (tách theo attempt), có %d", len(sent))
	}
	byAttempt := map[string]int{}
	for _, s := range sent {
		var env Envelope
		_ = json.Unmarshal(s.value, &env)
		byAttempt[env.Payload.AttemptID] = len(env.Payload.Events)
	}
	if byAttempt["66666666-6666-4666-8666-666666666666"] != 2 || byAttempt["77777777-7777-4777-8777-777777777777"] != 1 {
		t.Fatalf("events trộn sai giữa attempts: %v", byAttempt)
	}
}
