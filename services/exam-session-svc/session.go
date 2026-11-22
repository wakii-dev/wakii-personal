// session.go — WS session: auth + protocol + speech stream-through (S3a-T5).
//
// Auth: JWT HS256 tự verify (signature + exp + iss allowlist) — layer 2 THẬT
// (token-contract.md §6: gateway presence chỉ là noise-guard). WS từ browser
// không set được Authorization header → token qua query `?token=`; REST lại đi
// Bearer header như mọi service.
//
// Protocol (contracts/openapi/exam-session.yaml info.description):
//   client→server text : hello · draft.diff · speech.start · ping
//   client→server bin  : audio chunk (chỉ sau speech.start)
//   server→client text : ready · ack · speech.ready · speech.result · pong · error
//
// Speech: browser → WS NÀY → Azure Speech qua SHORT-LIVED token do ai-grading-svc
// cấp (S1 pattern — KHÔNG BAO GIỜ long-lived key tới browser hay vào service này).
// Audio chunk = stream-through: KHÔNG disk, KHÔNG DB, KHÔNG Kafka payload, KHÔNG
// log nội dung (§12.6 — speaking audio là PII minors, retention "never in
// Postgres"). Chỉ đếm bytes/frames (metrics), refs chỉ tên questionUuid.
package main

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

const (
	wsReadLimit      = 512 << 10 // 512KB/frame — chunk audio ~4–16KB, dư dả
	wsWriteTimeout   = 10 * time.Second
	wsPongWait       = 60 * time.Second
	wsPingInterval   = 20 * time.Second
	presenceEvery    = presenceRefresh // hub.go — refresh SETEX theo nhịp
	speechTokenTTL   = 600             // ai-grading speech-token TTL ≤10min (S1)
	tokenCacheHalf   = 5 * time.Minute // cache token ngắn hơn TTL — luôn còn hạn
	maxEventsPerDiff = 200             // chặn WS message khổng lồ
)

// ---- JWT HS256 verify (stdlib — không thêm dependency) ----

var allowedIssuers = map[string]bool{"auth-mock": true, "wakii-auth": true}

// verifyJWT → sub. Issuer: bắt buộc thuộc allowlist NẾU có mặt (CI/dev token
// demo không iss vẫn qua — smoke-friendly; token thật từ auth-svc luôn có iss).
func verifyJWT(tokenString, secret string, now time.Time) (string, error) {
	parts := strings.Split(tokenString, ".")
	if len(parts) != 3 {
		return "", errors.New("token không đúng 3 segment")
	}
	headerRaw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return "", errors.New("header base64url hỏng")
	}
	var header struct {
		Alg string `json:"alg"`
	}
	if err := json.Unmarshal(headerRaw, &header); err != nil {
		return "", errors.New("header JSON hỏng")
	}
	if header.Alg != "HS256" {
		// chặn alg=none / RS256-trá-hình — chỉ HS256 shared-secret của stack
		return "", errors.New("alg không hỗ trợ (chỉ HS256)")
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts[0] + "." + parts[1]))
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return "", errors.New("signature base64url hỏng")
	}
	if !hmac.Equal(sig, mac.Sum(nil)) {
		return "", errors.New("chữ ký sai")
	}
	payloadRaw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return "", errors.New("payload base64url hỏng")
	}
	var payload struct {
		Sub string `json:"sub"`
		Exp int64  `json:"exp"`
		Iss string `json:"iss"`
	}
	if err := json.Unmarshal(payloadRaw, &payload); err != nil {
		return "", errors.New("payload JSON hỏng")
	}
	if payload.Exp != 0 && now.Unix() >= payload.Exp {
		return "", errors.New("token hết hạn")
	}
	if payload.Iss != "" && !allowedIssuers[payload.Iss] {
		return "", fmt.Errorf("iss lạ: %q (chỉ auth-mock | wakii-auth)", payload.Iss)
	}
	if payload.Sub == "" {
		return "", errors.New("token thiếu sub")
	}
	return payload.Sub, nil
}

// ---- speech token client (ai-grading-svc — S1 pattern) ----

type speechToken struct {
	Token     string `json:"token"`
	Mode      string `json:"mode"`
	ExpiresIn int    `json:"expiresIn"`
}

type tokenClient struct {
	baseURL string // rỗng = không ai-grading → dev token cục bộ (mode fake)
	region  string // AZURE_SPEECH_REGION — dial Azure khi mode=azure
	httpc   *http.Client
	mu      sync.Mutex
	cached  speechToken
	until   time.Time
}

func newTokenClient(baseURL, region string) *tokenClient {
	return &tokenClient{baseURL: baseURL, region: region, httpc: &http.Client{Timeout: 3 * time.Second}}
}

func (t *tokenClient) get(ctx context.Context) (speechToken, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.cached.Token != "" && t.now().Before(t.until) {
		return t.cached, nil
	}
	if t.baseURL == "" {
		tok := speechToken{Token: "local-dev-" + randHex(12), Mode: "fake", ExpiresIn: speechTokenTTL}
		t.cached, t.until = tok, t.now().Add(tokenCacheHalf)
		return tok, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, t.baseURL+"/ai/v1/speech-token", nil)
	if err != nil {
		return speechToken{}, err
	}
	resp, err := t.httpc.Do(req)
	if err != nil {
		return speechToken{}, fmt.Errorf("ai-grading speech-token không trả lời: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return speechToken{}, fmt.Errorf("ai-grading speech-token HTTP %d", resp.StatusCode)
	}
	var tok speechToken
	if err := json.NewDecoder(resp.Body).Decode(&tok); err != nil {
		return speechToken{}, fmt.Errorf("speech-token JSON hỏng: %w", err)
	}
	t.cached, t.until = tok, t.now().Add(tokenCacheHalf)
	return tok, nil
}

func (t *tokenClient) now() time.Time { return time.Now() }

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%x", b)
}

// ---- speech sinks — stream-through; KHÔNG impl nào persist ----

type speechStream interface {
	Write(chunk []byte) error
	Close() error
}

// discardStream — mode fake (không Azure key): ném chunk ngay. Đây LÀ hành vi
// đúng theo §12.6 — audio không được persist; "refs only" = questionUuid trong
// log/metrics, không byte nào rời process (đếm bytes ở handleBinary, tầng session).
type discardStream struct{}

func (d *discardStream) Write(_ []byte) error { return nil }
func (d *discardStream) Close() error         { return nil }

// azureStream — mode azure: relay binary thẳng Azure Speech WS; text result
// upstream đẩy ngược client qua session (không persist).
type azureStream struct {
	conn      *websocket.Conn
	results   chan<- []byte
	closeOnce sync.Once
	onClose   func()
}

func (a *azureStream) Write(chunk []byte) error {
	_ = a.conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
	return a.conn.WriteMessage(websocket.BinaryMessage, chunk)
}

func (a *azureStream) Close() error {
	var err error
	a.closeOnce.Do(func() {
		err = a.conn.Close()
		if a.onClose != nil {
			a.onClose()
		}
	})
	return err
}

// startSpeech — mở stream cho 1 questionUuid: fetch token (S1) → fake hay azure.
func (s *session) startSpeech(questionUuid string) (speechToken, string, error) {
	tok, err := s.tokens.get(context.Background())
	if err != nil {
		return speechToken{}, "", err
	}
	s.closeSpeech() // 1 stream/session — speech.start mới thay cái cũ
	if tok.Mode == "azure" && s.azureRegion != "" {
		upstream, _, err := s.dialer.Dial(
			"wss://"+s.azureRegion+".stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?authorization-token="+urlQueryEscape(tok.Token),
			nil,
		)
		if err != nil {
			return tok, "azure", fmt.Errorf("azure dial fail: %w", err)
		}
		results := make(chan []byte, 16)
		stream := &azureStream{conn: upstream, results: results}
		done := make(chan struct{})
		stream.onClose = func() { closeOnce(done) }
		// upstream → client (text results) — exits khi upstream đóng/ctx hủy
		go func() {
			defer closeOnce(done)
			for {
				_, msg, err := upstream.ReadMessage()
				if err != nil {
					return
				}
				select {
				case results <- msg:
				default: // client chậm — bỏ result cũ, không bao giờ block write pump
				}
			}
		}()
		go func() {
			select {
			case <-done:
			case <-s.ctx.Done():
				_ = upstream.Close()
				return
			}
			for raw := range results {
				_ = s.sendJSON(map[string]any{"type": "speech.result", "raw": json.RawMessage(raw)})
			}
		}()
		s.mu.Lock()
		s.speech = stream
		s.mu.Unlock()
		return tok, "azure", nil
	}
	s.mu.Lock()
	s.speech = &discardStream{}
	s.mu.Unlock()
	return tok, "fake", nil
}

func (s *session) closeSpeech() {
	s.mu.Lock()
	st := s.speech
	s.speech = nil
	s.mu.Unlock()
	if st != nil {
		_ = st.Close()
	}
}

func closeOnce(ch chan struct{}) {
	select {
	case <-ch:
	default:
		close(ch)
	}
}

func urlQueryEscape(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "+", "%2B"), "=", "%3D")
}

// ---- WS session ----

type clientMessage struct {
	Type         string          `json:"type"`
	QuestionUuid string          `json:"questionUuid,omitempty"`
	Events       []AutosaveEvent `json:"events,omitempty"`
}

type session struct {
	conn   *websocket.Conn
	send   chan []byte
	ctx    context.Context
	cancel context.CancelFunc
	mu     sync.Mutex
	speech speechStream

	attemptID   string
	userID      string
	buffer      *AutosaveBuffer
	hub         *Hub
	tokens      *tokenClient
	dialer      *websocket.Dialer
	azureRegion string
	log         logger
	onClose     func()
}

// handleWS — HTTP handler cho GET /api/exam-session/v1/ws.
func (s *server) handleWS(w http.ResponseWriter, r *http.Request) {
	if !s.limiter.allow(clientIP(r)) {
		writeErrorEnvelope(w, http.StatusTooManyRequests, "RATE_LIMITED", "quá nhiều handshake từ IP — thử lại sau")
		return
	}
	attemptID := r.URL.Query().Get("attemptId")
	if _, err := uuid.Parse(attemptID); err != nil {
		writeErrorEnvelope(w, http.StatusBadRequest, "VALIDATION_ERROR", "attemptId phải là uuid")
		return
	}
	token := r.URL.Query().Get("token")
	if token == "" {
		if ah := r.Header.Get("Authorization"); strings.HasPrefix(strings.ToLower(ah), "bearer ") {
			token = strings.TrimSpace(ah[7:])
		}
	}
	sub, err := verifyJWT(token, s.jwtSecret, time.Now())
	if err != nil {
		writeErrorEnvelope(w, http.StatusUnauthorized, "UNAUTHORIZED", "token không hợp lệ: "+err.Error())
		return
	}
	if !s.originAllowed(r) {
		writeErrorEnvelope(w, http.StatusForbidden, "FORBIDDEN", "origin không được phép (conventions/07)")
		return
	}
	conn, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		s.log("warn", "ws upgrade fail", map[string]any{"err": err.Error()})
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	sess := &session{
		conn: conn, send: make(chan []byte, 128),
		ctx: ctx, cancel: cancel,
		attemptID: attemptID, userID: sub,
		buffer: s.buffer, hub: s.hub, tokens: s.tokens,
		dialer: &websocket.Dialer{HandshakeTimeout: 5 * time.Second},
		azureRegion: s.azureRegion, log: s.log,
		onClose: func() { s.hub.Unregister(context.Background(), attemptID) },
	}
	s.hub.Register(ctx, attemptID)
	_ = sess.sendJSON(map[string]any{"type": "ready", "attemptId": attemptID})
	s.log("info", "ws session open", map[string]any{"attemptId": attemptID, "userId": sub})
	go sess.writePump()
	sess.readPump()
}

// readPump — chạy TRÊN goroutine của handler; trả về = session đóng.
func (s *session) readPump() {
	defer func() {
		s.closeSpeech()
		s.cancel()
		_ = s.conn.Close()
		if s.onClose != nil {
			s.onClose()
		}
	}()
	s.conn.SetReadLimit(wsReadLimit)
	_ = s.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	s.conn.SetPongHandler(func(string) error {
		return s.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	})
	// presence refresh CHẠY GOROUTINE RIÊNG — không nhét vào vòng ReadMessage
	// (session bận message liên tục sẽ đói ticker → presence expires oan).
	go func() {
		ticker := time.NewTicker(presenceEvery)
		defer ticker.Stop()
		for {
			select {
			case <-s.ctx.Done():
				return
			case <-ticker.C:
				// refresh SETEX presence:{attemptId} 30 — WS còn nối
				if err := s.hub.presence.Set(context.Background(), s.attemptID); err != nil {
					s.log("warn", "presence refresh failed", map[string]any{"attemptId": s.attemptID, "err": err.Error()})
				}
			}
		}
	}()
	for {
		msgType, data, err := s.conn.ReadMessage()
		if err != nil {
			return // normal close / deadline / lỗi — teardown via defer
		}
		if msgType == websocket.BinaryMessage {
			s.handleBinary(data)
			continue
		}
		if !s.handleText(data) {
			return
		}
	}
}

// handleText — dispatch JSON; false = đóng session (lỗi protocol nặng).
func (s *session) handleText(data []byte) bool {
	var msg clientMessage
	if err := json.Unmarshal(data, &msg); err != nil {
		_ = s.sendError("BAD_JSON", "message không phải JSON")
		return true
	}
	switch msg.Type {
	case "hello":
		_ = s.sendJSON(map[string]any{"type": "ready", "attemptId": s.attemptID})
	case "ping":
		_ = s.sendJSON(map[string]any{"type": "pong"})
	case "draft.diff":
		events := msg.Events
		if len(events) == 0 || len(events) > maxEventsPerDiff {
			_ = s.sendError("VALIDATION_ERROR", "draft.diff cần 1..200 events")
			return true
		}
		for _, e := range events {
			if e.QuestionUuid == "" {
				_ = s.sendError("VALIDATION_ERROR", "event thiếu questionUuid")
				return true
			}
		}
		s.buffer.Add(s.attemptID, s.userID, events)
		_ = s.sendJSON(map[string]any{"type": "ack", "count": len(events)})
	case "speech.start":
		if msg.QuestionUuid == "" {
			_ = s.sendError("VALIDATION_ERROR", "speech.start thiếu questionUuid")
			return true
		}
		tok, mode, err := s.startSpeech(msg.QuestionUuid)
		if err != nil {
			s.log("warn", "speech start fail", map[string]any{"attemptId": s.attemptID, "err": err.Error()})
			_ = s.sendError("SPEECH_UNAVAILABLE", "không mở được speech stream")
			return true
		}
		_ = s.sendJSON(map[string]any{
			"type": "speech.ready", "questionUuid": msg.QuestionUuid,
			"mode": mode, "token": tok.Token, "expiresIn": tok.ExpiresIn,
		})
	case "":
		_ = s.sendError("VALIDATION_ERROR", "thiếu type")
	default:
		_ = s.sendError("UNKNOWN_TYPE", "type không hỗ trợ: "+msg.Type)
	}
	return true
}

// handleBinary — audio chunk: stream-through (không bao giờ persist).
// Đếm bytes/frames ở tầng session — metrics only, nội dung không log.
func (s *session) handleBinary(data []byte) {
	s.mu.Lock()
	st := s.speech
	s.mu.Unlock()
	if st == nil {
		_ = s.sendError("SPEECH_NOT_STARTED", "binary frame trước speech.start — bỏ qua")
		return
	}
	if err := st.Write(data); err != nil {
		s.log("warn", "speech upstream write fail", map[string]any{"attemptId": s.attemptID, "err": err.Error()})
		s.closeSpeech()
		return
	}
	globalSpeechBytes.Add(int64(len(data)))
	globalSpeechFrames.Add(1)
}

func (s *session) sendJSON(v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	select {
	case s.send <- b:
		return nil
	case <-s.ctx.Done():
		return errors.New("session closed")
	}
}

func (s *session) sendError(code, message string) error {
	return s.sendJSON(map[string]any{"type": "error", "code": code, "message": message})
}

// writePump — WRITER DUY NHẤT của conn (gorilla rule): channel + ping control.
func (s *session) writePump() {
	ticker := time.NewTicker(wsPingInterval)
	defer func() {
		ticker.Stop()
		_ = s.conn.Close()
	}()
	for {
		select {
		case <-s.ctx.Done():
			return
		case msg := <-s.send:
			_ = s.conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
			if err := s.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				s.cancel()
				return
			}
		case <-ticker.C:
			_ = s.conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
			if err := s.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				s.cancel()
				return
			}
		}
	}
}

// originAllowed — conventions/07 deny-by-default: cho (1) không-Origin
// (native client/loadtest), (2) same-host qua gateway, (3) CORS_DEV_ORIGIN list.
func (s *server) originAllowed(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	for _, dev := range s.devOrigins {
		if dev == "*" || dev == origin {
			return true
		}
	}
	o, err := parseOriginHost(origin)
	if err != nil {
		return false
	}
	return o == r.Host
}

func parseOriginHost(origin string) (string, error) {
	rest := strings.TrimPrefix(strings.TrimPrefix(origin, "https://"), "http://")
	if i := strings.Index(rest, "/"); i >= 0 {
		rest = rest[:i]
	}
	if rest == "" || rest == origin {
		return "", errors.New("origin không parse được")
	}
	return rest, nil
}
