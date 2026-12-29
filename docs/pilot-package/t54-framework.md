# T54 · Prepare the Pilot Package and Approve Entry

## Objective
Bundle the build ID, open issues, feature list, price list check, opening stock and cash templates, training card, support roster, approved monitoring and fallback process. Verify T01–T37 and T39–T53. Ask the release owner and first salon owner to record their decision before live use.

## Pilot Package Contents

### 1. Build Identification
| Item | Value |
|------|-------|
| Build ID | |
| Git Commit Hash | |
| Version | |
| Build Date | |
| Database Schema Version | |
| Frontend Build | |
| Backend Build | |

### 2. Feature List (Enabled)
| Feature | Status | Tested |
|---------|--------|--------|
| Dashboard | ✅ | ✅ |
| Appointments | ✅ | ✅ |
| Customers | ✅ | ✅ |
| Services & Pricing | ✅ | ✅ |
| Staff & Attendance | ✅ | ✅ |
| Billing | ✅ | ✅ |
| Packages & Offers | ✅ | ✅ |
| Inventory | ✅ | ✅ |
| Expenses & Payments | ✅ | ✅ |
| Reports & Analytics | ✅ | ✅ |
| Settings | ✅ | ✅ |
| Data Import/Export | ✅ | ✅ |
| Day Close | ✅ | ✅ |
| Data Import/Export | ✅ | ✅ |

### 3. Open Issues
| ID | Severity | Description | Owner | Due Date | Workaround |
|----|----------|-------------|-------|----------|------------|
| | | | | | |
| | | | | | |

### 4. Price List
| Plan | Price | Features |
|------|-------|----------|
| Free | ₹0 | 1-month trial, all features |
| Monthly | ₹1,999 | Core features |
| Yearly | ₹2,999 | All features |

### 5. Opening Stock Template
| Product | SKU | Category | Unit | Unit Cost | Selling Price | Reorder Level |
|---------|-----|----------|------|-----------|---------------|---------------|
| | | | | | | |

### 6. Opening Cash Template
| Item | Amount |
|------|--------|
| Opening Cash | ₹0 |
| Expected Bills | ₹0 |
| Expected Expenses | ₹0 |

### 7. Training Card
| Topic | Duration | Owner | Status |
|-------|----------|-------|--------|
| Dashboard Overview | 15 min | | |
| Creating a Bill | 20 min | | |
| Customer Management | 15 min | | |
| Inventory Management | 20 min | | |
| Day Close | 15 min | | |
| Reports | 15 min | | |

### 8. Support Roster
| Role | Name | Phone | Email | Hours |
|------|------|-------|-------|-------|
| First-line Support | | | | 9 AM - 6 PM IST |
| Release Owner | | | | 24/7 |
| Operations Engineer | | | | 24/7 on-call |

### 9. Approved Monitoring
| Metric | Threshold | Alert |
|--------|-----------|-------|
| Uptime | ≥ 99.9% | Alert if < 99.9% |
| Response Time | p95 < 2s | Alert if > 2s |
| Error Rate | < 0.5% | Alert if > 0.5% |

### 10. Fallback Process
| Scenario | Fallback Action | Owner |
|----------|-----------------|-------|
| Backend down | Manual bills (paper) | Owner |
| Payment gateway down | Cash only | Owner |
| Printer down | SMS receipt | Staff |
| Internet down | Offline drafts | Staff |

## T54 Checklist

- [ ] Build ID documented
- [ ] Open issues listed with owners
- [ ] Feature list verified against T01–T37 and T39–T53
- [ ] Price list checked (Free ₹0, Monthly ₹1,999, Yearly ₹2,999)
- [ ] Opening stock template created
- [ ] Opening cash template created
- [ ] Training card created
- [ ] Support roster confirmed
- [ ] Approved monitoring configured
- [ ] Fallback process documented
- [ ] Release owner approval obtained
- [ ] First salon owner approval obtained
- [ ] Opening balances agreed
- [ ] Stop conditions documented
- [ ] No real rollout triggered by checking this task
- T54 marked complete

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Release Owner | | | |
| First Salon Owner | | | |
