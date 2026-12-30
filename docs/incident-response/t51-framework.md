# T51 · Incident Response and Support Rehearsal

## Objective
Prepare short Hindi and English instructions for pending payments, unavailable internet, printer failure, lost devices, wrong bills, and account lockout. Define who answers, how to escalate, and reconcile temporary manual records. Run a timed drill on synthetic data.

## Support Roles and Contacts

| Role | Name | Contact | Hours | Escalation To |
|------|------|---------|-------|---------------|
| First-line Support | | | 9 AM - 6 PM IST | Release Owner |
| Release Owner | | | 24/7 | CTO |
| Operations Engineer | | | 24/7 on-call | CTO |
| Account Manager | | | 9 AM - 6 PM IST | Release Owner |

## Incident Scenarios and Response Procedures

### S1: Pending Payment (Customer paid but app not updated)

**Customer-facing message (English):**
> "Your payment is being processed. Please wait up to 5 minutes. If the receipt doesn't appear, contact support at support@salondesk.in with your payment reference number."

**Customer-facing message (Hindi):**
> "आपका भुगतान प्रोसेस हो रहा है। कृपया 5 मिनट प्रतीक्षा करें। यदि रसीद नहीं दिखाई दे, तो अपने भुगतान संदर्भ संख्या के साथ support@salondesk.in पर संपर्क करें।"

**Staff procedure:**
1. Check `bills` table for `payment_status = 'pending'`
2. Check `bill_payments` table for `status = 'pending'` or `'confirmed'`
3. If payment confirmed in payment gateway but app shows pending:
   - Manually update `bills.payment_status = 'paid'`
   - Create receipt
   - Notify customer
4. If payment not confirmed in gateway:
   - Inform customer payment may not have gone through
   - Advise to retry payment or contact bank

### S2: Unavailable Internet (Offline Mode)

**Customer-facing message:**
> "Internet connection unavailable. Your draft bill is saved locally. Once connectivity returns, click 'Sync' to submit."

**Staff procedure:**
1. Check `navigator.onLine` - if false, show offline indicator
2. Draft bills saved to localStorage automatically
3. On reconnection:
   - Automatic sync of drafts to server
   - Check for conflicts (same bill edited on multiple devices)
   - Resolve conflicts: latest timestamp wins
4. Log all offline transactions for audit

### S3: Printer Failure

**Customer-facing message:**
> "Printer unavailable. Receipt will be sent via SMS/WhatsApp. Your payment is complete."

**Staff procedure:**
1. Check printer status via API
2. If printer unavailable:
   - Mark bill as "printed_manually = false"
   - Trigger SMS/WhatsApp receipt to customer
   - Log printer error for maintenance
3. On printer repair:
   - Reprint receipt with same receipt number (immutable)

### S4: Lost Device

**Customer-facing message:**
> "If your device is lost, contact support immediately to revoke all active sessions."

**Staff procedure:**
1. Owner reports device lost
2. Revoke all active JWT tokens for that user:
   - `INSERT INTO auth_token_denylist (token_hash, user_id, expires_at)`
3. Force logout all sessions for that user
4. Change user password
5. Verify no data was accessible (tenant-scoped queries prevent cross-salon access)
6. Issue new device credentials

### S5: Wrong Bill (Incorrect items/amount)

**Staff procedure:**
1. Do NOT delete the bill (audit trail requirement)
2. Create a refund for the incorrect amount:
   - `POST /api/v1/bills/:id/refunds`
   - Specify reason and amount
3. Create a new correct bill
4. Link refund to original bill via `bill_refunds` table
5. Notify customer of corrected bill number

### S6: Account Lockout

**Customer-facing message:**
> "Your account is temporarily locked for security. Please contact support to unlock."

**Staff procedure:**
1. Verify user identity (email verification)
2. Unlock user:
   - `UPDATE users SET is_locked = false WHERE id = $1`
3. Reset password if requested
4. Notify user via email
5. Log unlock event for audit

## Timed Drill Procedure

### Drill Scenario: "Lost Connection During Peak Hour"

**Setup:**
- Simulate network outage during a bill creation
- Staff member attempts to create a bill
- Network is restored after 3 minutes

**Steps:**
1. Staff begins bill creation (Step 1: Add customer)
2. Simulate network outage (Block API access)
3. Staff attempts to save bill (Step 2: Save draft)
4. Verify draft saved locally
5. Restore network connection
6. Staff clicks "Sync" button
7. Verify draft synced to server
8. Verify no data loss

**Timing Targets:**
- Draft save during outage: < 2 seconds
- Sync after reconnection: < 10 seconds
- Total drill completion: < 5 minutes

**Drill Evaluation:**
| Check | Pass/Fail | Notes |
|-------|-----------|-------|
| Draft saved offline | | |
| Sync on reconnect | | |
| No duplicate bills | | |
| No data loss | | |
| Staff completed without help | | |

## Communication Templates

### Customer Notification (Service Degradation)
> Subject: SalonStudio Service Update - [Date]
>
> Dear Customer,
>
> We are currently experiencing [issue description]. Our team is working to resolve this.
>
> Your appointment/bill status: [status]
>
> We will update you as soon as the issue is resolved.
>
> Regards,
> SalonStudio Support

### Internal Alert (Service Degradation)
> Subject: [CRITICAL] SalonStudio Incident - [Issue]
>
> Issue: [Description]
> Start time: [Time]
> Affected services: [List]
> Affected salons: [Count]
> Responder: [Name]
> Status: [Investigating/Resolved]
>
> Action required: [Description]

## T51 Checklist

- [ ] Pending payment procedure documented (EN + HI)
- [ ] Unavailable internet procedure documented (EN + HI)
- [ ] Printer failure procedure documented (EN + HI)
- [ ] Lost device procedure documented (EN + HI)
- [ ] Wrong bill procedure documented (EN + HI)
- [ ] Account lockout procedure documented (EN + HI)
- [ ] Support contacts and escalation matrix defined
- [ ] Timed drill executed (offline → sync)
- [ ] Second operator completed drill without developer help
- [ ] No uncertain payment charged twice
- [ ] All temporary records reconciled
- Support contacts confirmed
- Coverage hours confirmed
- Escalation targets confirmed
- T51 marked complete

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Release Owner | | | |
| Support Lead | | | |
| Operations | | | |
