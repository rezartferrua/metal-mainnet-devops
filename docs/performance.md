# Metal Mainnet RPC Performance Evaluation

## Test environment

- OS: Ubuntu 24.04
- CPU: 4 vCPUs
- RAM: approximately 5.8 GiB
- Storage: approximately 244 GiB
- Execution client: op-reth v2.3.3
- Consensus client: op-node v1.19.3
- Load-testing tool: Grafana k6 v2.3.0
- RPC endpoint: http://127.0.0.1:8545

## Methodology

The k6 test script is located at:

`tests/k6/rpc-baseline.js`

Each virtual user repeatedly invokes the `eth_blockNumber` JSON-RPC
method with a one-second sleep between iterations.

The test checks:
- HTTP response status is 200.
- The JSON-RPC response contains a valid result.

Configured thresholds:
- 95th percentile response latency below 1,000 ms.
- Failed HTTP request rate below 1%.

Three load levels were tested: 1, 10, and 50 virtual users.

## Results

| VUs | Duration | Requests | Throughput | Average latency | p95 latency | Maximum latency | Errors |
|-----|----------|----------|------------|-----------------|-------------|-----------------|--------|
| 1 | 30 s | 30 | ~1 req/s | 0.43 ms | 0.61 ms | 0.94 ms | 0% |
| 10 | 60 s | 600 | 9.98 req/s | 0.74 ms | 1.13 ms | 3.89 ms | 0% |
| 50 | 60 s | 3,000 | 49.89 req/s | 1.22 ms | 2.82 ms | 12.26 ms | 0% |

Total requests: 3,630.

All HTTP requests and JSON-RPC validation checks passed.

Saved k6 results:
- `tests/k6/results/rpc-10vus.json`
- `tests/k6/results/rpc-50vus.json`

The 1-VU baseline results were recorded from terminal output.

## Resource utilization

After testing, the observed container memory usage was approximately:

| Service | Memory usage |
|---------|--------------|
| op-reth | 2.83 GiB |
| op-node | 170 MiB |
| Prometheus | 100 MiB |
| Grafana | 117 MiB |
| Alertmanager | 21 MiB |
| Node Exporter | 10 MiB |

Configured memory limits:
- op-reth: 4 GiB
- op-node: 1 GiB
- Prometheus: 512 MiB
- Grafana: 512 MiB
- Alertmanager: 128 MiB
- Node Exporter: 128 MiB

Additional host observations:
- Peak CPU usage over the sampled hour: approximately 8.7%.
- Minimum available RAM over the sampled hour: approximately 2.50 GiB.
- Approximately 179 GiB of disk space remained available.
- No swap was configured.
- No OOM kills were observed for the blockchain clients.

The one-hour CPU and memory measurements are not isolated
exclusively to the k6 test intervals.

## Analysis

RPC latency increased modestly as the number of virtual users rose.

At 50 VUs, the node processed approximately 50 lightweight RPC
requests per second with no observed errors and a p95 latency
below 3 ms.

These results suggest that CPU and memory were not the primary
bottlenecks for this particular workload.

## Optimization decisions

1. Retain the existing container memory limits because the measured
   workload did not demonstrate memory pressure or OOM failures.

2. Keep the JSON-RPC endpoint bound to localhost to avoid exposing
   an unauthenticated administrative or application endpoint publicly.

3. Retain Prometheus monitoring of node availability, synchronization
   progress, CPU, memory, and disk usage.

4. Avoid changing client resource settings without evidence of a
   specific bottleneck.

5. Consider configuring swap for additional resilience on a
   memory-constrained VPS, after evaluating disk performance.

6. Investigate the L2 derivation stall separately from RPC
   request-handling performance.

## Limitations

The load tests use only the lightweight `eth_blockNumber` method.

They do not measure:
- Maximum sustainable RPC throughput.
- Heavy methods such as historical logs or complex state queries.
- Performance under geographically distributed clients.
- Performance of a fully synchronized blockchain node.
- Long-duration load, disk I/O saturation, or database growth.

The node had not completed synchronization during testing.

Consequently, these results demonstrate local JSON-RPC responsiveness,
not production readiness or maximum blockchain node capacity.

## Conclusion

The deployment successfully served 3,630 lightweight JSON-RPC
requests across three load levels without errors.

At approximately 50 requests per second, observed latency remained
low and the host retained substantial CPU and memory headroom.

Further testing should follow resolution of the synchronization stall,
using heavier RPC methods and longer sustained workloads.
