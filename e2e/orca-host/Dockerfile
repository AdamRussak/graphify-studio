# Remote Orca runtime for e2e/orca-host. The git fixture lives only in this
# image at /home/dev/repo, which the runner must not have.
# linux/amd64 matches orca-server-linux-x64.tar.gz. On Apple Silicon, Docker
# runs that image under emulation; an arm64 rootfs cannot load the x64 binary.
# linux/amd64 manifest for debian:bookworm-slim (index digest differs by platform).
FROM --platform=linux/amd64 debian:bookworm-slim@sha256:311f7a192fd9a92b165a86b32fa3aae9005b11849bfb1db2d4fd784559ee464f

ARG ORCA_VERSION=1.4.312
ARG SERVER_SHA256

RUN test -n "$SERVER_SHA256" \
  && apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl tar git bsdutils \
  && rm -rf /var/lib/apt/lists/* \
  && curl --retry 3 --fail -fsSL -o /tmp/orca-server-sha256sums.txt \
    "https://github.com/stablyai/orca/releases/download/v${ORCA_VERSION}/orca-server-sha256sums.txt" \
  && curl --retry 3 --fail -fsSL -o /tmp/orca-server-linux-x64.tar.gz \
    "https://github.com/stablyai/orca/releases/download/v${ORCA_VERSION}/orca-server-linux-x64.tar.gz" \
  && echo "${SERVER_SHA256}  /tmp/orca-server-linux-x64.tar.gz" | sha256sum -c - \
  && awk '$2 == "orca-server-linux-x64.tar.gz" { print $1 "  /tmp/orca-server-linux-x64.tar.gz" }' \
    /tmp/orca-server-sha256sums.txt | sha256sum -c - \
  && mkdir -p /opt/orca \
  && tar -xzf /tmp/orca-server-linux-x64.tar.gz -C /opt/orca \
  && ln -sfn "/opt/orca/orca-server-${ORCA_VERSION}-linux-x64/bin/orca-ide" /usr/local/bin/orca \
  && rm -f /tmp/orca-server-linux-x64.tar.gz \
  && orca --version

COPY fixture/graph.json /tmp/fixture-graph.json

RUN mkdir -p /home/dev/repo/src /home/dev/repo/graphify-out \
  && printf 'export const alpha = 1;\n' > /home/dev/repo/src/alpha.ts \
  && cp /tmp/fixture-graph.json /home/dev/repo/graphify-out/graph.json \
  && git -C /home/dev/repo init --quiet -b main \
  && git -C /home/dev/repo config user.email e2e@example.invalid \
  && git -C /home/dev/repo config user.name e2e \
  && git -C /home/dev/repo add . \
  && git -C /home/dev/repo -c commit.gpgsign=false commit --quiet -m fixture \
  && rm -f /tmp/fixture-graph.json

COPY entrypoint.sh /usr/local/bin/orca-e2e-entrypoint
RUN chmod 0755 /usr/local/bin/orca-e2e-entrypoint

ENV ORCA_USER_DATA_PATH=/var/lib/orca-e2e \
  HOME=/root

ENTRYPOINT ["/usr/local/bin/orca-e2e-entrypoint"]
