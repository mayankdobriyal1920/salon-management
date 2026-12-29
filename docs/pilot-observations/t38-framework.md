# T38 — Decide Whether to Expand the First Pilot

## Objective
Review T01–T37 and T39–T54, prepare supported devices, training, rollback owner, help contact, one-page incident procedure. After approval, have salon owner pilot at one salon for 7 trading days with independent manual tally. Obtain owner review before expanding.

## Pre-Pilot Preparation

### 1. Review Completed Tasks
- [ ] T01–T37: All technical and operating checks verified
- [ ] T39–T54: All remaining checks verified
- [ ] 214/214 regression tests passing (28 unit + 186 integration)

### 2. Supported Devices
- Desktop browsers (Chrome, Firefox, Edge)
- Mobile browsers (iOS Safari, Android Chrome)
- Actual phone checks (if available)
- Thermal printer compatibility (58mm/80mm)

### 3. Training Materials
- Role-appropriate user guides
- Language-specific cards (Hindi, English, etc.)
- Quick reference cards for each workflow
- Safety/incident procedures

### 4. Rollback Plan
- Documented rollback procedure
- Rollback owner identified
- Tested rollback scenario
- Downtime estimates

### 5. Help Contact
- Primary contact person
- Secondary backup
- Communication channel (Slack, phone, email)
- Support hours

### 6. One-Page Incident Procedure
- Step 1: Identify the issue
- Step 2: Contact help contact
- Step 3: Document the incident
- Step 4: Apply rollback if needed
- Step 5: Retest after fix

## Pilot Execution

### 7. Salon Owner Pilot
- Location: One salon (T38 designated salon)
- Duration: 7 trading days
- Role-appropriate users for each workflow
- Independent manual tally for comparison
- Redacted daily totals recorded

### 8. Data Collection
- Daily totals (comparison with independent count)
- UPI confirmations
- Receipt records
- Stock movements
- Manual corrections noted
- Payment errors observed
- Privacy incidents noted

### 9. Owner Review
- Before expansion: owner reviews all data
- Reconcile seven closes
- Resolve all unexplained differences
- Blocking defects identified and fixed
- Owner records go/no-go decision

## Decision Criteria

### Before Expansion:
- [ ] Zero unresolved critical or high issues
- [ ] Zero financial mismatches
- [ ] Zero data loss
- [ ] Zero privacy failures
- [ ] Zero blocked core tasks
- [ ] Two clean regression runs (T36 suite)
- [ ] Every lesser issue has: workaround, owner, target date, written risk acceptance
- [ ] Evidence identifies candidate changes

### Owner's Go/No-Go Decision:
- **GO**: All criteria met, owner signs off, wider pilot (T56-T58) can begin
- **NO-GO**: Any critical issue unresolved, issues documented with remediation plan, pilot restarts after fixes

## Outputs

### 1. Pilot Report
- Pass counts by role and language
- Error frequencies and types
- Documented fixes and retests
- Owner's go/no-go decision
- Recommended next steps

### 2. Risk Acceptance
- All unresolved risks documented
- Written risk acceptance by owner
- Target dates for any remaining fixes
- Escalation path if issues persist

### 3. Build Documentation
- Build ID of pilot candidate
- Feature list activated
- Opening stock and cash templates
- Training card status
- Support roster confirmed
- Fallback process documented

## Check when all required pre-pilot tests pass:
- All required pre-pilot tests pass
- Owners approve the exact build, dates, data handling and stop conditions
- Opening balances are agreed
- No real rollout is triggered by checking this task

## Next After T38:
- T39: Audit the exact release candidate
- T55: Review the first seven closes
- T56-T58: Wider pilot validation (5-10 salons, 30 days)
- T59-T60: Commercial decision / GO/NO-GO
