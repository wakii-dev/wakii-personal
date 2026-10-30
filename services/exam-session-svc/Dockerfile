# exam-session-svc — Go WS gateway (S3a-T5). Pattern conventions/01 (go-svc cũ):
# build static binary → distroless runtime nonroot. Compose healthcheck chạy
# CHÍNH BINARY với `-probe` (distroless không có shell/wget — binary tự GET
# /readyz rồi exit 0|1; conventions/02 note T5).
# build stage
FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /out/exam-session-svc .

# runtime stage — static binary trên distroless
FROM gcr.io/distroless/static-debian12:nonroot AS runtime
COPY --from=build /out/exam-session-svc /exam-session-svc
EXPOSE 8082
ENTRYPOINT ["/exam-session-svc"]
