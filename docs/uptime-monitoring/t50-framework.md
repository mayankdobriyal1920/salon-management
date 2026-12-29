# T50 · Measure Uptime and Detect Outages

## Objective
Define a monitored service journey covering sign-in availability, data loading, and checkout readiness. Configure probes, dependency indicators, and escalation for missing data. Run simulated outage in staging and verify detection and recovery.

## Service Journey Probes

| Probe | Endpoint | Frequency | Expected | Failure Action |
|-------|----------|-----------|----------|----------------|
| Sign-in availability | `POST /api/v1/auth/login` | 60 seconds | 200 + valid token | Alert named responder |
| Data loading | `GET /api/v1/dashboard` | 60 seconds | 200 + valid data | Alert named responder |
| Checkout readiness | `POST /api/v1/bills` (draft) | 60 seconds | 201 + bill created | Alert named responder |
| Database connectivity | `SELECT 1` | 30 seconds | 1 row returned | Immediate alert |
| S3/R2 object storage | `GET /health/storage` | 60 seconds | 200 OK | Alert with degraded status |

## Dependencies to Monitor

| Component | Check Method | Fail Condition |
|-----------|--------------|----------------|
| PostgreSQL | `SELECT COUNT(*) FROM bills LIMIT 1` | Query fails or > 5s |
| Redis/Cache | `PING` via Redis client | No response in 2s |
| S3/R2 Object Storage | Head object on health bucket | 4xx/5xx response |
| Email (SMTP) | SMTP connection test | Connection refused |
| Paddle API | `/health` endpoint | Non-200 response |

## Alert Escalation

| Severity | Condition | Responder | Notification | Max Response |
|----------|-----------|-----------|--------------|--------------|
| Critical | Dashboard + Bills both down | Release Owner | SMS + Email | 15 minutes |
| Critical | Database down | Release Owner + On-call Engineer | SMS + Email | 15 minutes |
| Warning | Single endpoint degraded | Support Engineer | Email | 1 hour |
| Info | Storage degraded | Support Engineer | Email | 4 hours |

## Simulated Outage Test

### Test S1: Database Outage
1. Block PostgreSQL access from backend
2. Verify dashboard probe detects failure within 2 minutes
3. Verify alert sent to named responder
4. Restore database access
5. Verify dashboard probe recovers within 2 minutes
6. Verify no data loss during outage

### Test S2: Payment Service Outage
1. Mock Paddle API to return 503
2. Attempt bill finalization with card payment
3. Verify bill remains in "pending" state (not lost)
4. Restore Paddle API
5. Verify payment processing resumes
6. Verify no duplicate charges

### Test S3: Complete Backend Outage
1. Stop backend server
2. Verify frontend shows offline state
3. Verify unsaved drafts preserved in localStorage
4. Restart backend
5. Verify drafts sync automatically

## Uptime Metrics

| Metric | Target | Measurement Period |
|--------|--------|-------------------|
| Overall availability | ≥ 99.9% | Monthly |
| Maximum monthly downtime | ≤ 43 minutes 12 seconds | Monthly |
| Mean time to detect (MTTD) | ≤ 2 minutes | Per incident |
| Mean time to recover (MTTR) | ≤ 30 minutes | Per incident |

## Monitoring Stack

| Component | Tool | Purpose |
|-----------|------|---------|
| Uptime monitoring | Uptime Kuma / Prometheus blackbox | Endpoint probing |
| Metrics | Prometheus + Grafana | Performance dashboards |
| Alerting | Alertmanager + Slack/Email/SMS | Incident notification |
| Logs | Loki / ELK | Error log aggregation |
| Tracing | Jaeger | Distributed request tracing |

## T50 Checklist

- [ ] Monitoring probes configured for all 5 endpoints
- [ ] Dependency health checks configured
- [ ] Alert routing configured (SMS + Email)
- [ ] Simulated outage S1 executed (Database)
- [ ] Simulated outage S2 executed (Payment)
- [ ] Simulated outage S3 executed (Backend)
- [ ] Uptime target 99.9% documented
- < 2 minute MTTD verified
- < 30 minute MTTR verified
- T50 marked complete

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Release Owner | | | |
| QA Lead | | | |
| Operations | | | |
