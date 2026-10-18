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
