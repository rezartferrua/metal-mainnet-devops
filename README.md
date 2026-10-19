# Metal Mainnet Node — DevOps Assignment

Deployment of a Metal mainnet OP Stack node with monitoring, alerting,
JSON-RPC verification, and load testing.

**Deployment:** Metal mainnet OP Stack node (`op-reth` and `op-node`) deployed with Docker Compose, Prometheus, Grafana, Alertmanager, and Node Exporter.

**Verification:** RPC queries, k6 load testing, synchronization monitoring, email alert delivery, and an L1 RPC concurrency optimization experiment are documented.

**Current limitation:** Initial block synchronization was observed, but sustained synchronization remains unresolved.

## Reviewer Guide

| Assessment requirement | Documentation |
|---|---|
| Architecture and deployment | [Architecture](#architecture) · [Start the deployment](#start-the-deployment) |
| Machine and blockchain monitoring | [Monitoring](#monitoring) |
| Synchronization-stall email alerts | [Alerting](#alerting) |
| RPC queries and results | [RPC verification](#rpc-verification) |
| Load testing | [Load testing](#load-testing) · `docs/performance.md` |
| Optimization investigation | [L1 RPC Concurrency Optimization Experiment](#l1-rpc-concurrency-optimization-experiment) |
| Reviewer credentials and access | [Reviewer Access](#reviewer-access) |
| Dashboard and email evidence | [Monitoring and Alerting Evidence](#monitoring-and-alerting-evidence) |

## Architecture

The deployment consists of six Docker Compose services:

| Service | Version | Purpose |
|---------|---------|---------|
| op-reth | 2.3.3 | Metal L2 execution client |
| op-node | 1.19.3 | OP Stack consensus and derivation client |
| Prometheus | 3.5.0 | Metrics collection and alert evaluation |
| Grafana | 12.1.1 | Blockchain and host monitoring dashboards |
| Alertmanager | 0.28.1 | Email alert notifications |
| Node Exporter | 1.9.1 | Host CPU, memory, and disk metrics |

The deployment uses Ethereum L1 execution and Beacon API endpoints
for L2 derivation.

```mermaid
flowchart TB
  L1["Ethereum L1 RPC"] --> NODE["op-node"]
  BEACON["Ethereum Beacon API"] --> NODE
  NODE <-->|"Engine API / JWT"| RETH["op-reth"]
  RETH --> RPC["Metal L2 JSON-RPC"]
  GRAF["Grafana"] -->|"PromQL queries"| PROM["Prometheus"]
  PROM -->|"Firing alerts"| ALERT["Alertmanager"]
  ALERT -->|"SMTP"| EMAIL["Email notification"]
  PROM -->|"Scrapes metrics"| NODE
  PROM -->|"Scrapes metrics"| RETH
  PROM -->|"Scrapes metrics"| EXPORTER["Node Exporter"]
  K6["k6 Load Testing"] -->|"eth_blockNumber requests"| RPC
```

## Host environment

- Operating system: Ubuntu 24.04.2 LTS
- Linux kernel: 6.8.0-147-generic
- Virtualization platform: VMware
- CPU: 4 vCPUs (Intel Xeon Gold 6246R @ 3.40 GHz)
- RAM: 5.8 GiB
- Storage: 250 GB virtual disk (244 GiB root filesystem)
- Disk type: Non-rotational virtual disk (SSD-backed storage not verified)
- Swap: Not configured
- Container runtime: Docker Engine 29.9.1
- Container orchestration: Docker Compose v5.6.0

## Deployment Strategy — Why Docker Compose?

Docker Compose was selected to deploy and manage the Metal mainnet
node and its monitoring infrastructure on a single Ubuntu VPS.

The deployment consists of six interconnected services: `op-reth`,
`op-node`, Prometheus, Grafana, Alertmanager, and Node Exporter.

### Reasons for choosing Docker Compose

- **Centralized configuration:** All six services are defined in a
  single version-controlled `compose.yaml` file, rather than separate
  Systemd unit files or individual `docker run` commands.
- **Reproducibility:** Container images, startup arguments, resource
  limits, networking, port mappings, persistent storage, and restart
  policies are declared consistently.
- **Service isolation:** Each component runs in its own container and
  can be restarted or investigated independently.
- **Internal networking:** Docker service discovery enables
  communication between `op-node`, `op-reth`, and monitoring services
  without exposing internal endpoints publicly.
- **Data persistence:** Volumes and bind mounts preserve blockchain
  databases, monitoring data, and configuration across restarts.
- **Operational simplicity:** Deployment, log inspection, and service
  lifecycle management use a consistent command interface.
- **Recovery:** The `unless-stopped` restart policy supports automatic
  recovery after unexpected container termination and host reboot.

### Comparison with the alternatives

**Systemd** is well suited to managing native Linux services, but
would require separate unit definitions and dependency management
for each component.

**Standalone Docker** provides container isolation, but managing
six related containers through individual `docker run` commands
would increase configuration duplication and operational complexity.

**Docker Compose** combines Docker's container isolation with
declarative multi-service management, making it a practical choice
for this single-server deployment.

The main limitation is that Docker Compose does not provide
automatic multi-host failover or high availability.

## Prerequisites

The deployment requires Ubuntu 24.04 LTS, Docker Engine, Docker Compose, Git, and curl.

Install the required system packages:

```bash
sudo apt update
sudo apt install -y ca-certificates curl git
```

Install Docker Engine and Docker Compose from the official Docker repository:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
```

```bash
printf "Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: noble\nComponents: stable\nSigned-By: /etc/apt/keyrings/docker.asc\n" | sudo tee /etc/apt/sources.list.d/docker.sources
```

Install Docker and start the service:

```bash
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

Verify the installation:

```bash
docker --version
docker compose version
sudo docker run --rm hello-world
```

**External dependencies:**

- **Ethereum mainnet execution RPC:** Must provide the historical L1 data required for Metal derivation.
- **Ethereum Beacon API:** Must provide the required blob sidecars, including relevant historical blobs.

Configure these endpoints using `L1_RPC_URL` and `L1_BEACON_URL` in `.env`. See the **Configuration** section.

## Obtain the Repository

Clone the private repository after obtaining GitHub access:

```bash
git clone https://github.com/rezartferrua/metal-mainnet-devops.git
cd metal-mainnet-devops
```

Run the following commands from the repository root.

## Configuration

Copy the example environment file:

```bash
cp .env.example .env
chmod 600 .env
```

Edit `.env` and configure:

- `L1_RPC_URL`: `https://spectrum-02.simplystaking.xyz/dXpmY2NmZHUtMGQxYTgxY2U/ZByZDhe6tmk0VQ/ethereum/mn/1/shared/archive/rpc/`
- `L1_BEACON_URL`: `https://spectrum-01.simplystaking.xyz/dXpmY2NmZHUtMGQxYTgxY2U/ZByZDhe6tmk0VQ/ethereum/mn/1_beacon/shared/pruned/rest/`
- `GRAFANA_ADMIN_PASSWORD`: `28707d240d9cf40e8f5a771819f1e7f4b34506711c7249cf`

Generate an Engine API JWT secret shared by op-reth and op-node:

```bash
mkdir -p jwt
openssl rand -hex 32 > jwt/jwt.hex
chmod 600 jwt/jwt.hex
```

Configure Alertmanager SMTP credentials in:

```text
monitoring/alertmanager/secrets/smtp_password
```

Create this file with the SMTP application password, and restrict
permissions to the UID/GID used by the Alertmanager container:

```bash
mkdir -p monitoring/alertmanager/secrets
chmod 700 monitoring/alertmanager/secrets
read -rsp "SMTP application password: " SMTP_PASSWORD; echo
printf "%s" "$SMTP_PASSWORD" > monitoring/alertmanager/secrets/smtp_password
unset SMTP_PASSWORD
chown 65534:65534 monitoring/alertmanager/secrets/smtp_password
chmod 600 monitoring/alertmanager/secrets/smtp_password
```

Review `monitoring/alertmanager/alertmanager.yml` and configure the
SMTP sender, recipient, and server settings for your environment.

Never commit `.env`, JWT secrets, SMTP passwords, or blockchain databases.

## Start the deployment

The complete Metal mainnet node and monitoring stack are deployed using
the version-controlled `compose.yaml` file. Docker Compose manages all six
services, including their networking, storage mounts, and restart policies.

The deployment follows three steps:

1. Validate the Compose configuration and environment variables.
2. Start the services in detached mode.
3. Verify that all six containers are running.


```bash
docker compose config --quiet
docker compose up -d
docker compose ps
```

### Inspect Startup Logs

Check the blockchain clients for startup errors, L1 connectivity issues, and synchronization activity:

```bash
docker compose logs --tail=100 op-reth op-node
```

Check the monitoring services independently:

```bash
docker compose logs --tail=50 prometheus grafana alertmanager node-exporter
```

A running container does not necessarily mean that the blockchain node is fully synchronized.

### Verify Monitoring Services

Check Prometheus scrape target health:

```bash
curl -fsS http://127.0.0.1:9090/api/v1/targets
```

Verify that the `op-reth`, `op-node`, `node-exporter`, and `prometheus` targets report `health: up`.

Grafana dashboards are provisioned automatically and can be verified through the Grafana web interface after connecting via SSH tunnel.

### Persistence and Recovery

Blockchain databases and monitoring data use persistent storage configured in `compose.yaml`. Container recreation does not intentionally delete these files.

All six services use the `unless-stopped` restart policy to support recovery after unexpected container termination or host reboot.

To restart an individual service without restarting the entire stack:

```bash
docker compose restart op-node
```

Docker Compose manages container lifecycles but does not guarantee successful blockchain synchronization or recovery from application-level stalls.

## Network exposure

| Port | Purpose | Exposure |
|------|---------|----------|
| 8545 | Metal execution JSON-RPC | Localhost |
| 9545 | op-node RPC | Localhost |
| 9090 | Prometheus | Localhost |
| 9093 | Alertmanager | Localhost |
| 3000 | Grafana | Localhost |
| 30303 TCP/UDP | Blockchain P2P | Public |

Management interfaces are intentionally not exposed directly to the internet.

Remote access to management interfaces is provided through SSH port forwarding.
See the **Reviewer Access** section for connection instructions and credentials.

## Reviewer Access

Simply Staking reviewers can use their existing VM SSH credentials.

- **VPS hostname:** `interview-task-svc-ca-05`
- **SSH username:** `chepuxlbrlwevespavuc`
- **SSH password:** `S8eboke$=+$z&qed8ItRop-i03lfro`

SSH tunnel:
`ssh -L 3000:localhost:3000 -L 9090:localhost:9090 -L 9093:localhost:9093 chepuxlbrlwevespavuc@50.21.167.135`

| Service | URL | Credentials |
|---|---|---|
| Grafana | http://localhost:3000 | `admin` / `28707d240d9cf40e8f5a771819f1e7f4b34506711c7249cf` |
| Prometheus | http://localhost:9090 | No application login |
| Alertmanager | http://localhost:9093 | No application login |

All three services are accessible through the SSH tunnel.
The Grafana password is stored as `GRAFANA_ADMIN_PASSWORD` on the VM.

## RPC verification

Check the Metal chain ID:

```bash
curl -sS http://127.0.0.1:8545 \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
```

Expected Metal mainnet chain ID: `1750` (`0x6d6`).

Observed response:

```json
{"jsonrpc":"2.0","id":1,"result":"0x6d6"}
```

Check the latest local block:

```bash
curl -sS http://127.0.0.1:8545 \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

Retrieve block data:

```bash
curl -sS http://127.0.0.1:8545 \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_getBlockByNumber","params":["latest",false],"id":1}'
```

Observed `eth_blockNumber` response from the local Metal mainnet RPC:

```json
{"jsonrpc":"2.0","id":1,"result":"0x26849a2"}
```

The hexadecimal block number `0x26849a2` equals **40,389,026** in decimal. This is the block height reported by the local RPC at the time of testing; it does not establish that the node is fully synchronized or actively advancing.

Observed `eth_getBlockByNumber` result for block **40,389,026**:

- Block hash: `0x483f7342e0b8c1d413a528204e04993e941ffe4780d172d67e7c6b7d169e8cb7`
- Parent hash: `0x03beb9573ed61d066b710601688ab5cef8df71472348e7fa52364047a0bd11b8`
- Transactions: **1** (transaction hash returned in the `transactions` array)
- Gas used: **46,206** (`0xb47e`)

These methods were verified to return valid Metal mainnet data.

## Monitoring

Prometheus collects metrics from four targets: `op-reth`, `op-node`,
Node Exporter, and Prometheus itself. Grafana visualizes these metrics
through two automatically provisioned dashboards.

### Metal Mainnet Node Monitoring

The blockchain dashboard provides visibility into synchronization
progress, execution activity, peer connectivity, and client health.

| Grafana panel | What is monitored | Operational purpose |
|---|---|---|
| L2 Unsafe Head | Latest unsafe L2 block reported by op-node | Tracks consensus-side L2 progress |
| L2 Buffered Unsafe Block | Highest buffered unsafe L2 block | Highlights gaps between received and processed blocks |
| L1 Derivation Position | Ethereum L1 derivation progress | Indicates whether L1 data processing advances |
| Historical Headers Downloaded | Historical block header download progress | Shows execution-client synchronization activity |
| op-node Connected Peers | Number of connected P2P peers | Identifies peer connectivity issues |
| Derivation Pipeline Resets (5m) | Derivation resets over five minutes | Highlights recurring synchronization problems |
| Client Metrics Availability | Prometheus scrape status of op-reth and op-node | Detects unreachable clients |
| Executed L2 Block Height | Canonical L2 execution block height | Tracks execution progress and detects stalls |

The dashboard helps distinguish between different failure scenarios.
For example, a node may have connected peers and receive unsafe blocks
while its executed L2 height remains unchanged.

### Host Infrastructure Monitoring

The infrastructure dashboard uses Node Exporter metrics to monitor
the underlying Ubuntu VPS.

| Grafana panel | What is monitored | Operational purpose |
|---|---|---|
| CPU Usage | Host CPU utilization | Identifies CPU pressure |
| Memory Usage | Host RAM utilization | Identifies memory pressure |
| Root Disk Usage | Root filesystem utilization | Detects storage capacity risks |
| Disk Read Throughput | Disk read activity | Helps investigate storage workloads |
| Disk Write Throughput | Disk write activity | Helps investigate storage workloads |
| Network Receive | Incoming network traffic | Tracks network activity |
| Network Transmit | Outgoing network traffic | Tracks network activity |

Monitoring infrastructure resources is particularly important for
blockchain nodes because synchronization can generate sustained CPU,
memory, storage, and network workloads.

### Monitoring Configuration

- Prometheus scrape configuration:
  `monitoring/prometheus/prometheus.yml`
- Blockchain dashboard:
  `monitoring/grafana/dashboards/metal-node.json`
- Infrastructure dashboard:
  `monitoring/grafana/dashboards/host-infrastructure.json`

Both Grafana dashboards are provisioned automatically during deployment.

Prometheus also evaluates synchronization and availability alert rules.
Firing alerts are forwarded to Alertmanager for email notification,
as documented in the following section.

## Alerting

Prometheus alert rules are defined in:

```text
monitoring/prometheus/rules/metal-alerts.yml
```

Configured alerts include:

- `MetalClientDown`: Blockchain client unavailable
- `MetalDerivationErrors`: OP Stack derivation errors
- `MetalL2SyncStalled`: L2 block height stops advancing

Alertmanager routes notifications through SMTP.

Email notification delivery was tested successfully.

### L2 Synchronization Stall Detection

The `MetalL2SyncStalled` Prometheus rule monitors `reth_blockchain_tree_canonical_chain_height`. It fires when the canonical L2 height has not changed for 15 minutes, both `op-reth` and `op-node` remain reachable (`up == 1`), and the condition persists for another 5 minutes.

Prometheus forwards the firing alert to Alertmanager, which sends an SMTP email to the configured Gmail recipient.

**End-to-end verification:** During an actual synchronization stall, Prometheus reported the alert as `FIRING`, Alertmanager reported it as active through the `gmail-alerts` receiver, and Gmail received the notification. The screenshot is available at `docs/evidence/email_alert_manager.png`.

The rule is defined in `monitoring/prometheus/rules/metal-alerts.yml`. It detects lack of block-height progress, not whether the node has reached the live network tip.

## Load testing

Grafana k6 tested the local `eth_blockNumber` JSON-RPC endpoint.

- Baseline: `tests/k6/rpc-baseline.js` (1, 10, 50 VUs).
- Stress: `tests/k6/rpc-stress.js` (ramp to 300 VUs).
- Total: **62,072 requests, zero observed failures**.
- Stress test: 58,442 requests, 149.57 req/s average, 1.10 ms p95.
- Results: `tests/k6/results/`.

Run the stress test with `k6 run tests/k6/rpc-stress.js`.

These results do not establish maximum sustainable throughput.
See `docs/performance.md` for methodology, results, and limitations.

### Performance results

| Test | Requests | Avg. throughput | p95 latency | Failures |
|---|---:|---:|---:|---:|
| 1 VU | 30 | 1.00 req/s | 2.06 ms | 0 |
| 10 VUs | 600 | 9.98 req/s | 1.68 ms | 0 |
| 50 VUs | 3,000 | 49.88 req/s | 2.87 ms | 0 |
| Up to 300 VUs | 58,442 | 149.57 req/s | 1.10 ms | 0 |
| **Total** | **62,072** | - | - | **0** |

All 62,072 requests succeeded. The stress test averaged 149.57 req/s across its ramp-up and ramp-down, not at a sustained peak. Results apply to local `eth_blockNumber` queries on a node that was not fully synchronized; they do not establish maximum throughput or production readiness.

### L1 RPC Concurrency Optimization Experiment

Based on publicly available open-source documentation for `op-node`, we selected the `--l1.max-concurrency` flag for a limited optimization experiment, increasing its value from the default of 10 to 20.

The experiment was conducted while the node was experiencing synchronization difficulties, limiting our ability to evaluate performance improvements. No measurable benefit was demonstrated in the observed L1 processing activity or L2 block progression. The flag was therefore reverted to its default value.

Detailed methodology, results, and limitations are documented in `docs/performance.md`.

## Operational checks

Inspect running services:

```bash
docker compose ps
```

Inspect blockchain client logs:

```bash
docker compose logs --tail=100 op-reth op-node
```

Inspect resource usage:

```bash
docker stats --no-stream
```

Inspect recent Prometheus alerts through the local Prometheus UI.

## Synchronization status and limitations

The Metal mainnet execution client started from block 0 and
successfully imported L2 blocks through height 1,027.
Peer connectivity and JSON-RPC block-height queries were verified.

The initial verified import milestone was block 1,027. Subsequent
execution RPC queries reported a higher block number, but op-node
continued to report incomplete consensus synchronization. Its logs
showed derivation resets and forkchoice synchronization errors.
Therefore, a higher execution block number alone should not be
interpreted as healthy end-to-end synchronization.

Prometheus detected the stalled block height, fired the
`MetalL2SyncStalled` alert, and Alertmanager successfully
delivered an email notification.

The assignment does not require full synchronization.
This deployment demonstrates that synchronization started,
but it does not claim continuous healthy synchronization,
full synchronization, or production readiness.

Supporting evidence:
- `docs/evidence/sync-status.md`
- `docs/evidence/sync-block-number.json`

Further investigation of consensus/execution coordination
and the derivation pipeline is required.

## Security considerations

- Sensitive credentials are excluded from Git.
- JSON-RPC and administrative web interfaces bind to localhost.
- The SMTP password is stored in a separate permission-restricted file.
- The Engine API JWT is stored outside version control.
- P2P connectivity is exposed on port 30303 TCP/UDP.
- No Docker health checks are configured; Prometheus independently
  monitors service availability and synchronization indicators.

## Project structure

See the tracked project files below for deployment configuration, documentation, monitoring, and test artifacts.

## Monitoring and Alerting Evidence

The following screenshots were captured from the deployed Metal mainnet monitoring stack.

### Metal Mainnet Monitoring Dashboard

The Grafana dashboard displays L2 block height, derivation activity, peer connectivity, and client availability. The execution client reached block 1,027 before synchronization stalled, as documented above.

![Metal Mainnet Monitoring Dashboard](docs/evidence/grafana-metal.png)


### Host Infrastructure Dashboard

Grafana monitors server CPU, memory, disk utilization, disk I/O, and network activity using Node Exporter and Prometheus.

![Host Infrastructure Dashboard](docs/evidence/grafana-host.png)

### Alertmanager Email Notification

A dedicated Gmail account (alerts.rezart@gmail.com) was created specifically for this assignment to send and receive monitoring alerts.

Prometheus detected that the Metal L2 canonical block height had stopped advancing. The MetalL2SyncStalled alert fired, Alertmanager processed it, and Gmail successfully delivered the notification. This verifies the alerting pipeline end to end.

![Alertmanager Email Notification](docs/evidence/email_alert_manager.png)
