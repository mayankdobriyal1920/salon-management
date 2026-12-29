# T52 · Confirm India Launch Requirements

## Objective
Prepare a review packet covering each supported tax mode, example invoices and corrections, data collection, notices, retention, deletion, messaging preferences, vendor access, pricing, cancellation and support terms. Map each item to an actual screen and test. Obtain dated decisions from qualified Indian tax and privacy reviewers through the release owner.

## Tax Mode Review

| Tax Mode | Description | Status | Test Screen | Reviewer | Approval Date |
|----------|-------------|--------|-------------|----------|---------------|
| Inclusive Tax | Tax included in price (₹500 = ₹500 total) | Draft | /billing/new | | |
| Exclusive Tax | Tax added on top (₹500 + 18% = ₹590) | Draft | /billing/new | | |
| Tax Disabled | No tax charged | Draft | /billing/new | | |

**Tax Display Requirements:**
- [ ] GST rate shown on bill (e.g., "18% GST")
- [ ] Tax amount shown separately
- [ ] Total = Subtotal + Tax
- [ ] GSTIN field for business customers
- [ ] HSN code for products/services
- [ ] SAC code for services

## Example Invoices

### Invoice 1: Service Only (Inclusive Tax)
| Item | Qty | Price | Tax | Total |
|------|-----|-------|-----|-------|
| Hair Cut | 1 | ₹500 | Included | ₹500 |
| **Total** | | **₹500** | | **₹500** |

### Invoice 2: Service + Product (Exclusive Tax)
| Item | Qty | Price | Tax | Total |
|------|-----|-------|-----|-------|
| Hair Cut | 1 | ₹500 | ₹90 | ₹590 |
| Shampoo | 1 | ₹250 | ₹45 | ₹295 |
| **Total** | | **₹750** | **₹135** | **₹885** |

## Data Collection Review

| Data Field | Collected? | Purpose | Retention | Delete On Request? | Screen |
|------------|------------|---------|-----------|-------------------|--------|
| Customer Name | Yes | Billing | 7 years | Yes | /customers |
| Customer Phone | Yes | Contact | 7 years | Yes | /customers |
| Customer Email | Yes | Receipts | 7 years | Yes | /customers |
| Customer DOB | Optional | Age verification | 7 years | Yes | /customers |
| Customer Gender | Optional | Demographics | 7 years | Yes | /customers |
| Customer Address | Optional | GST invoice | 7 years | Yes | /customers |
| GSTIN | Optional | Tax invoice | 7 years | Yes | /customers |
| Salon Name | Yes | Account | Active | Yes | /settings |
| Salon Address | Yes | GST invoice | Active | Yes | /settings |
| Salon Phone | Yes | Contact | Active | Yes | /settings |
| Salon Email | Yes | Notifications | Active | Yes | /settings |
| Bills | Yes | Accounting | 7 years | Yes | /billing |
| Expenses | Yes | Accounting | 7 years | Yes | /expenses |
| Appointments | Yes | Scheduling | 7 years | Yes | /appointments |
| Staff Data | Yes | Employment | Active | Yes | /staff |

## Data Retention Policy

| Data Type | Retention Period | Delete On Request | Auto-delete |
|-----------|-----------------|-------------------|-------------|
| Bills & Invoices | 7 years (GST law) | Yes | No (legal requirement) |
| Expenses | 7 years (GST law) | Yes | No |
| Appointments | 7 years | Yes | No |
| Customers | Active account | Yes | After 2 years inactive |
| Staff | Active employment | Yes | After 1 year inactive |
| Salons | Active account | Yes | After 2 years inactive |
| Message Reminders | 90 days | Yes | After 90 days |
| Audit Logs | 2 years | No (security) | After 2 years |

## Messaging Preferences

| Preference | Default | Screen | Stored Where |
|------------|---------|--------|--------------|
| SMS Enabled | true | /settings | app_users.sms_enabled |
| Email Enabled | true | /settings | app_users.email_enabled |
| WhatsApp Enabled | false | /settings | app_users.whatsapp_enabled |
| Promotional Opt-in | false | /settings | app_users.promotional_opt_in |
| Promotional Opt-out | false | /settings | app_users.promotional_opted_out |

## Vendor Access

| Vendor | Purpose | Data Shared | Contract | Review Date |
|--------|---------|-------------|----------|-------------|
| Neon (PostgreSQL) | Database | All salon data | Yes | |
| Neon (Object Storage) | File uploads | Images, documents | Yes | |
| AWS S3 | Backup | Encrypted backups | Yes | |
| Paddle | Payments | Transaction data | Yes | |
| SMTP Provider | Email | Email content | Yes | |
| Twilio/MSG91 | SMS | Phone, message | Yes | |

## Pricing

| Plan | Price | Features | GST Included |
|------|-------|----------|--------------|
| Free | ₹0 | 1-month trial, all features | Yes |
| Monthly | ₹1,999 | Core features (no inventory, reports, marketing) | Yes |
| Yearly | ₹2,999 | All features | Yes |

## Cancellation Policy

| Aspect | Policy |
|--------|--------|
| Cancellation | Anytime, effective immediately |
| Refund | Pro-rated for unused months |
| Data Export | Available upon request |
| Data Deletion | 30 days after cancellation |
| Reactivation | Within 30 days, full data restored |

## T52 Checklist

- [ ] Tax mode review completed (Inclusive, Exclusive, Disabled)
- [ ] Example invoices created for each tax mode
- [ ] Data collection inventory completed
- [ ] Data retention policy defined (7 years for financial data)
- [ ] Delete-on-request process documented
- [ ] Messaging preferences mapped to UI
- [ ] Vendor access documented
- [ ] Pricing documented (Free, Monthly ₹1,999, Yearly ₹2,999)
- [ ] Cancellation policy defined
- [ ] Tax reviewer approval obtained
- [ ] Privacy reviewer approval obtained
- [ ] Release owner sign-off obtained
- T52 marked complete

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Tax Reviewer | | | |
| Privacy Reviewer | | | |
| Release Owner | | | |
