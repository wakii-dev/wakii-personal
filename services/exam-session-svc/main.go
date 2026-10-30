// main.go — boot entry exam-session-svc (Go — service Go DUY NHẤT của chương
// trình, rationale §3.3): WS gateway 10k concurrent — speech stream-through +
// Redis presence + autosave buffer → Kafka `session-events` (S3a-T5).
//
// Conventions áp dụng: 02 (health naked + mirror /api/exam-session/*; DB-less —
// readiness = config + hub + listener; Redis/Kafka lazy-connect không gate),
// 03 (JSON logs — redact by construction: không bao giờ log token/audio),
// 04 (error envelope), 05 (port 8082), 06 (env fail-fast), 07 (CORS_DEV_ORIGIN),
// 09 (Kafka lazy — KHÔNG crash khi broker chưa lên).
//
// `-probe` flag: self-probe cho compose healthcheck (distroless không có
// shell/wget — conventions/02 rule 3; binary tự GET /readyz → exit 0/1).
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

// logger — conventions/03 shape: {"level","ts","service","msg",...fields}.
// Redact-by-construction: caller chỉ truyền id/counter — token/audio không bao
// giờ đi qua đây.
type logger func(level, msg string, fields map[string]any)

func newLogger(level string) logger {
	return func(lvl, msg string, fields map[string]any) {
		rank := map[string]int{"debug": 0, "info": 1, "warn": 2, "error": 3}
		if rank[lvl] < rank[level] {
			return
		}
		entry := map[string]any{
			"level":   lvl,
			"ts":      time.Now().UTC().Format(time.RFC3339Nano),
			"service": "exam-session-svc",
			"msg":     msg,
		}
		for k, v := range fields {
			entry[k] = v
		}
		line, err := json.Marshal(entry)
		if err != nil {
			return
		}
		fmt.Fprintln(os.Stdout, string(line))
	}
}

// jsonLog — 1 dòng JSON conventions/03 cho stderr lúc logger chưa tồn tại.
func jsonLog(level, msg string, fields map[string]any) string {
	entry := map[string]any{"level": level, "ts": time.Now().UTC().Format(time.RFC3339Nano), "service": "exam-session-svc", "msg": msg}
	for k, v := range fields {
		entry[k] = v
	}
	b, _ := json.Marshal(entry)
	return string(b)
}

// env — conventions/06: fail-fast, không silent fallback cho secret.
type env struct {
	port        int
	jwtSecret   string
	redisAddr   string // rỗng → memory presence (1 instance — log warn)
	kafkaBrokers []string
	aiGradingURL string // rỗng → dev speech token cục bộ (mode fake)
	azureRegion  string // với mode azure
	corsDevOrigin string
	logLevel    string
	hsRate      float64 // handshake guard per-IP (default 10/s — Appendix C)
	hsBurst     float64 // (default 40; load-gen staging nới qua env)
}

func loadEnv() (env, error) {
	e := env{
		port:          8082, // conventions/05 — container port CỐ ĐỊNH
		jwtSecret:     os.Getenv("JWT_SECRET"),
		redisAddr:     os.Getenv("REDIS_ADDR"),
		aiGradingURL:  os.Getenv("AI_GRADING_URL"),
		azureRegion:   os.Getenv("AZURE_SPEECH_REGION"),
		corsDevOrigin: os.Getenv("CORS_DEV_ORIGIN"),
		logLevel:      orDefault(os.Getenv("LOG_LEVEL"), "info"),
	}
	if p := os.Getenv("PORT"); p != "" {
		n, err := strconv.Atoi(p)
		if err != nil || n <= 0 || n > 65535 {
			return e, fmt.Errorf("PORT invalid: %q (conventions/05: exam-session-svc = 8082)", p)
		}
		e.port = n
	}
	switch e.logLevel {
	case "debug", "info", "warn", "error":
	default:
		return e, fmt.Errorf("LOG_LEVEL invalid: %q (debug|info|warn|error)", e.logLevel)
	}
	if e.jwtSecret == "" {
		return e, errors.New("Missing required env vars: JWT_SECRET (platform/.env.example)")
	}
	e.hsRate = 10
	e.hsBurst = 40
	if v := strings.TrimSpace(os.Getenv("HANDSHAKE_RATE")); v != "" {
		f, err := strconv.ParseFloat(v, 64)
		if err != nil || f <= 0 {
			return e, fmt.Errorf("HANDSHAKE_RATE invalid: %q (số > 0)", v)
		}
		e.hsRate = f
	}
	if v := strings.TrimSpace(os.Getenv("HANDSHAKE_BURST")); v != "" {
		f, err := strconv.ParseFloat(v, 64)
		if err != nil || f <= 0 {
			return e, fmt.Errorf("HANDSHAKE_BURST invalid: %q (số > 0)", v)
		}
		e.hsBurst = f
	}
	for _, b := range strings.Split(os.Getenv("KAFKA_BROKERS"), ",") {
		if b = strings.TrimSpace(b); b != "" {
			e.kafkaBrokers = append(e.kafkaBrokers, b)
		}
	}
	return e, nil
}

func orDefault(v, def string) string {
	if strings.TrimSpace(v) == "" {
		return def
	}
	return v
}

// server — phụ thuộc được dồn để session.go dùng qua `s.*`.
type server struct {
	jwtSecret   string
	upgrader    websocket.Upgrader
	limiter     *handshakeLimiter
	buffer      *AutosaveBuffer
	hub         *Hub
	tokens      *tokenClient
	azureRegion string
	devOrigins  []string
	log         logger
	ready       func() error // readiness probe — conventions/02 rule 2
}

// writeErrorEnvelope — conventions/04: {"error":{code,message,requestId,details}}.
func writeErrorEnvelope(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{
			"code": code, "message": message,
			"requestId": nil, "details": nil,
		},
	})
}

func writeOK(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write([]byte(`{"status":"ok"}` + "\n"))
}

func (s *server) routes() *http.ServeMux {
	mux := http.NewServeMux()

	// health NAKED (compose healthcheck + CI boot-smoke — conventions/02 r5)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { writeOK(w) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, _ *http.Request) {
		if err := s.ready(); err != nil {
			writeErrorEnvelope(w, http.StatusServiceUnavailable, "NOT_READY", err.Error())
			return
		}
		writeOK(w)
	})

	// REST domain + WS — prefix /api/exam-session (gateway pass-through)
	mux.HandleFunc("GET /api/exam-session/healthz", func(w http.ResponseWriter, _ *http.Request) { writeOK(w) })
	mux.HandleFunc("GET /api/exam-session/readyz", func(w http.ResponseWriter, _ *http.Request) {
		if err := s.ready(); err != nil {
			writeErrorEnvelope(w, http.StatusServiceUnavailable, "NOT_READY", err.Error())
			return
		}
		writeOK(w)
	})
	mux.HandleFunc("GET /api/exam-session/v1/ws", s.handleWS)
	mux.HandleFunc("GET /api/exam-session/v1/attempts/{attemptId}/presence", s.requireJWT(s.handlePresence))

	// 404 + 405 theo envelope (conventions/04)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		writeErrorEnvelope(w, http.StatusNotFound, "NOT_FOUND",
			"Route "+r.Method+" "+r.URL.Path+" does not exist")
	})
	return mux
}

// requireJWT — middleware Bearer cho REST (WS tự verify trong handleWS).
func (s *server) requireJWT(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ah := r.Header.Get("Authorization")
		if !strings.HasPrefix(strings.ToLower(ah), "bearer ") {
			writeErrorEnvelope(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing header")
			return
		}
		sub, err := verifyJWT(strings.TrimSpace(ah[7:]), s.jwtSecret, time.Now())
		if err != nil {
			writeErrorEnvelope(w, http.StatusUnauthorized, "UNAUTHORIZED", "token không hợp lệ: "+err.Error())
			return
		}
		_ = sub // REST presence không cần sub — chỉ cần token thật
		next(w, r)
	}
}

// handlePresence — GET /api/exam-session/v1/attempts/{attemptId}/presence.
func (s *server) handlePresence(w http.ResponseWriter, r *http.Request) {
	attemptID := r.PathValue("attemptId")
	if _, err := uuid.Parse(attemptID); err != nil {
		writeErrorEnvelope(w, http.StatusBadRequest, "VALIDATION_ERROR", "attemptId phải là uuid")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	online, ttl, instances, err := s.hub.presence.Get(ctx, attemptID)
	if err != nil {
		s.log("warn", "presence get failed", map[string]any{"attemptId": attemptID, "err": err.Error()})
		writeErrorEnvelope(w, http.StatusServiceUnavailable, "PRESENCE_UNAVAILABLE",
			"presence store chưa reachable (lazy-connect — conventions/09 r1)")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"attemptId": attemptID,
		"online":    online,
		"ttlSeconds": ttl,
		"instances": instances,
	})
}

// selfProbe — `-probe`: binary tự GET /readyz (distroless không wget).
func selfProbe(port int) int {
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d/readyz", port))
	if err != nil {
		fmt.Fprintln(os.Stderr, "probe fail:", err)
		return 1
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		fmt.Fprintln(os.Stderr, "probe fail: HTTP", resp.StatusCode)
		return 1
	}
	return 0
}

func main() {
	probe := flag.Bool("probe", false, "self-probe /readyz rồi exit 0|1 (compose healthcheck — distroless)")
	flag.Parse()

	e, err := loadEnv()
	if err != nil {
		// fail-fast boot (conventions/06) — no silent fallback
		fmt.Fprintln(os.Stderr, jsonLog("error", "boot failed", map[string]any{"err": err.Error()}))
		os.Exit(1)
	}
	if *probe {
		os.Exit(selfProbe(e.port))
	}

	log := newLogger(e.logLevel)

	// lazy-connect decisions — boot KHÔNG phụ thuộc redis/kafka (conventions/09 r1)
	var presence Presence
	if e.redisAddr != "" {
		presence = newRedisPresence(e.redisAddr)
		log("info", "presence = redis", map[string]any{"addr": e.redisAddr})
	} else {
		presence = newMemoryPresence()
		log("warn", "REDIS_ADDR rỗng — presence MEMORY (1-instance; compose phải set redis:6379)", nil)
	}
	var producer Producer
	degraded := false
	if len(e.kafkaBrokers) > 0 {
		producer = newKafkaProducer(e.kafkaBrokers)
		log("info", "producer = kafka", map[string]any{"brokers": e.kafkaBrokers, "topic": TopicSessionEvents})
		go ensureTopicRetry(log, e.kafkaBrokers...) // belt 2 sau kafka-init — background, không block boot
	} else {
		producer = &noopProducer{}
		degraded = true
		log("warn", "KAFKA_BROKERS rỗng — autosave KHÔNG đi đâu (noop drop, mỗi flush +1 degradedFlushes; conventions/09 r1)", nil)
	}

	buffer := newAutosaveBuffer(producer, degraded, log)
	buffer.start()
	hub := newHub(presence, log)

	srv := &server{
		jwtSecret: e.jwtSecret,
		upgrader:  websocket.Upgrader{ReadBufferSize: 4096, WriteBufferSize: 4096},
		limiter:   newHandshakeLimiter(e.hsRate, e.hsBurst),
		buffer:    buffer,
		hub:       hub,
		tokens:    newTokenClient(e.aiGradingURL, e.azureRegion),
		azureRegion: e.azureRegion,
		devOrigins: splitCSV(e.corsDevOrigin),
		log:       log,
		ready: func() error {
			// DB-less service — readiness thật = hub sống + buffer đang chạy
			// (deps redis/kafka lazy-connect, không gate — conventions/02 note T5)
			if hub == nil || buffer == nil {
				return errors.New("hub/buffer chưa khởi tạo")
			}
			return nil
		},
	}

	httpSrv := &http.Server{
		Addr:              fmt.Sprintf("0.0.0.0:%d", e.port),
		Handler:           srv.routes(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	// graceful shutdown: HTTP → WS sessions (hub.presence.Release trong onClose)
	// → buffer drain (flush nốt) → producer/presence close.
	go func() {
		sig := make(chan os.Signal, 1)
		signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
		<-sig
		log("info", "shutting down", nil)
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = httpSrv.Shutdown(ctx)
	}()

	// status log định kỳ — autosave throughput + degraded counter (conventions 09 r1)
	stopStatus := make(chan struct{})
	go func() {
		ticker := time.NewTicker(60 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-stopStatus:
				return
			case <-ticker.C:
				log("info", "status", map[string]any{
					"sessionsOpen":     hub.openSessions(),
					"opened":           hub.opened.Load(),
					"closed":           hub.closed.Load(),
					"flushedBatches":   buffer.metrics.FlushedBatches.Load(),
					"flushedEvents":    buffer.metrics.FlushedEvents.Load(),
					"droppedBatches":   buffer.metrics.DroppedBatches.Load(),
					"degradedFlushes":  buffer.metrics.DegradedFlushes.Load(),
					"speechBytesProxied": totalSpeechBytes(srv),
				})
			}
		}
	}()

	log("info", "exam-session-svc listening", map[string]any{
		"port": e.port, "redis": orDefault(e.redisAddr, "(memory)"),
		"kafka": len(e.kafkaBrokers) > 0, "aiGrading": orDefault(e.aiGradingURL, "(local-dev)"),
	})
	err = httpSrv.ListenAndServe()
	close(stopStatus)
	if err != nil && !errors.Is(err, http.ErrServerClosed) {
		log("error", "listen failed", map[string]any{"err": err.Error()})
		os.Exit(1)
	}
	// HTTP đã đóng — flush nốt autosave rồi thoát
	buffer.Drain()
	_ = buffer.closeProducer()
	_ = presence.Close()
	log("info", "bye", nil)
}

// totalSpeechBytes — tổng bytes audio ĐÃ PROXY (không lưu) của mọi session:
// counter toàn cục tăng ở session.handleBinary (sessions không đăng ký danh sách).
func totalSpeechBytes(_ *server) int64 { return globalSpeechBytes.Load() }

var (
	globalSpeechBytes  atomic.Int64
	globalSpeechFrames atomic.Int64
)

func splitCSV(s string) []string {
	var out []string
	for _, part := range strings.Split(s, ",") {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}
