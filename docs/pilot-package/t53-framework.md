# T53 · Test the Complete Paid Salon Lifecycle

## Objective
Test the complete paid salon lifecycle from trial to cancellation. A trial or plan issue must not strand an owner during a busy day.

## Test Scenarios

### L1: Trial to Paid Conversion

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Create new salon (free trial) | All features unlocked for 1 month |
| 2 | Use all features for 30 days | No feature restrictions |
| 3 | Day 30: Trial expires | Features downgraded to Free tier |
| 4 | Owner upgrades to Monthly (₹1,999) | All core features restored |
| 5 | Verify billing | ₹1,999 charged, invoice generated |
| 6 | Verify features | Core features available, Inventory/Reports/Marketing locked |

### L2: Monthly to Yearly Upgrade

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner on Monthly plan | ₹1,999/month |
| 2 | Owner upgrades to Yearly | ₹2,999/year charged |
| 3 | Verify features | All 9 modules unlocked |
| 4 | Verify billing cycle | Next charge in 12 months |
| 5 | Verify no double charge | Only ₹2,999 charged |

### L3: Failed Payment Retry

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner on Monthly plan | Active subscription |
| 2 | Payment fails (insufficient funds) | Grace period starts (7 days) |
| 3 | Day 3: Payment retry fails | Grace period continues |
| 4 | Day 7: Payment retry fails | Downgrade to Free tier |
| 5 | Owner updates payment method | Retry payment |
| 6 | Payment succeeds | Back to Monthly plan |
| 7 | Verify no double charge | Only ₹1,999 charged once |

### L4: Grace Period Access

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Subscription expired (grace period) | Core features still accessible |
| 2 | Grace period ends (7 days) | Downgrade to Free tier |
| 3 | Owner renews | Back to paid plan |
| 4 | Verify data integrity | No data lost during grace period |

### L5: Cancellation

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner on Yearly plan | Active until end of term |
| 2 | Owner cancels | Cancellation effective at term end |
| 3 | Owner continues using | Until term end date |
| 4 | Term ends | Downgrade to Free tier |
| 5 | Data export available | Owner can export all data |

### L6: Export on Cancellation

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner cancels subscription | Cancellation confirmed |
| 2 | Owner requests data export | Export available |
| 3 | Export includes: Bills, Customers, Inventory, Expenses, Staff | All data in CSV/Excel |
| 4 | Data matches salon records | 100% accuracy |

### L7: Outage During Active Subscription

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner on active subscription | Active |
| 2 | Platform outage (4 hours) | Service unavailable |
| 3 | Service restored | Normal operation |
| 4 | Verify no charge for downtime | No additional charge |
| 5 | Verify no data loss | All data intact |

### L8: Disabled Feature Not Advertised

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Owner on Free plan (trial ended) | Core features only |
| 2 | Owner navigates to Inventory | Access denied, upgrade prompt |
| 3 | Owner navigates to Reports | Access denied, upgrade prompt |
| 4 | Owner navigates to Marketing | Access denied, upgrade prompt |
| 5 | No disabled feature advertised as available | All UI consistent with plan |

## Test Data

### Test Account 1: Monthly Plan
- Salon: "Test Monthly Salon"
- Plan: Monthly (₹1,999)
- Start date: Day 1
- End date: Day 30
- Expected charge: ₹1,999

### Test Account 2: Yearly Plan
- Salon: "Test Yearly Salon"
- Plan: Yearly (₹2,999)
- Start date: Day 1
- End date: Day 365
- Expected charge: ₹2,999

### Test Account 3: Failed Payment
- Salon: "Test Failed Payment"
- Plan: Monthly
- Payment method: Expired card
- Expected: Grace period, then downgrade

### Test Account 4: Cancellation
- Salon: "Test Cancellation"
- Plan: Yearly
- Cancel after: Day 100
- Expected: Access until Day 365, then Free tier

## T53 Checklist

- [ ] Trial to paid conversion tested
- [ ] Monthly to yearly upgrade tested
- [ ] Failed payment retry tested (7-day grace period)
- [ ] Grace period access tested
- [ ] Cancellation tested (effective at term end)
- [ ] Data export on cancellation tested
- [ ] Outage during subscription tested
- [ ] Disabled feature not advertised verified
- [ ] Plan, price, dates, permissions agree
- [ ] Payment retry cannot renew twice verified
- [ ] Outages do not masquerade as expiry verified
- [ ] Owner can recover records under agreed policy verified
- [ ] No disabled feature advertised verified
- T53 marked complete

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Release Owner | | | |
| QA Lead | | | |
| Billing Owner | | | |
