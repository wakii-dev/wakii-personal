// session_test.go — JWT verify + WS session e2e-in-process (httptest): ready →
// draft.diff → ack → envelope vào buffer; speech.start fake → binary stream
// (đếm, KHÔNG persist); REST presence 401/200; handshake guard.
package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

const testSecret = "test-secret-exam-session"

func mintToken(sub, iss string, exp time.Time, secret string) string {
	b64 := func(o any) string {
		b, _ := json.Marshal(o)
		return base64.RawURLEncoding.EncodeToString(b)
	}
	head := b64(map[string]string{"alg": "HS256", "typ": "JWT"})
	payload := b64(map[string]any{"sub": sub, "iss": iss, "exp": exp.Unix()})
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(head + "." + payload))
	return head + "." + payload + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func newTestServer(t *testing.T) (*httptest.Server, *fakeProducer, *AutosaveBuffer, *Hub) {
	t.Helper()
	p := &fakeProducer{}
	buffer := newAutosaveBuffer(p, false, func(_, _ string, _ map[string]any) {})
	buffer.tickInterval = time.Hour
	buffer.workers = 0 // sync — determinstic + race-free
	buffer.start()
	presence := newMemoryPresence()
	hub := newHub(presence, func(_, _ string, _ map[string]any) {})
	srv := &server{
		jwtSecret: testSecret,
		upgrader:  websocket.Upgrader{},
		limiter:   newHandshakeLimiter(10, 40),
		buffer:    buffer,
		hub:       hub,
		tokens:    newTokenClient("", ""),
		log:       func(_, _ string, _ map[string]any) {},
		ready:     func() error { return nil },
	}
	ts := httptest.NewServer(srv.routes())
	t.Cleanup(ts.Close)
	t.Cleanup(buffer.Drain) // idempotent (drainOnce) — test có thể Drain sớm hơn
	return ts, p, buffer, hub
}

func wsURL(ts *httptest.Server, attemptID, token string) string {
	scheme := "ws"
	if strings.HasPrefix(ts.URL, "https") {
		scheme = "wss"
	}
	return scheme + strings.TrimPrefix(strings.TrimPrefix(ts.URL, "http"), "https") +
		"/api/exam-session/v1/ws?attemptId=" + attemptID + "&token=" + token
}

func readFrame(t *testing.T, conn *websocket.Conn) map[string]any {
	t.Helper()
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, data, err := conn.ReadMessage()
	if err != nil {
		t.Fatalf("read frame: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatalf("frame JSON hỏng: %v (%s)", err, data)
	}
	return m
}

// ---- JWT ----

func TestVerifyJWT(t *testing.T) {
	now := time.Now()
	cases := []struct {
		name    string
		token   string
		wantErr bool
	}{
		{"hợp lệ", mintToken("u1", "wakii-auth", now.Add(time.Hour), testSecret), false},
		{"hợp lệ iss mock (legacy e2e)", mintToken("u1", "auth-mock", now.Add(time.Hour), testSecret), false},
		{"không iss (CI smoke token)", mintToken("u1", "", now.Add(time.Hour), testSecret), false},
		{"hết hạn", mintToken("u1", "wakii-auth", now.Add(-time.Minute), testSecret), true},
		{"sai secret", mintToken("u1", "wakii-auth", now.Add(time.Hour), "other-secret"), true},
		{"iss lạ", mintToken("u1", "evil", now.Add(time.Hour), testSecret), true},
		{"thiếu sub", mintToken("", "wakii-auth", now.Add(time.Hour), testSecret), true},
		{"garbage", "abc.def.ghi", true},
		{"3 segment rỗng", "..", true},
	}
	for _, tc := range cases {
		_, err := verifyJWT(tc.token, testSecret, now)
		if (err != nil) != tc.wantErr {
			t.Errorf("%s: err=%v wantErr=%v", tc.name, err, tc.wantErr)
		}
	}
	// alg none bị chặn tường minh (header alg ≠ HS256)
	algNone := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`)) +
		"." + base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"u1"}`)) + "."
	if _, err := verifyJWT(algNone, testSecret, now); err == nil {
		t.Error("alg=none phải bị chặn")
	}
}

// ---- WS flow ----

func TestWSDraftDiffFlowsToBuffer(t *testing.T) {
	ts, p, buffer, _ := newTestServer(t)
	attempt := "b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6"
	conn, resp, err := websocket.DefaultDialer.Dial(
		wsURL(ts, attempt, mintToken("user-ws", "wakii-auth", time.Now().Add(time.Hour), testSecret)), nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	defer conn.Close()
	if resp.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("upgrade status: %d", resp.StatusCode)
	}

	if m := readFrame(t, conn); m["type"] != "ready" {
		t.Fatalf("frame đầu phải ready: %v", m)
	}

	// draft.diff → ack; buffer nhận đủ 2 events cùng userID từ token sub
	diff, _ := json.Marshal(map[string]any{"type": "draft.diff", "events": []map[string]any{
		{"questionUuid": "q-1", "payload": "B", "seq": 1},
		{"questionUuid": "q-2", "payload": map[string]any{"blanks": map[string]string{"3": "done"}}, "seq": 2},
	}})
	if err := conn.WriteMessage(websocket.TextMessage, diff); err != nil {
		t.Fatalf("write diff: %v", err)
	}
	if m := readFrame(t, conn); m["type"] != "ack" || m["count"].(float64) != 2 {
		t.Fatalf("phải ack count=2: %v", m)
	}
	buffer.Drain() // flush mọi queue — trả lời ngay không đợi 5s
	sent := p.all()
	if len(sent) != 1 || sent[0].key != attempt {
		t.Fatalf("1 envelope key=attemptId, có %+v", sent)
	}
	var env Envelope
	if err := json.Unmarshal(sent[0].value, &env); err != nil {
		t.Fatalf("envelope hỏng: %v", err)
	}
	if env.Payload.UserID != "user-ws" || len(env.Payload.Events) != 2 {
		t.Fatalf("payload sai: %+v", env.Payload)
	}
	// payload per-semantic đi nguyên vẹn (JSON RawMessage)
	var q2 struct {
		Blanks map[string]string `json:"blanks"`
	}
	if err := json.Unmarshal(env.Payload.Events[1].Payload, &q2); err != nil || q2.Blanks["3"] != "done" {
		t.Fatalf("event payload không nguyên vẹn: %s (%v)", env.Payload.Events[1].Payload, err)
	}
}

func TestWSAuthAndGuards(t *testing.T) {
	ts, _, _, _ := newTestServer(t)
	attempt := "b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6"

	// token sai → 401 TRƯỚC upgrade (service là biên thật — layer 2)
	_, resp, err := websocket.DefaultDialer.Dial(wsURL(ts, attempt, "garbage"), nil)
	if err == nil {
		t.Fatal("token garbage phải bị chặn")
	}
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("muốn 401, có %d", resp.StatusCode)
	}
	// attemptId không uuid → 400
	_, resp2, err := websocket.DefaultDialer.Dial(wsURL(ts, "not-a-uuid", mintToken("u", "wakii-auth", time.Now().Add(time.Hour), testSecret)), nil)
	if err == nil || resp2.StatusCode != http.StatusBadRequest {
		t.Fatalf("attemptId sai shape phải 400, có %v %v", err, resp2)
	}
}

func TestWSSpeechStreamThrough(t *testing.T) {
	ts, p, buffer, _ := newTestServer(t)
	attempt := "b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6"
	conn, _, err := websocket.DefaultDialer.Dial(
		wsURL(ts, attempt, mintToken("user-spk", "wakii-auth", time.Now().Add(time.Hour), testSecret)), nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	defer conn.Close()
	_ = readFrame(t, conn) // ready

	// binary TRƯỚC speech.start → error frame, KHÔNG crash
	_ = conn.WriteMessage(websocket.BinaryMessage, []byte("audio-early"))
	if m := readFrame(t, conn); m["type"] != "error" || m["code"] != "SPEECH_NOT_STARTED" {
		t.Fatalf("phải SPEECH_NOT_STARTED: %v", m)
	}

	// speech.start (tokenClient không baseURL → mode fake) → speech.ready
	start, _ := json.Marshal(map[string]any{"type": "speech.start", "questionUuid": "q-spk"})
	_ = conn.WriteMessage(websocket.TextMessage, start)
	m := readFrame(t, conn)
	if m["type"] != "speech.ready" || m["mode"] != "fake" {
		t.Fatalf("phải speech.ready fake: %v", m)
	}
	if tok, _ := m["token"].(string); !strings.HasPrefix(tok, "local-dev-") {
		t.Fatalf("token dev cục bộ sai shape: %v", m["token"])
	}

	// audio chunks: stream-through — đếm process-global, KHÔNG persist (không
	// envelope nào chứa audio; buffer trống)
	chunk := make([]byte, 4096)
	for i := 0; i < 3; i++ {
		if err := conn.WriteMessage(websocket.BinaryMessage, chunk); err != nil {
			t.Fatalf("write chunk: %v", err)
		}
	}
	deadline := time.Now().Add(time.Second)
	for globalSpeechBytes.Load() < 3*4096 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if got := globalSpeechBytes.Load(); got != 3*4096 {
		t.Fatalf("bytes proxy đếm sai: %d", got)
	}
	if frames := globalSpeechFrames.Load(); frames != 3 {
		t.Fatalf("frames đếm sai: %d", frames)
	}
	buffer.Drain()
	if len(p.all()) != 0 {
		t.Fatalf("audio KHÔNG ĐƯỢC đi vào Kafka (§12.6), có %d envelope", len(p.all()))
	}
}

func TestWSPingPong(t *testing.T) {
	ts, _, _, _ := newTestServer(t)
	attempt := "b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6"
	conn, _, err := websocket.DefaultDialer.Dial(
		wsURL(ts, attempt, mintToken("user-ping", "wakii-auth", time.Now().Add(time.Hour), testSecret)), nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	defer conn.Close()
	_ = readFrame(t, conn)
	_ = conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"ping"}`))
	if m := readFrame(t, conn); m["type"] != "pong" {
		t.Fatalf("phải pong: %v", m)
	}
}

// ---- REST presence ----

func TestPresenceREST(t *testing.T) {
	ts, _, _, hub := newTestServer(t)
	attempt := "b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6"
	token := mintToken("user-rest", "wakii-auth", time.Now().Add(time.Hour), testSecret)

	// 401 thiếu token (service tự chặn — layer 2)
	resp, err := http.Get(ts.URL + "/api/exam-session/v1/attempts/" + attempt + "/presence")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("thiếu token phải 401, có %d", resp.StatusCode)
	}

	req, _ := http.NewRequest("GET", ts.URL+"/api/exam-session/v1/attempts/"+attempt+"/presence", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	defer resp.Body.Close()
	var body struct {
		Online    bool `json:"online"`
		TTL       int  `json:"ttlSeconds"`
		Instances int  `json:"instances"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Online {
		t.Fatal("chưa có session — phải offline")
	}

	// session mở (Register) → online + instances 1
	ctx := context.Background()
	hub.Register(ctx, attempt)
	resp2, _ := http.NewRequest("GET", ts.URL+"/api/exam-session/v1/attempts/"+attempt+"/presence", nil)
	resp2.Header.Set("Authorization", "Bearer "+token)
	resp3, err := http.DefaultClient.Do(resp2)
	if err != nil {
		t.Fatalf("do2: %v", err)
	}
	defer resp3.Body.Close()
	var body2 struct {
		Online    bool `json:"online"`
		Instances int  `json:"instances"`
	}
	_ = json.NewDecoder(resp3.Body).Decode(&body2)
	if !body2.Online || body2.Instances != 1 {
		t.Fatalf("sau Register phải online/1: %+v", body2)
	}
	hub.Unregister(ctx, attempt)
}

// ---- handshake guard ----

func TestHandshakeLimiter(t *testing.T) {
	l := newHandshakeLimiter(10, 40)
	// burst 40 cho phép; vọt qua 40 trong 1 tick → deny
	allowed, denied := 0, 0
	for i := 0; i < 60; i++ {
		if l.allow("10.0.0.1") {
			allowed++
		} else {
			denied++
		}
	}
	if allowed != 40 || denied != 20 {
		t.Fatalf("burst 40 sai: allowed=%d denied=%d", allowed, denied)
	}
	// IP khác không bị ảnh hưởng
	if !l.allow("10.0.0.2") {
		t.Fatal("IP khác phải vào được")
	}
}
