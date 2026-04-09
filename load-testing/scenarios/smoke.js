/**
 * Smoke Test - End-to-End Processing Validation
 * Validates complete card issuance pipeline: Request → Issued → Processed
 * 
 * Duration: 1 minute
 * VUs: 5
 * Purpose: Verify system works end-to-end including async processing
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { generateCardRequestPayload } from '../utils/payload-generator.js';

// Custom metrics
const errorRate = new Rate('errors');
const requestDuration = new Trend('request_duration');
const processingDuration = new Trend('processing_duration');
const successfullyProcessed = new Counter('cards_successfully_processed');
const failedProcessing = new Counter('cards_failed_processing');

// Test configuration
export const options = {
  vus: 5,
  duration: '30s',
  thresholds: {
    'http_req_duration': ['p(95)<500'],        // 95% of requests should be below 500ms
    'http_req_failed': ['rate<0.1'],           // HTTP error rate should be below 10%
    'errors': ['rate<0.15'],                   // Custom error rate (includes processing failures)
    'processing_duration': ['p(95)<5000'],     // 95% should process within 5s
    'cards_successfully_processed': ['count>0'], // At least some cards should be processed
  },
};

// Base URL
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // Probability distribution for different scenarios
  const random = Math.random();
  
  let shouldForceError = false;
  let shouldAttemptDuplicate = false;
  let scenario = 'normal';
  
  if (random < 0.20) {
    // 20% force error (to test retry logic and DLQ)
    shouldForceError = true;
    scenario = 'force_error';
  } else if (random < 0.25) {
    // 5% duplicate DNI (to test duplicate handling)
    shouldAttemptDuplicate = true;
    scenario = 'duplicate';
  }
  // 75% normal (subject to processor's random success/failure)

  const payload = generateCardRequestPayload({
    forceError: shouldForceError,
    useDuplicateDNI: shouldAttemptDuplicate
  });
  
  console.log(`[SCENARIO] ${scenario.toUpperCase()} - ForceError: ${shouldForceError}, Duplicate: ${shouldAttemptDuplicate}`);
  
  // Step 1: Create card request
  const issueUrl = `${BASE_URL}/cards/issue`;
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: '10s',
  };

  const startTime = Date.now();
  const issueResponse = http.post(issueUrl, JSON.stringify(payload), params);
  const issueDuration = Date.now() - startTime;

  requestDuration.add(issueDuration);

  // Validate issue response
  const issueSuccess = check(issueResponse, {
    'issue: status is 202': (r) => r.status === 202,
    'issue: has requestId': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.requestId !== undefined;
      } catch (e) {
        return false;
      }
    },
    'issue: has status PENDING': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.status === 'PENDING';
      } catch (e) {
        return false;
      }
    },
  });

  if (!issueSuccess) {
    errorRate.add(true);
    sleep(Math.random() * 2 + 1);
    return;
  }

  // Extract requestId
  let requestId;
  try {
    const body = JSON.parse(issueResponse.body);
    requestId = body.requestId;
  } catch (e) {
    errorRate.add(true);
    sleep(Math.random() * 2 + 1);
    return;
  }

  // Step 2: Poll for processing completion
  // Wait a bit for Kafka processing (typical processing time: 100-500ms)
  sleep(0.5);

  const maxPolls = 10; // Maximum 10 polls (5 seconds total)
  const pollInterval = 0.5; // 500ms between polls
  let processed = false;
  let finalStatus = 'UNKNOWN';
  const processingStartTime = Date.now();

  for (let poll = 0; poll < maxPolls; poll++) {
    const statusUrl = `${BASE_URL}/cards/status/${requestId}`;
    const statusResponse = http.get(statusUrl, params);

    const statusCheck = check(statusResponse, {
      'status: response is 200': (r) => r.status === 200,
      'status: has valid body': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.status !== undefined;
        } catch (e) {
          return false;
        }
      },
    });

    if (!statusCheck) {
      break;
    }

    try {
      const statusBody = JSON.parse(statusResponse.body);
      finalStatus = statusBody.status;

      // Check if processing is complete
      if (finalStatus === 'ISSUED') {
        processed = true;
        const totalProcessingTime = Date.now() - processingStartTime;
        processingDuration.add(totalProcessingTime);
        successfullyProcessed.add(1);
        errorRate.add(false); // Success - no error
        break;
      } else if (finalStatus === 'FAILED') {
        // Processing failed (expected for forceError=true)
        processed = true;
        if (!shouldForceError) {
          // Unexpected failure (processor randomly failed on a normal request)
          failedProcessing.add(1);
          errorRate.add(true);
        } else {
          // Expected failure (we forced an error)
          // Count as failed but not as an error (it's intentional)
          failedProcessing.add(1);
          errorRate.add(false);
        }
        break;
      }

      // Still PENDING or PROCESSING, wait and try again
      if (poll < maxPolls - 1) {
        sleep(pollInterval);
      }
    } catch (e) {
      break;
    }
  }

  // Handle timeout case (polling exhausted without reaching ISSUED/FAILED)
  if (!processed) {
    errorRate.add(true);
    failedProcessing.add(1);
  }

  // Check final status for visibility (doesn't affect metrics, already tracked above)
  check(finalStatus, {
    'processing: completed successfully': (status) => status === 'ISSUED',
    'processing: not stuck in PENDING': (status) => status !== 'PENDING',
  });

  // Think time: 1-3 seconds between iterations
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

  let summary = '\n' + indent + '============ Smoke Test Summary (End-to-End) ============\n';
  summary += indent + `Duration: ${data.state.testRunDurationMs / 1000}s\n`;
  summary += indent + `VUs: ${data.metrics.vus.values.max}\n`;
  summary += indent + `\n`;
  summary += indent + `HTTP Requests:\n`;
  summary += indent + `  Total: ${data.metrics.http_reqs ? data.metrics.http_reqs.values.count : 0}\n`;
  summary += indent + `  Rate: ${data.metrics.http_reqs ? data.metrics.http_reqs.values.rate.toFixed(2) : 0} req/s\n`;
  summary += indent + `  Response Time (avg): ${data.metrics.http_req_duration ? data.metrics.http_req_duration.values.avg.toFixed(2) : 0}ms\n`;
  summary += indent + `  Response Time (p95): ${data.metrics.http_req_duration ? data.metrics.http_req_duration.values['p(95)'].toFixed(2) : 0}ms\n`;
  summary += indent + `  HTTP Error Rate: ${data.metrics.http_req_failed ? (data.metrics.http_req_failed.values.rate * 100).toFixed(2) : 0}%\n`;
  summary += indent + `\n`;
  summary += indent + `Card Processing:\n`;
  summary += indent + `  Successfully Processed: ${data.metrics.cards_successfully_processed ? data.metrics.cards_successfully_processed.values.count : 0}\n`;
  summary += indent + `  Failed Processing: ${data.metrics.cards_failed_processing ? data.metrics.cards_failed_processing.values.count : 0}\n`;
  summary += indent + `  Processing Time (avg): ${data.metrics.processing_duration ? data.metrics.processing_duration.values.avg.toFixed(2) : 0}ms\n`;
  summary += indent + `  Processing Time (p95): ${data.metrics.processing_duration ? data.metrics.processing_duration.values['p(95)'].toFixed(2) : 0}ms\n`;
  summary += indent + `  Overall Error Rate: ${data.metrics.errors ? (data.metrics.errors.values.rate * 100).toFixed(2) : 0}%\n`;
  summary += indent + '==========================================================\n';

  return summary;
}
