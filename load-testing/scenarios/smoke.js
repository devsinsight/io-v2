/**
 * Smoke Test
 * Minimal load to verify system works without errors
 * 
 * Duration: 1 minute
 * VUs: 10
 * Purpose: Sanity check before running heavier tests
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import { generateCardRequestPayload } from '../utils/payload-generator.js';

// Custom metrics
const errorRate = new Rate('errors');
const requestDuration = new Trend('request_duration');

// Test configuration
export const options = {
  vus: 10,
  duration: '1m',
  thresholds: {
    'http_req_duration': ['p(95)<1000'], // 95% of requests should be below 1s
    'http_req_failed': ['rate<0.1'],     // Error rate should be below 10%
    'errors': ['rate<0.1'],              // Custom error rate
  },
};

// Base URL
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // Generate payload
  const payload = generateCardRequestPayload({
    forceError: false, // No forced errors in smoke test
    useDuplicateDNI: false
  });

  // Make request
  const url = `${BASE_URL}/cards/issue`;
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: '10s',
  };

  const startTime = Date.now();
  const response = http.post(url, JSON.stringify(payload), params);
  const duration = Date.now() - startTime;

  requestDuration.add(duration);

  // Validation
  const success = check(response, {
    'status is 202': (r) => r.status === 202,
    'has requestId': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.requestId !== undefined;
      } catch (e) {
        return false;
      }
    },
    'has status PENDING': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.status === 'PENDING';
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);

  // Think time: 1-3 seconds between requests
  sleep(Math.random() * 2 + 1);
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
  };
}

function textSummary(data, options) {
  const indent = options.indent || '';
  const enableColors = options.enableColors || false;

  let summary = '\n' + indent + '======== Smoke Test Summary ========\n';
  summary += indent + `Duration: ${data.state.testRunDurationMs / 1000}s\n`;
  summary += indent + `VUs: ${data.metrics.vus.values.max}\n`;
  summary += indent + `Requests: ${data.metrics.http_reqs.values.count}\n`;
  summary += indent + `Request Rate: ${data.metrics.http_reqs.values.rate.toFixed(2)} req/s\n`;
  summary += indent + `Response Time (avg): ${data.metrics.http_req_duration.values.avg.toFixed(2)}ms\n`;
  summary += indent + `Response Time (p95): ${data.metrics.http_req_duration.values['p(95)'].toFixed(2)}ms\n`;
  summary += indent + `Error Rate: ${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)}%\n`;
  summary += indent + '====================================\n';

  return summary;
}
