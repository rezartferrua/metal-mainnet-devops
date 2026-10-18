import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 1,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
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
