// hub.go — client registry + Redis presence + handshake guard (S3a-T5).
//
// NO STICKINESS (master plan §23 exam-session row): bất kỳ instance nào cũng
// phục vụ được attempt nào — cross-instance state CHỈ nằm ở Redis presence
// (`SETEX presence:{attemptId} 30`, refresh 10s khi WS còn nối — 3 nhịp mất
// = offline; §12.6: Redis TTL trên MỌI key, không ngoại lệ).
//
// Presence 2 key: `presence:{attemptId}` (string = instanceID, TTL 30s) +
// `presence-idx:{attemptId}` (SET các instanceID — số instance đang giữ session;
// EXPIRE 30s). Multi-instance normal (load balancer chuyển lui–tới), không route
// theo attempt ở anywhere.
package main

import (
	"context"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

const (
	presenceTTL      = 30 * time.Second // SETEX presence:{attemptId} 30 — brief T5
	presenceRefresh  = 10 * time.Second // refresh mỗi 10s → 3 nhịp miss mới offline
)

// Presence — trừu tượng cho test (memory impl) + prod (redis impl).
type Presence interface {
	// Set/Refresh — đánh dấu attempt online trên instance này (idempotent).
	Set(ctx context.Context, attemptID string) error
	// Release — instance này ngừng giữ attempt (SREM; key chính xóa khi trống).
	Release(ctx context.Context, attemptID string) error
	// Get — online + TTL còn lại + số instance đang giữ.
	Get(ctx context.Context, attemptID string) (online bool, ttlSeconds int, instances int, err error)
	Close() error
}

// ---- memory impl (test + native dev khi REDIS_ADDR rỗng — 1 instance) ----

type memoryPresence struct {
	mu    sync.Mutex
	ttl   map[string]time.Time // attemptID → deadline
	refc  map[string]int       // attemptID → số session đang mở trên instance
	now   func() time.Time
}

func newMemoryPresence() *memoryPresence {
	return &memoryPresence{
		ttl:  map[string]time.Time{},
		refc: map[string]int{},
		now:  time.Now,
	}
}

func (m *memoryPresence) Set(_ context.Context, attemptID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.ttl[attemptID] = m.now().Add(presenceTTL)
	m.refc[attemptID]++
	return nil
}

func (m *memoryPresence) Release(_ context.Context, attemptID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.refc[attemptID] > 1 {
		m.refc[attemptID]--
		return nil
	}
	delete(m.refc, attemptID)
	delete(m.ttl, attemptID)
	return nil
}

func (m *memoryPresence) Get(_ context.Context, attemptID string) (bool, int, int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	deadline, ok := m.ttl[attemptID]
	if !ok || !m.now().Before(deadline) {
		return false, 0, 0, nil
	}
	return true, int(deadline.Sub(m.now()).Seconds()), m.refc[attemptID], nil
}

func (m *memoryPresence) Close() error { return nil }

// ---- redis impl (prod — lazy-connect: lỗi = log warn, không crash) ----

type redisPresence struct {
	rdb        *redis.Client
	instanceID string
}

func newRedisPresence(addr string) *redisPresence {
	return &redisPresence{
		rdb:        redis.NewClient(&redis.Options{Addr: addr, DialTimeout: 2 * time.Second}),
		instanceID: uuid.NewString(), // boot-scoped — restart = instance mới, TTL dọn cũ
	}
}

func (r *redisPresence) Set(ctx context.Context, attemptID string) error {
	pipe := r.rdb.Pipeline()
	pipe.Set(ctx, presenceKey(attemptID), r.instanceID, presenceTTL)
	pipe.SAdd(ctx, presenceIdxKey(attemptID), r.instanceID)
	pipe.Expire(ctx, presenceIdxKey(attemptID), presenceTTL)
	_, err := pipe.Exec(ctx)
	return err
}

func (r *redisPresence) Release(ctx context.Context, attemptID string) error {
	pipe := r.rdb.Pipeline()
	pipe.SRem(ctx, presenceIdxKey(attemptID), r.instanceID)
	pipe.Expire(ctx, presenceIdxKey(attemptID), presenceTTL)
	if _, err := pipe.Exec(ctx); err != nil {
		return err
	}
	// idx trống → key chính cũng xóa (instance cuối ngừng giữ).
	n, err := r.rdb.SCard(ctx, presenceIdxKey(attemptID)).Result()
	if err != nil {
		return err
	}
	if n == 0 {
		return r.rdb.Del(ctx, presenceKey(attemptID)).Err()
	}
	return nil
}

func (r *redisPresence) Get(ctx context.Context, attemptID string) (bool, int, int, error) {
	n, err := r.rdb.Exists(ctx, presenceKey(attemptID)).Result()
	if err != nil || n == 0 {
		return false, 0, 0, err
	}
	ttl, err := r.rdb.TTL(ctx, presenceKey(attemptID)).Result()
	if err != nil {
		return true, 0, 0, err
	}
	instances, err := r.rdb.SCard(ctx, presenceIdxKey(attemptID)).Result()
	if err != nil {
		return true, int(ttl.Seconds()), 1, nil // idx lệch — vẫn báo online đúng
	}
	return true, int(ttl.Seconds()), int(instances), nil
}

func (r *redisPresence) Close() error { return r.rdb.Close() }

func presenceKey(attemptID string) string    { return "presence:" + attemptID }
func presenceIdxKey(attemptID string) string { return "presence-idx:" + attemptID }

// ---- handshake guard (Appendix C: exam-session bottleneck = handshake storms
// — rate-limited; lớp 2 dưới nginx zone `wsconnect`, chặn truy cập trực tiếp) ----

type ipBucket struct {
	tokens float64
	last   time.Time
}

// handshakeLimiter — token bucket per-IP: mặc định 10 conn/s bền, burst 40
// (khớp nginx zone wsconnect; NAT lớp học vẫn vào được). Rate/burst chỉnh qua
// env HANDSHAKE_RATE / HANDSHAKE_BURST — load-gen staging (10k từ ít IP) cần
// nới; exam-day production giữ default (start-herd ≈ 28 handshakes/s cluster).
type handshakeLimiter struct {
	mu      sync.Mutex
	buckets map[string]*ipBucket
	now     func() time.Time
	rate    float64 // token/giây
	burst   float64
	allowed int64 // atomic — metrics
	denied  int64
}

func newHandshakeLimiter(rate, burst float64) *handshakeLimiter {
	if rate <= 0 {
		rate = 10
	}
	if burst <= 0 {
		burst = 40
	}
	return &handshakeLimiter{buckets: map[string]*ipBucket{}, now: time.Now, rate: rate, burst: burst}
}

func (l *handshakeLimiter) allow(ip string) bool {
	now := l.now()
	l.mu.Lock()
	defer l.mu.Unlock()
	// dọn bucket lạ định kỳ-lite: map nhỏ per-IP thi — chỉ delete khi quá 10k key
	if len(l.buckets) > 10_000 {
		l.buckets = map[string]*ipBucket{}
	}
	b, ok := l.buckets[ip]
	if !ok {
		b = &ipBucket{tokens: l.burst, last: now}
		l.buckets[ip] = b
	}
	elapsed := now.Sub(b.last).Seconds()
	b.tokens += elapsed * l.rate
	if b.tokens > l.burst {
		b.tokens = l.burst
	}
	b.last = now
	if b.tokens < 1 {
		atomic.AddInt64(&l.denied, 1)
		return false
	}
	b.tokens--
	atomic.AddInt64(&l.allowed, 1)
	return true
}

// ---- Hub — registry attemptId → số session đang mở ----

type Hub struct {
	mu       sync.RWMutex
	sessions map[string]int // attemptID → số WS session đang mở
	presence Presence
	log      logger
	opened   atomic.Int64
	closed   atomic.Int64
}

func newHub(presence Presence, log logger) *Hub {
	return &Hub{sessions: map[string]int{}, presence: presence, log: log}
}

// Register — gọi sau khi WS upgrade + auth OK.
func (h *Hub) Register(ctx context.Context, attemptID string) {
	h.mu.Lock()
	h.sessions[attemptID]++
	h.mu.Unlock()
	if err := h.presence.Set(ctx, attemptID); err != nil {
		h.log("warn", "presence set failed (lazy-connect — tiếp tục không presence)", map[string]any{
			"attemptId": attemptID, "err": err.Error(),
		})
	}
	h.opened.Add(1)
}

// Unregister — gọi khi session đóng (mọi đường: lỗi, timeout, shutdown).
func (h *Hub) Unregister(ctx context.Context, attemptID string) {
	h.mu.Lock()
	if h.sessions[attemptID] <= 1 {
		delete(h.sessions, attemptID)
	} else {
		h.sessions[attemptID]--
	}
	h.mu.Unlock()
	if err := h.presence.Release(ctx, attemptID); err != nil {
		h.log("warn", "presence release failed", map[string]any{
			"attemptId": attemptID, "err": err.Error(),
		})
	}
	h.closed.Add(1)
}

// Count — số session đang mở cho attempt (đa instance tính riêng cục bộ).
func (h *Hub) Count(attemptID string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.sessions[attemptID]
}

// openSessions — tổng số WS session đang mở (status log — lock-correct).
func (h *Hub) openSessions() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.sessions)
}

// clientIP — X-Forwarded-For đầu tiên (gateway set) → RemoteAddr.
func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		for i := 0; i < len(xff); i++ {
			if xff[i] == ',' {
				return trimSpace(xff[:i])
			}
		}
		return trimSpace(xff)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func trimSpace(s string) string {
	start, end := 0, len(s)
	for start < end && (s[start] == ' ' || s[start] == '\t') {
		start++
	}
	for end > start && (s[end-1] == ' ' || s[end-1] == '\t') {
		end--
	}
	return s[start:end]
}
