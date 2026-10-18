import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 50 },
    { duration: '1m', target: 100 },
    { duration: '1m', target: 150 },
    { duration: '1m', target: 200 },
    { duration: '1m', target: 250 },
    { duration: '1m', target: 300 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: [
      { threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '30s' },
    ],
    http_req_duration: [
      { threshold: 'p(95)<1000', abortOnFail: true, delayAbortEval: '30s' },
    ],
    checks: [
      { threshold: 'rate>0.99', abortOnFail: true, delayAbortEval: '30s' },
    ],
  },
};

const URL = 'http://127.0.0.1:8545';

export default function () {
  const response = http.post(
    URL,
    JSON.stringify({
      jsonrpc: '2.0',
      method: 'eth_blockNumber',
      params: [],
      id: 1,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: '5s',
    }
  );

  check(response, {
    'HTTP status is 200': (r) => r.status === 200,
    'valid RPC response': (r) => {
      try {
        const body = r.json();
        return Boolean(body.result) && !body.error;
      } catch {
        return false;
      }
    },
  });

  sleep(1);
}
