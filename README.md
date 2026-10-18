# Metal Mainnet Node — DevOps Assignment

Deployment of a Metal mainnet OP Stack node with monitoring, alerting,
JSON-RPC verification, and load testing.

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

## Host environment

- Operating system: Ubuntu 24.04
- Container orchestration: Docker Compose
- CPU: 4 vCPUs
- RAM: Approximately 6 GiB
- Storage: Approximately 244 GiB

## Prerequisites

Install Docker Engine with the Docker Compose plugin, Git, and curl.

An Ethereum mainnet execution RPC endpoint is required. It must provide
the historical L1 data needed by the OP Stack derivation pipeline.

An Ethereum Beacon API endpoint is also required for blob retrieval.

## Configuration

Copy the example environment file:

```bash
cp .env.example .env
chmod 600 .env
```

Edit `.env` and configure:

- `L1_RPC_URL`: Ethereum L1 execution RPC endpoint
- `L1_BEACON_URL`: Ethereum Beacon API endpoint
- `GRAFANA_ADMIN_PASSWORD`: Strong Grafana administrator password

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
chown 65534:65534 monitoring/alertmanager/secrets/smtp_password
chmod 600 monitoring/alertmanager/secrets/smtp_password
```

Review `monitoring/alertmanager/alertmanager.yml` and configure the
SMTP sender, recipient, and server settings for your environment.

Never commit `.env`, JWT secrets, SMTP passwords, or blockchain databases.

## Start the deployment

```bash
docker compose up -d
docker compose ps
```

All six services use the `unless-stopped` restart policy.

Persistent storage is configured through Docker Compose volumes and
bind mounts.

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

To access Grafana from a workstation, use an SSH tunnel:

```bash
ssh -L 3000:127.0.0.1:3000 USER@SERVER_IP
```

Then open `http://127.0.0.1:3000`.

The Grafana username is `admin`; the password is configured in `.env`.

## RPC verification

Check the Metal chain ID:

```bash
curl -sS http://127.0.0.1:8545 \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
```

Expected Metal mainnet chain ID: `1750` (`0x6d6`).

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

These methods were verified to return valid Metal mainnet data.

## Monitoring

Prometheus scrapes metrics from:

- Prometheus itself
- op-reth
- op-node
- Node Exporter

Prometheus configuration:

```text
monitoring/prometheus/prometheus.yml
```

Grafana dashboards:

```text
monitoring/grafana/dashboards/metal-node.json
monitoring/grafana/dashboards/host-infrastructure.json
```

Dashboards are provisioned automatically.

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

## Load testing

Grafana k6 is used to test the local JSON-RPC endpoint.

Test script:

```text
tests/k6/rpc-baseline.js
```

Example:

```bash
k6 run --vus 10 --duration 60s tests/k6/rpc-baseline.js
```

Saved results:

```text
tests/k6/results/rpc-10vus.json
tests/k6/results/rpc-50vus.json
```

See `docs/performance.md` for measured results and optimization analysis.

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

The Metal execution client successfully connected to peers and
advanced its local unsafe L2 head to block 40,273,131.

However, at the time of testing, forward L2 progress was stalled.
The op-node derivation pipeline had not established nonzero active
synchronization heads, despite loading previously persisted L2 heads.

The deployment therefore demonstrates initial synchronization and
working local RPC, but **does not claim to be fully synchronized or
production-ready**.

Troubleshooting included reviewing client logs, L1 execution RPC
connectivity, Beacon API connectivity, and configuring a secondary
Beacon endpoint for historical blob retrieval.

Further investigation of the derivation pipeline is required.

## Security considerations

- Sensitive credentials are excluded from Git.
- JSON-RPC and administrative web interfaces bind to localhost.
- The SMTP password is stored in a separate permission-restricted file.
- The Engine API JWT is stored outside version control.
- P2P connectivity is exposed on port 30303 TCP/UDP.
- No Docker health checks are configured; Prometheus independently
  monitors service availability and synchronization indicators.

## Project structure

```text
.
├── compose.yaml
├── .env.example
├── .gitignore
├── README.md
├── docs/
│   └── performance.md
├── monitoring/
│   ├── alertmanager/
│   ├── grafana/
│   │   ├── dashboards/
│   │   └── provisioning/
│   └── prometheus/
│       └── rules/
└── tests/
    └── k6/
        ├── rpc-baseline.js
        └── results/
```
