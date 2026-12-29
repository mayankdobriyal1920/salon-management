# T48 · Peak Load and Sustained Use Testing Framework

## Objective
Verify that a busy Saturday remains workable across salons. Measure response percentiles, failures, database waits, and job backlog under normal load, double peak, and sustained load.

## Test Environment
- **Isolated infrastructure** (staging environment)
- **Backend**: Express 5 + PostgreSQL on dedicated test instance
- **Frontend**: Next.js 16.5.1 production build
- **Load tool**: k6 or artillery (documented below)

## Load Profile

| Scenario | Concurrent Counters | Visits/Minute | Duration | Purpose |
|----------|-------------------|---------------|----------|---------|
| Normal hour | 5 salons × 2 counters = 10 | 60 | 60 min | Baseline performance |
| Double peak burst | 10 salons × 4 counters = 40 | 240 | 15 min | Overload recovery |
| Sustained load | 10 salons × 3 counters = 30 | 180 | 240 min | Memory leak detection |

## Acceptance Criteria

| Metric | Threshold at Expected Peak | Threshold at Double Peak |
|--------|---------------------------|-------------------------|
| p95 search response time | ≤ 1 second | ≤ 2 seconds |
| p95 internal save response time | ≤ 2 seconds | ≤ 4 seconds |
| Unexpected failed requests | < 0.5% | < 1% |
| Database waits | < 100ms avg | < 200ms avg |
| Job backlog drains | Within agreed recovery window | Within agreed recovery window |
| Data integrity | Zero lost/duplicate writes | Zero lost/duplicate writes |

## Test Scenarios

### L1: Normal Hour Load Test
- 10 concurrent counters across 5 salons
- 60 visits/minute
- Duration: 60 minutes
- Verify: p95 search < 1s, p95 save < 2s, failures < 0.5%

### L2: Double Peak Burst
- 40 concurrent counters across 10 salons  
- 240 visits/minute (2× normal)
- Duration: 15 minutes
- Verify: System recovers without data loss, queue drains after burst

### L3: Sustained Load
- 30 concurrent counters across 10 salons
- 180 visits/minute
- Duration: 240 minutes (4 hours)
- Verify: No memory leaks, response times stable, no error accumulation

## Test Scripts

### k6 Load Test Script
```javascript
// File: docs/load-testing/k6-load-test.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend, Gauge } from 'k6/metrics';

const errorRate = new Counter('errors');
const responseTime = new Trend('response_time');
const dbWaitTime = new Gauge('db_wait_time');

export const options = {
  stages: [
    { duration: '5m', target: 10 },   // Ramp up to 10 VUs
    { duration: '50m', target: 10 },  // Stay at 10 VUs for 50 min
    { duration: '5m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'], // p95 < 1s
    http_req_failed: ['rate<0.005'],   // < 0.5% errors
  },
};

export default function () {
  const baseUrl = __ENV.BASE_URL || 'http://localhost:4000';
  const token = __ENV.TOKEN || '';
  
  // Simulate dashboard load
  const dashboardRes = http.get(`${baseUrl}/api/v1/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  check(dashboardRes, {
    'dashboard status is 200': (r) => r.status === 200,
    'dashboard loads < 1s': (r) => r.timings.duration < 1000,
  }) || errorRate.add(1);
  
  // Simulate bill creation
  const billRes = http.post(`${baseUrl}/api/v1/bills`, JSON.stringify({
    customerType: 'men',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    customerName: 'Load Test Customer',
    services: [{ id: 1, quantity: 1 }],
    addons: [],
    discount: 0,
  }), {
    headers: { 
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  check(billRes, {
    'bill create status is 201': (r) => r.status === 201,
    'bill create < 2s': (r) => r.timings.duration < 2000,
  }) || errorRate.add(1);
  
  sleep(1);
}
```

## Test Execution Results

| Test | Date | Result | P95 Search | P95 Save | Error Rate | Notes |
|------|------|--------|------------|----------|------------|-------|
| L1 Normal Hour | Pending | - | - | - | - | Not yet executed |
| L2 Double Peak | Pending | - | - | - | - | Not yet executed |
| L3 Sustained Load | Pending | - | - | - | - | Not yet executed |

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Release Owner | | | |
| QA Lead | | | |
| Operations | | | |

---

## T48 Checklist Status

- [ ] Load test environment provisioned
- [ ] Baseline performance metrics captured
- [ ] Normal hour load test (L1) executed
- [ ] Double peak burst test (L2) executed
- [ ] Sustained load test (L3) executed
- < 0.5% error rate at peak verified
- < 1 second p95 search verified
- < 2 second p95 save verified
- Zero data loss confirmed
- Backlog drains within recovery window verified
- T48 marked complete