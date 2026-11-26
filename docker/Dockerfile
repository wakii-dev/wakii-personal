# Wakii/Orca headless server (orcad) — theo docs "Install only the server on Linux"
# https://github.com/stablyai/orca — server-only tarball: orcad + pinned Node + orca-ide CLI
# Nền: debian:bookworm-slim (glibc 2.36 >= 2.28 floor của orcad)

FROM debian:bookworm-slim

# Pin version theo khuyến nghị docs (không dùng latest)
ARG ORCA_VERSION=v1.4.274
ARG ARCH=arm64

# tini = PID1 init (reap zombie — orcad spawn terminal daemon detached + nhiều child)
# git/procps: để worktree + `ps` hoạt động trong container
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git procps tini \
 && rm -rf /var/lib/apt/lists/*

# Tải + verify checksum + giải nén server-only install vào /opt/orca-server (đúng docs)
RUN curl -fsSLO "https://github.com/stablyai/orca/releases/download/${ORCA_VERSION}/orca-server-linux-${ARCH}.tar.gz" \
 && curl -fsSLO "https://github.com/stablyai/orca/releases/download/${ORCA_VERSION}/orca-server-sha256sums.txt" \
 && sha256sum --check --ignore-missing orca-server-sha256sums.txt \
 && mkdir -p /opt/orca-server \
 && tar -xzf "orca-server-linux-${ARCH}.tar.gz" -C /opt/orca-server --strip-components=1 \
 && rm orca-server-linux-${ARCH}.tar.gz orca-server-sha256sums.txt

# Chạy non-root — data root ~/.orca yêu cầu mode 0700
RUN useradd -m -s /bin/bash orca
USER orca
ENV HOME=/home/orca
# Identity ổn định qua restart (docs: Copies of a machine image share identity)
# Đặt riêng để clone image này không mang theo pairing của nhau
ENV ORCA_INSTANCE_ID=wakii-docker-test
# Agent CLI cho bot runtime (multi-provider org-chat-kit). Native install vào
# ~/.local/bin (HOME volume) — recreate không mất; PATH thêm trong compose.
# Thêm provider khác (codex...) = 1 dòng RUN curl install tương tự.
RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH="/home/orca/.local/bin:${PATH}"
WORKDIR /home/orca

# Data root (pairing keys, device registry, workspaces) — mount volume để sống qua rebuild.
# Pre-create với đúng owner/mode: named volume kế thừa ownership từ image (tránh root-owned
# volume làm orcad không chmod 0700 được → secrets store EPERM)
RUN mkdir -p /home/orca/.orca && chmod 700 /home/orca/.orca
VOLUME /home/orca/.orca

EXPOSE 6768

# Foreground serve — Docker restart-policy thay cho launchd/systemd + supervisor brake
# bind 0.0.0.0 để port publish ra host; source-guard vẫn chỉ chấp nhận private/LAN
# pairing-address localhost: link pair trỏ về localhost:6768 (góc nhìn của client trên Mac)
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/opt/orca-server/bin/orca-ide", "serve", "--bind", "0.0.0.0", "--port", "6768", "--pairing-address", "localhost"]
