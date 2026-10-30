// loadtest — harness số liệu Appendix C cho exam-session-svc (master plan §16
// T5 Step 3: "10k concurrent connections, 170 msg/s sustained").
//
// Model exam-day (§28 simulation A):
//   - start-herd: 10k WS connects trong ~6 phút ≈ 28 handshakes/s  → -ramp 28
//   - steady state: autosave batch ≈ 140–170 msg/s cluster-wide    → 10k conns
//     × 1 draft.diff mỗi -interval (60s ≈ 167 msg/s)
//
// Chạy (host hoặc container golang):
//
//	go run ./cmd/loadtest -url ws://localhost:8082/api/exam-session/v1/ws \
//	  -secret <JWT_SECRET> -n 10000 -ramp 28 -interval 60s -duration 10m
//
// Mỗi conn: dial (?token=<HS256 mint local>&attemptId=<uuid>) → hello →
// draft.diff 1 event mỗi interval → đợi ack. Đo: connect success/p95, msgs/s,
// acks/s, ack p50/p95/p99, lỗi. In summary JSON; exit 1 nếu errorRate > 1%
// hoặc ackRate < 90% msgs.
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"math"
	"os"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type result struct {
	Connected   int64   `json:"connected"`
	ConnectFails int64  `json:"connectFails"`
	MsgsSent    int64   `json:"msgsSent"`
	Acks        int64   `json:"acks"`
	Errors      int64   `json:"errors"`
	ConnectP50ms float64 `json:"connectP50ms"`
	ConnectP95ms float64 `json:"connectP95ms"`
	AckP50ms    float64 `json:"ackP50ms"`
	AckP95ms    float64 `json:"ackP95ms"`
	AckP99ms    float64 `json:"ackP99ms"`
	MsgPerSec   float64 `json:"msgPerSec"`
	DurationSec float64 `json:"durationSec"`
}

func mintToken(secret string, now time.Time) string {
	b64 := func(o any) string {
		b, _ := json.Marshal(o)
		return base64.RawURLEncoding.EncodeToString(b)
	}
	head := b64(map[string]string{"alg": "HS256", "typ": "JWT"})
	payload := b64(map[string]any{
		"sub": "11111111-1111-4111-8111-111111111111", "iss": "wakii-auth",
		"iat": now.Unix(), "exp": now.Add(2 * time.Hour).Unix(),
	})
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(head + "." + payload))
	return head + "." + payload + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func main() {
	url := flag.String("url", "ws://localhost:8082/api/exam-session/v1/ws", "WS endpoint")
	secret := flag.String("secret", "", "JWT_SECRET (bắt buộc)")
	n := flag.Int("n", 10000, "số connection đồng thời")
	ramp := flag.Int("ramp", 28, "handshake/giây (Appendix C start-herd ≈ 28)")
	interval := flag.Duration("interval", 60*time.Second, "chu kỳ draft.diff per conn (60s ≈ 167 msg/s @10k)")
	duration := flag.Duration("duration", 10*time.Minute, "thời gian giữ load sau ramp")
	flag.Parse()
	if *secret == "" {
		fmt.Fprintln(os.Stderr, "-secret bắt buộc (JWT_SECRET của service)")
		os.Exit(2)
	}

	token := mintToken(*secret, time.Now())
	var (
		connected, connectFails, msgsSent, acks, errs atomic.Int64
		ackLatMu                                      sync.Mutex
		ackLat                                        []float64
		connLat                                       []float64
	)
	lat := func(m *[]float64, mu *sync.Mutex, ms float64) {
		mu.Lock()
		*m = append(*m, ms)
		mu.Unlock()
	}

	stop := make(chan struct{})
	var wgConn sync.WaitGroup
	start := time.Now()

	// start-herd: ramp handshakes/giây đến n conns
	go func() {
		tick := time.NewTicker(time.Second / time.Duration(*ramp))
		defer tick.Stop()
		for i := 0; i < *n; i++ {
			select {
			case <-stop:
				return
			case <-tick.C:
			}
			wgConn.Add(1)
			go func(i int) {
				defer wgConn.Done()
				attempt := uuid.NewString()
				t0 := time.Now()
				dialer := websocket.Dialer{HandshakeTimeout: 10 * time.Second}
				conn, _, err := dialer.Dial(*url+"?attemptId="+attempt+"&token="+token, nil)
				if err != nil {
					connectFails.Add(1)
					return
				}
				connected.Add(1)
				lat(&connLat, &ackLatMu, float64(time.Since(t0).Milliseconds()))
				defer conn.Close()
				_ = conn.SetReadDeadline(time.Now().Add(*duration + 2*time.Minute))
				_ = conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"hello"}`))

				ticker := time.NewTicker(*interval)
				defer ticker.Stop()
				done := make(chan struct{})
				go func() {
					<-time.After(*duration)
					close(done)
				}()
				seq := int64(0)
				for {
					select {
					case <-done:
						return
					case <-ticker.C:
						msg, _ := json.Marshal(map[string]any{
							"type": "draft.diff",
							"events": []map[string]any{{
								"questionUuid": fmt.Sprintf("q-%d", i%500),
								"payload":      fmt.Sprintf("v-%d", seq),
								"seq":          seq,
							}},
						})
						seq++
						tSent := time.Now()
						if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
							errs.Add(1)
							return
						}
						msgsSent.Add(1)
						// đợi 1 frame bất kỳ (ack/ready/pong) — đo ack latency thô
						_ = conn.SetReadDeadline(time.Now().Add(30 * time.Second))
						if _, _, err := conn.ReadMessage(); err != nil {
							errs.Add(1)
							return
						}
						acks.Add(1)
						lat(&ackLat, &ackLatMu, float64(time.Since(tSent).Milliseconds()))
					}
				}
			}(i)
		}
	}()

	// ramp window + duration → tổng thời gian đo
	total := time.Duration(*n)/time.Duration(*ramp)*time.Second + *duration
	<-time.After(total)
	close(stop)
	wgConn.Wait()
	elapsed := time.Since(start).Seconds()

	p := func(arr *[]float64, mu *sync.Mutex, q float64) float64 {
		mu.Lock()
		defer mu.Unlock()
		if len(*arr) == 0 {
			return 0
		}
		s := append([]float64(nil), (*arr)...)
		sort.Float64s(s)
		return s[int(math.Min(float64(len(s)-1), math.Ceil(q*float64(len(s)))-1))]
	}

	res := result{
		Connected: connected.Load(), ConnectFails: connectFails.Load(),
		MsgsSent: msgsSent.Load(), Acks: acks.Load(), Errors: errs.Load(),
		ConnectP50ms: p(&connLat, &ackLatMu, 0.5), ConnectP95ms: p(&connLat, &ackLatMu, 0.95),
		AckP50ms: p(&ackLat, &ackLatMu, 0.5), AckP95ms: p(&ackLat, &ackLatMu, 0.95), AckP99ms: p(&ackLat, &ackLatMu, 0.99),
		MsgPerSec: float64(msgsSent.Load()) / elapsed, DurationSec: elapsed,
	}
	out, _ := json.MarshalIndent(res, "", "  ")
	fmt.Println(string(out))

	errorRate := float64(res.Errors+res.ConnectFails) / float64(res.Connected+res.ConnectFails+1)
	if errorRate > 0.01 || (res.MsgsSent > 0 && float64(res.Acks)/float64(res.MsgsSent) < 0.9) {
		fmt.Fprintf(os.Stderr, "FAIL — errorRate=%.3f ackRate=%.3f\n", errorRate, float64(res.Acks)/math.Max(1, float64(res.MsgsSent)))
		os.Exit(1)
	}
	fmt.Printf("PASS — %d conns, %.1f msg/s, ackP95=%.1fms\n", res.Connected, res.MsgPerSec, res.AckP95ms)
}
