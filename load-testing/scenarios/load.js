/**
 * Load Test
 * Normal expected load to test system performance
 * 
 * Duration: 5 minutes
 * VUs: Ramp up to 100
 * Purpose: Simulate normal production traffic
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { generateCardRequestPayload } from '../utils/payload-generator.js';

// Custom metrics
const errorRate = new Rate('errors');
const duplicateRequests = new Counter('duplicate_requests');
const errorRequests = new Counter('error_requests');
const requestDuration = new Trend('request_duration');

// Test configuration with stages
export const options = {
  stages: [
    { duration: '1m', target: 20 },   // Ramp up to 20 users
    { duration: '2m', target: 100 },  // Ramp up to 100 users
    { duration: '2m', target: 100 },  // Stay at 100 users
    { duration: '1m', target: 0 },    // Ramp down to 0 users
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500', 'p(99)<1000'], // 95% < 200ms, 99% < 500ms
    'http_req_failed': ['rate<0.05'],  // Error rate below 5%
    'errors': ['rate<0.05'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // 10% probability of forcing an error
  const shouldForceError = Math.random() < 0.1;
  
  // 5% probability of attempting duplicate
  const shouldAttemptDuplicate = Math.random() < 0.05;

  const payload = generateCardRequestPayload({
    forceError: shouldForceError,
    useDuplicateDNI: shouldAttemptDuplicate
  });

  const url = `${BASE_URL}/cards/issue`;
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: '15s',
  };

  const startTime = Date.now();
  const response = http.post(url, JSON.stringify(payload), params);
  const duration = Date.now() - startTime;

  requestDuration.add(duration);

  // Track request types
  if (shouldForceError) {
    errorRequests.add(1);
  }
  if (shouldAttemptDuplicate) {
    duplicateRequests.add(1);
  }

  // Validation
  const success = check(response, {
    'status is 202 or 409': (r) => r.status === 202 || r.status === 409,
    'response is valid JSON': (r) => {
      try {
        JSON.parse(r.body);
        return true;
      } catch (e) {
        return false;
      }
    },
    'has required fields': (r) => {
      try {
        const body = JSON.parse(r.body);
        if (r.status === 202) {
          return body.requestId !== undefined && body.status !== undefined;
        } else if (r.status === 409) {
          return body.error !== undefined && body.message !== undefined;
        }
        return false;
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);

  // Verify health endpoint occasionally (1% of requests)
  if (Math.random() < 0.01) {
    const healthResponse = http.get(`${BASE_URL}/health`);
    check(healthResponse, {
      'health check succeeds': (r) => r.status === 200,
    });
  }

  // Think time: 0.5-2 seconds
  sleep(Math.random() * 1.5 + 0.5);
}

export function handleSummary(data) {
  console.log('\n======== Load Test Summary ========');
  console.log(`Duration: ${data.state.testRunDurationMs / 1000}s`);
  console.log(`Max VUs: ${data.metrics.vus.values.max}`);
  console.log(`Total Requests: ${data.metrics.http_reqs.values.count}`);
  console.log(`Request Rate: ${data.metrics.http_reqs.values.rate.toFixed(2)} req/s`);
  console.log(`Response Time (avg): ${data.metrics.http_req_duration.values.avg.toFixed(2)}ms`);
  console.log(`Response Time (p95): ${data.metrics.http_req_duration.values['p(95)'].toFixed(2)}ms`);
  console.log(`Response Time (p99): ${data.metrics.http_req_duration.values['p(99)'].toFixed(2)}ms`);
  console.log(`Error Rate: ${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)}%`);
  
  if (data.metrics.duplicate_requests) {
    console.log(`Duplicate Attempts: ${data.metrics.duplicate_requests.values.count}`);
  }
  if (data.metrics.error_requests) {
    console.log(`Forced Error Requests: ${data.metrics.error_requests.values.count}`);
  }
  
  console.log('====================================\n');

  return {
    'stdout': '',
  };
}
