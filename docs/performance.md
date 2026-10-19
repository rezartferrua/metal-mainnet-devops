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

Two k6 scripts were used:

- `tests/k6/rpc-baseline.js` for 1, 10, and 50 VU tests.
- `tests/k6/rpc-stress.js` for the ramping stress test.

Both scripts send local JSON-RPC `eth_blockNumber` requests to
`http://127.0.0.1:8545` and validate the HTTP response and
JSON-RPC result.

The baseline script includes a one-second sleep per virtual user.
Its thresholds require p95 latency below 1,000 ms and HTTP
failure rate below 1%.

The stress test ramps from 0 to 300 VUs in six one-minute stages,
followed by a 30-second ramp-down. Its thresholds also check
response validity. All configured thresholds passed.

These tests measure lightweight local RPC responsiveness, not
blockchain synchronization throughput.

## Results

| Test | Requests | Avg throughput | Avg latency | p95 | Max latency | Errors |
|---|---:|---:|---:|---:|---:|---:|
| 1 VU, 30s | 30 | ~1 req/s | 0.598 ms | 2.06 ms | 2.83 ms | 0% |
| 10 VUs, 60s | 600 | 9.98 req/s | 0.842 ms | 1.68 ms | 3.02 ms | 0% |
| 50 VUs, 60s | 3,000 | 49.88 req/s | 1.37 ms | 2.87 ms | 22.78 ms | 0% |
| Ramp to 300 VUs, 390s | 58,442 | 149.57 req/s | 0.493 ms | 1.10 ms | 59.21 ms | 0% |

**Total: 62,072 requests, zero observed failures.**

The stress test ramped through 50, 100, 150, 200, 250 and 300
virtual users, then ramped down to zero. Its average throughput
includes the entire ramping period and is not a sustained peak.
All 116,884 JSON-RPC validation checks passed.

Scripts:
- `tests/k6/rpc-baseline.js`
- `tests/k6/rpc-stress.js`

Saved results:
- `tests/k6/results/rpc-10vus.json`
- `tests/k6/results/rpc-50vus.json`
- `tests/k6/results/rpc-stress.json`

The 1-VU results were recorded from terminal output.

## Resource utilization

During an earlier observation period, container memory usage was approximately:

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

Additional host observations from that earlier period:
- Peak CPU usage over the sampled hour: approximately 8.7%.
- Minimum available RAM over the sampled hour: approximately 2.50 GiB.
- Approximately 179 GiB of disk space remained available.
- No swap was configured.
- No OOM kills were observed for the blockchain clients.

The one-hour CPU and memory measurements are not isolated
to the k6 test intervals and were not specifically captured
during the latest 300-VU stress test.

## Analysis

All four tests completed without HTTP failures or invalid JSON-RPC
responses. At 50 VUs, the baseline achieved approximately 49.88
requests/second with p95 latency of 2.87 ms.

The ramping stress test completed 58,442 requests with zero failures
and p95 latency of 1.10 ms across the entire run.

The stress test used changing concurrency and was conducted separately
from the baseline tests. Differences in latency between these runs
do not establish a causal performance improvement.

These results demonstrate responsiveness for lightweight local RPC
requests, not maximum sustainable throughput.

## Optimization decisions and trade-offs

1. **RPC access:** Keep JSON-RPC bound to localhost. Remote access
   should use SSH tunneling or an authenticated reverse proxy.
   Public exposure increases security and resource-exhaustion risks.

2. **Memory limits:** Retain the current 4 GiB execution-client and
   1 GiB consensus-client limits. Monitor usage during synchronization
   and adjust only if measurements indicate pressure.

3. **L1 RPC concurrency:** Increasing concurrency may improve
   derivation throughput but can increase upstream load and trigger
   provider limits. Restrictive concurrency can protect upstream
   services while slowing synchronization.

4. **RPC batching:** Larger L1 request batches may reduce request
   overhead, but provider batch limits and response sizes must be
   considered. Benchmark changes rather than assuming improvement.

5. **L1 polling:** More frequent polling can detect new L1 data
   sooner but increases request volume. Longer intervals reduce
   traffic at the cost of potentially slower detection.

6. **Storage:** Monitor disk latency, IOPS, throughput, and free
   space during synchronization. Database performance can affect
   block import and historical RPC queries.

7. **Swap:** Consider modest swap capacity for resilience on a
   memory-constrained VPS, after evaluating storage performance.
   Swap does not replace adequate physical memory.

8. **Synchronization:** Investigate consensus/execution forkchoice
   coordination and derivation resets separately from RPC latency.
   A responsive RPC endpoint does not prove that blocks are advancing.

9. **Monitoring:** Retain availability, derivation-error, and stalled
   block-height alerts. Process uptime alone is insufficient to
   establish blockchain synchronization health.

### L1 RPC concurrency experiment

We tested the `op-node` v1.19.3 flag `--l1.max-concurrency`,
which controls the maximum number of concurrent requests to the L1
RPC provider. The default is 10; we temporarily increased it to 20
and recreated only the `op-node` container.

| Observation | Default (10) | Experimental (20) |
| --- | ---: | ---: |
| Historical L1 backward-walk log entries in a 60-second sample | 227 | 227 |
| Reported L2 block height | 40,389,026 | 40,389,026 |

The sampled backward-walk log rate showed no improvement, and the
reported L2 block height did not advance. No explicit RPC rate-limit
or timeout errors were found in the inspected five-minute log window.
However, derivation-reset and possible L1 reorganization warnings
were present.

These short, non-controlled samples are diagnostic observations,
not a rigorous throughput benchmark. Backward-walk log entries
are also not a direct measure of RPC request throughput. The
experiment did not establish that higher concurrency improves
synchronization. We therefore removed the flag, validated the
Compose configuration, and recreated `op-node` to restore the
default of 10. Blockchain data was preserved.

No optimization is claimed to have improved throughput without
controlled before-and-after measurements.

## Limitations

The tests use only the lightweight `eth_blockNumber` RPC method.

They do not establish:
- Maximum sustainable RPC throughput or a breaking point.
- Performance of expensive historical or state queries.
- Performance under geographically distributed clients.
- Performance of a fully synchronized blockchain node.
- Long-duration stability or disk I/O saturation.

The Metal mainnet node began synchronization and imported L2
blocks from height 0 to 1,027. However, canonical block
progression subsequently stalled at height 1,027.

Full synchronization was not required for this evaluation,
but the stalled state is an operational limitation.

The resource measurements in this report were collected during
an earlier observation period, not specifically during the
latest stress test.

## Conclusion

The deployment served 62,072 lightweight JSON-RPC requests
across four test scenarios with zero observed failures.

The ramping stress test reached approximately 300 virtual
users and averaged 149.57 requests/second over the complete
run, with p95 latency of 1.10 ms.

These results demonstrate successful RPC handling at the
tested load levels. They do not establish maximum throughput
or production readiness.

Further testing should follow resolution of the synchronization
stall and include heavier RPC methods, sustained fixed-load
tests, and resource measurements collected during each test.
