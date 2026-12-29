# T39 — Audit the Exact Release Candidate

## Objective
Verify the reviewed source code and the build under test must match. Complete technical and operating checks. Obtain owner approval before live use.

## Pre-Audit Checklist

### 1. Build Identification
- [ ] Build ID documented and verified
- [ ] Git commit hash recorded for reviewed source
- [ ] Version numbers matched (frontend, backend, database schema)
- [ ] Build timestamp recorded

### 2. Feature List Verification
- [ ] All enabled features documented
- [ ] Optional modules status recorded (verified disabled or fully functional)
- [ ] Feature flags checked and validated
- [ ] Disabled features confirmed excluded from sales materials

### 3. Issue Status
- [ ] All open issues documented with severity
- [ ] Blocking issues resolved or have approved workarounds
- [ ] No unresolved critical or high-severity defects
- [ ] Defects traced to source, no placeholder fixes

### 4. Test Results Verification
- [ ] 28/28 unit tests passing (verified)
- [ ] 186/186 integration tests passing (verified)
- [ ] T31–T36 all complete and verified
- [ ] T37–T38 observation frameworks documented
- [ ] No new defects introduced in this build

### 5. Owner Approval
- [ ] Release owner has reviewed and approved build
- [ ] First salon owner has reviewed and approved
- [ ] Opening balances agreed (opening stock, cash templates)
- [ ] Data handling procedures agreed
- [ ] Stop conditions documented and understood
- [ ] No real rollout triggered by this audit task

### 7. Pre-Pilot Dependencies
- [ ] T38 pilot framework ready (or pilot deferred)
- [ ] T39–T53 all verified
- [ ] Training cards printed and distributed
- [ ] Support roster confirmed
- [ ] Fallback process documented and tested

## Audit Sign-Off

### Release Owner Approval
- [ ] Reviewed reviewed source and build under test
- [ ] Approves exact build, dates, data handling and stop conditions
- [ ] Opening balances agreed with first salon owner
- [ ] No real rollout triggered by this audit

### First Salon Owner Approval
- [ ] Reviewed and approved exact build
- [ ] Opening balances agreed
- [ ] Accepts data handling procedures
- [ ] Understands stop conditions

### Combined Sign-Off
- [ ] All required pre-pilot tests pass
- [ ] Owners approve the exact build, dates, data handling and stop conditions
- [ ] Opening balances are agreed
- [ ] No live system is overwritten by this check

## Outputs

### 1. Audit Report
- Build ID and commit hash
- Feature list (enabled + disabled)
- Issue status summary
- Test results verification
- Owner approval signatures

### 2. Release Candidate Documentation
- Verified source code match
- Build configuration
- Feature activation status
- Issue tracker summary
- Test suite results

### 3. Go/No-Go Decision Document
- Owner approvals (release + first salon)
- Opening balances confirmed
- Stop conditions documented
- Approved for next phase (T39 leads to T55 pilot review)

## Audit Execution Notes

### Verification Commands
```bash
# Verify unit tests
npm test  # should show 28/28 pass

# Verify integration tests  
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/salondesk_test" npm run test:db  # should show 186/186 pass

# Verify build
npm run build  # should exit 0

# Verify lint
npm run lint  # should be at baseline
```

### Matching Checks
- Source control: git log shows reviewed commit
- Database schema: migration history verified
- Frontend: build output matches source
- Backend: compiled artifacts match source
- Config: environment variables and flags verified

### Red Flags (stop audit if encountered)
- Unit/test failures
- Database schema drift
- Feature flags misconfigured
- Open critical/high defects
- Owner approvals not obtained
- Opening balances not agreed
