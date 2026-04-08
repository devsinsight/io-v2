/**
 * Stress Test
 * High load to find system limits and breaking points
 * 
 * Duration: 5 minutes
 * VUs: Ramp up to 500
 * Purpose: Push system beyond normal capacity to identify limits
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { generateCardRequestPayload } from '../utils/payload-generator.js';

// Custom metrics
const errorRate = new Rate('errors');
const timeoutRate = new Rate('timeouts');
const successRate = new Rate('success');
const requestDuration = new Trend('request_duration');

// Stress test configuration
export const options = {
  stages: [
    { duration: '1m', target: 50 },    // Warm up
    { duration: '1m', target: 200 },   // Ramp up to 200
    { duration: '1m', target: 500 },   // Spike to 500
    { duration: '1m', target: 500 },   // Hold at 500
    { duration: '1m', target: 0 },     // Ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<2000', 'p(99)<5000'], // More lenient thresholds
    'http_req_failed': ['rate<0.2'],    // Allow up to 20% failures under stress
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const payload = generateCardRequestPayload({
    forceError: Math.random() < 0.15,  // 15% error rate under stress
    useDuplicateDNI: Math.random() < 0.1 // 10% duplicate attempts
  });

  const url = `${BASE_URL}/cards/issue`;
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: '20s', // Longer timeout for stress conditions
  };

  const startTime = Date.now();
  const response = http.post(url, JSON.stringify(payload), params);
  const duration = Date.now() - startTime;

  requestDuration.add(duration);

  // Check for timeouts
  const timedOut = response.timings.duration >= 20000;
  timeoutRate.add(timedOut);

  // Validation
  const success = check(response, {
    'status is 2xx or 4xx': (r) => r.status >= 200 && r.status < 500,
    'response received': (r) => r.body !== undefined && r.body.length > 0,
  });

  successRate.add(success);
  errorRate.add(!success);

  // Very short think time under stress
  sleep(Math.random() * 0.5);
}

export function handleSummary(data) {
  const summary = {
    duration: data.state.testRunDurationMs / 1000,
    maxVUs: data.metrics.vus.values.max,
    totalRequests: data.metrics.http_reqs.values.count,
    requestRate: data.metrics.http_reqs.values.rate,
    avgResponseTime: data.metrics.http_req_duration.values.avg,
    p95ResponseTime: data.metrics.http_req_duration.values['p(95)'],
    p99ResponseTime: data.metrics.http_req_duration.values['p(99)'],
    maxResponseTime: data.metrics.http_req_duration.values.max,
    errorRate: data.metrics.http_req_failed.values.rate * 100,
  };

  console.log('\n======== Stress Test Summary ========');
  console.log(`Duration: ${summary.duration.toFixed(2)}s`);
  console.log(`Max VUs: ${summary.maxVUs}`);
  console.log(`Total Requests: ${summary.totalRequests}`);
  console.log(`Request Rate: ${summary.requestRate.toFixed(2)} req/s`);
  console.log(`\nResponse Times:`);
  console.log(`  Average: ${summary.avgResponseTime.toFixed(2)}ms`);
  console.log(`  p95: ${summary.p95ResponseTime.toFixed(2)}ms`);
  console.log(`  p99: ${summary.p99ResponseTime.toFixed(2)}ms`);
  console.log(`  Max: ${summary.maxResponseTime.toFixed(2)}ms`);
  console.log(`\nError Rate: ${summary.errorRate.toFixed(2)}%`);
  
  if (data.metrics.timeouts) {
    const timeoutCount = data.metrics.timeouts.values.count || 0;
    const timeoutPct = (timeoutCount / summary.totalRequests * 100).toFixed(2);
    console.log(`Timeouts: ${timeoutCount} (${timeoutPct}%)`);
  }
  
  console.log('====================================\n');

  // Performance assessment
  if (summary.errorRate > 30) {
    console.log('⚠️  WARNING: High error rate indicates system is overwhelmed');
  } else if (summary.errorRate > 10) {
    console.log('⚠️  CAUTION: Moderate error rate under stress');
  } else {
    console.log('✅ System performed well under stress');
  }

  if (summary.p95ResponseTime > 2000) {
    console.log('⚠️  WARNING: High response times detected');
  }

  return {
    'stdout': '',
  };
}
