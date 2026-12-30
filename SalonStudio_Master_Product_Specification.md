# SalonStudio — Master Product Specification

**Version:** 2.0 | **Status:** Proposed baseline for approval | **Market:** India | **Product:** Multi-tenant salon management SaaS

> Run your salon. Grow your business.

## 1. Introduction and vision
SalonStudio is a desktop-first, mobile-friendly business operating system for independent salons, barber shops, unisex salons and beauty parlours. It replaces fragmented registers, spreadsheets and manual billing with connected operational workflows. The initial target is independent men's and unisex salons with 2–15 staff. Expansion to chains and other beauty businesses follows validation.

### Objectives
- Make routine checkout achievable in approximately 15 seconds for a configured walk-in, measured in usability tests.
- Enter customer and service information once and reuse it throughout the visit.
- Give owners reliable visibility into sales, collections, expenses, dues and staff earnings.
- Continue essential counter operations during internet outages.
- Protect each salon's data and preserve financial history.
- Enable onboarding without specialist accounting or IT knowledge.

### Success measures
Pilot 2–3 salons; measure daily active counter usage, percentage of visits billed, median checkout time, appointment conflicts, reconciliation discrepancies, sync failures, support requests and willingness to pay. Interview 10–15 owners before scaling. Target zero cross-tenant disclosure, duplicate posted transactions or unexplained financial discrepancies in acceptance testing. Commercial conversion and retention targets must be established from pilot evidence.

### Scope boundaries
Not a bank, payment processor, full statutory accounting suite, medical records system or marketplace in R1. Payment recording is distinct from payment processing. No AI dependency in R1. This specification defines intended behavior, not a claim that software has been built or validated.

## 2. Brand and design system
Working name: SalonStudio; domain and trademark clearance pending. Logo direction: simple scissors/desk-inspired symbol with readable wordmark; no finalized logo asset. Voice: clear, friendly, professional, action-oriented. Avoid jargon and decorative complexity.

| Token | Value |
|---|---|
| Primary | #7652BE |
| Primary hover | #6242A5 |
| Primary soft | #EEE8FC |
| Background | #F8F9FC |
| Surface | #FFFFFF |
| Text | #182033 |
| Secondary text | #596579 |
| Border | #E2E6EF |
| Success | #16A34A |
| Warning | #F59E0B |
| Error | #DC2626 |
| Info | #2563EB |
| Typography | Inter; Noto Sans Devanagari for Hindi |
| Icons | Lucide, 20–24 px |
| Spacing | 4, 8, 12, 16, 24, 32 px |
| Radius | 8 px controls, 12 px cards |
| Shadows | Subtle, primarily overlays |

Use 14–16 px body text, 12–13 px secondary text, 24–32 px page titles, tabular numerals for money. Verify WCAG 2.2 AA contrast, including semantic colors; use darker text variants when needed. Never communicate status through color alone. Visible focus, keyboard navigation, accessible labels, reduced motion, screen-reader announcements and touch targets around 44 px. Light theme R1; dark theme later. English and Hindi with translation keys, Indian currency formatting, configurable timezone default Asia/Kolkata, configurable business-day cutoff. Store timestamps in UTC. Avoid truncating translated labels.

### Layout
Desktop: 240 px collapsible sidebar (64 px collapsed), 64 px top bar, responsive content grid, sticky primary actions for checkout. Tablet: collapsible navigation, adaptive two-column panels. Mobile: bottom navigation for frequent role-specific actions, full-screen checkout sheets, no horizontal page overflow. Test 360, 768, 1024, 1440 and 1920 px. Tables may scroll inside their own containers. Desktop shortcuts: search, new bill, new appointment; configurable and discoverable.

### Navigation
Owner: Dashboard, Live Salon, Calendar, Billing, Customers, Services, Staff, Expenses, Cash Register, Reports, Inventory (R2), Memberships (R2), Marketing (R2), Settings, Subscription. Receptionist: Live Salon, Calendar, Billing, Customers, authorized cash register. Staff: My Day, Attendance, Earnings, Profile. Customer: Book, My Bookings, Packages, Profile. Super Admin: Overview, Salons, Plans, Subscriptions, Support, Audit, System Health, Feature Flags. Hide unavailable features or show a clearly labeled upgrade action; enforce access server-side.

### Common interaction patterns
Search, filters, pagination, saved date ranges, sorting, column visibility, contextual actions, breadcrumbs, loading skeletons, useful empty states, inline validation, retryable errors, confirmation for destructive operations, unsaved-change warnings, accessible dialogs and success notifications. Financial actions show totals and consequences before confirmation. Display online/offline state, last sync, queued count and actionable errors. Never show success before persistence is confirmed or explicitly label local-only success.

## 3. Interfaces and access
Six role templates: platform super admin, salon owner, branch manager, receptionist, staff and customer. Branch manager is a future-facing template; branch-scoped access exists from R1. A person may hold multiple memberships with explicit active salon/branch selection. Staff can use the same identity as a receptionist if granted permissions. Customer identity must not expose internal CRM data.

| Capability | Owner | Manager | Receptionist | Staff | Customer |
|---|---|---|---|---|---|
| Salon settings/subscription | Yes | No | No | No | No |
| Branch operations | All authorized | Assigned | Assigned | Own work | No |
| Create bills/bookings | Yes | Yes | Yes | Optional | Own booking only |
| Discount | Yes | Policy | Threshold | No | No |
| Refund/void approval | Yes | Policy | Request only | No | Request only |
| Financial reports/export | Yes | Scoped | Own shift if allowed | Own earnings | Own receipts |
| Staff management | Yes | Scoped | No | Own profile | No |
| Customer data | Yes | Scoped | Operational | Assigned minimum | Own data |
| Audit access | Yes | Scoped | No | No | No |

Super admin is separate from tenant roles; no default unrestricted access to customer or financial content. Support access requires documented purpose, time-limited authorization, audit and revocation. Enforce action-level permission, branch scope and plan entitlement on every server operation. Deny by default.

## 4. Releases and functional requirements
R1 = commercial foundation; R2 = retention and stock; R3 = scaling and intelligence. Pilot is a narrower subset of R1. Each module below includes expected functions and acceptance checks. All writes require validation, authorization, tenant scope, error handling and audit where material.

### 4.1 Authentication and onboarding — R1
**Functions:** Registration, verified email/phone, login, password reset, session/device management, invitations, owner MFA, salon name/address/timezone, tax settings, first branch, business hours, service/staff import, onboarding checklist.

**Acceptance:** Expired invitations fail; duplicate submissions do not create duplicate salons; users cannot access another tenant.

### 4.2 Owner dashboard — R1
**Functions:** Today/week/month filters; sales, collections, refunds, outstanding dues, expenses, estimated operating surplus, appointments, walk-ins, new/repeat customers, staff utilization, revenue trend, payment breakdown and alerts; drill-down to source records.

**Acceptance:** Totals reconcile to posted records; filters honor branch and business date; offline data is marked stale.

### 4.3 Quick POS billing — R1
**Functions:** Guest or CRM customer, service search, favorites, quantity, variants, multiple staff, product lines when enabled, price snapshot, authorized overrides, line/bill discounts, tax preview, split tender, partial payment, dues, draft, finalize, receipt and reprint.

**Acceptance:** Atomic posting; repeated clicks create one invoice; invalid discounts rejected; totals and tender balance reconcile.

### 4.4 Appointment calendar — R1
**Functions:** Day/week views, staff columns, booking source, service durations, buffers, shifts, breaks, holidays, leave, availability, reschedule, cancel, no-show, waitlist, notes, reminders when enabled.

**Acceptance:** Concurrent bookings for the same exclusive staff interval cannot both succeed; cancellation releases capacity.

### 4.5 Live Salon and walk-in queue — R1
**Functions:** Check-in, guest token, waiting time, estimated wait, priority with reason, staff assignment, start/pause/complete service, additional services, ready-to-bill, checkout, abandoned visit, chair/staff status.

**Acceptance:** One visit links to booking and invoice; staff occupancy updates; repeated checkout cannot duplicate billing.

### 4.6 Customer CRM — R1
**Functions:** Search normalized mobile/name, optional email, birthday/anniversary, preferences, notes, visit and purchase history, lifetime spending, dues, consent records, duplicate suggestions and controlled merge; consent-based before/after photos R2.

**Acceptance:** Guest billing works without phone; merge preserves history and audit; restricted notes/photos never leak to unauthorized users.

### 4.7 Services and pricing — R1
**Functions:** Categories, variants, duration, buffer, price, tax category, active status, eligible staff, branch overrides, effective dates, commission defaults and optional consumption recipe R2.

**Acceptance:** Price edits do not alter historical invoices; inactive services cannot be newly booked.

### 4.8 Staff management — R1
**Functions:** Profiles, skills, employment status, branch assignment, shifts, breaks, leave, compensation type, invitations, permissions, deactivation and performance.

**Acceptance:** Deactivation revokes access without deleting historical visits or earnings.

### 4.9 Attendance and commission — R1
**Functions:** Clock-in/out, manual correction approval, shift exceptions, leave, fixed/percentage service commission, product commission when enabled, multi-staff allocation, earned/approved/paid ledger, refund adjustments.

**Acceptance:** Commission uses saved rule and eligible base; reversal is traceable; no duplicate attendance or commission events.

### 4.10 Expenses — R1
**Functions:** Categories, amount, date, branch, vendor, tender, receipt attachment, recurring templates, approval, edit/reversal history.

**Acceptance:** Cash expenses link to register movements once; expense edits are audited; invalid amounts rejected.

### 4.11 Cash register and reconciliation — R1
**Functions:** Open shift with float, cash sales, cash refunds, pay-in/out, expenses, counted cash, expected cash, discrepancy reason, close shift, owner approval, reopen only through controlled adjustment.

**Acceptance:** Expected cash equals opening plus inflows minus outflows; closed shifts cannot be silently rewritten.

### 4.12 Invoices, payments and refunds — R1
**Functions:** Invoice sequence, tax breakdown, receipt templates, payment history, split/partial tender, external UPI reference, outstanding collections, void, refund, credit note where applicable, original invoice linkage and printing.

**Acceptance:** Posted invoices immutable; cumulative refunds cannot exceed refundable amount; payment verification status explicit.

### 4.13 Reports and analytics — R1
**Functions:** Daily closing, sales by service/staff/branch, payment mode, discounts, refunds, expenses, dues aging, repeat customers, utilization, commission, CSV export; advanced cohorts R2.

**Acceptance:** Report totals reconcile to ledger; exports respect filters and permissions; sales and cash collections shown separately.

### 4.14 Roles and permissions — R1
**Functions:** Role templates, custom permissions, branch scope, invitation, revocation, discount limits, approval thresholds and permission change history.

**Acceptance:** Direct API requests cannot bypass role, branch or entitlement restrictions.

### 4.15 Offline billing and synchronization — R1
**Functions:** PWA shell, registered devices, cached service/customer subset, local drafts and queue, cash and unverified external UPI recording, provisional receipts, sync status, retries, conflict resolution.

**Acceptance:** Replay creates one transaction; crash/restart retains queued data where browser storage permits; conflicts are surfaced without silent overwrite.

### 4.16 Subscription management — R1
**Functions:** Trial, monthly/annual plans, checkout, renewal, cancellation, upgrades, scheduled downgrade, grace, read-only access, invoices, payment webhook and feature entitlements.

**Acceptance:** Duplicate or out-of-order webhooks do not grant incorrect access; expired accounts retain defined export access.

### 4.17 Super Admin portal — R1
**Functions:** Salon directory, onboarding, plan versions, subscription state, revenue metrics, support tickets, feature flags, announcements, system health, maintenance, restricted support access.

**Acceptance:** All privileged actions audited; support access expires; tenant data not exposed by default.

### 4.18 Audit and export — R1
**Functions:** Append-only audit events, actor/action/time/entity, redacted before/after changes, search, authorized CSV export, tenant export requests, retention and deletion workflow.

**Acceptance:** Ordinary users cannot modify audit records; export links expire and access is checked.

### 4.19 Inventory — R2
**Functions:** SKU/barcode, units, retail and consumable stock, batches, expiry, transfers, counts, adjustments, low stock, service consumption, returns and weighted-average valuation proposal.

**Acceptance:** Every quantity change has a stock movement; negative stock policy enforced; refund/restock handled separately.

### 4.20 Suppliers and purchases — R2
**Functions:** Supplier records, purchase order, goods receipt, purchase invoice reference, cost, tax, partial receipt, supplier return and payable tracking.

**Acceptance:** Partial receipts update only received stock; duplicate receipt prevented.

### 4.21 Memberships and packages — R2
**Functions:** Plan catalog, validity, prepaid service credits, redemption, remaining balance, freeze, renewal, transfer policy, refund policy and liability reporting.

**Acceptance:** Concurrent redemptions cannot overspend credits; expiry and refund rules applied consistently.

### 4.22 Loyalty and referrals — R2
**Functions:** Earn/redeem rules, points ledger, expiry, tiers, referral code, reward eligibility, reversal and fraud controls.

**Acceptance:** Points cannot be double redeemed; refunds reverse eligible points; self-referral policy enforced.

### 4.23 Public booking website — R2
**Functions:** Salon-branded URL, services, staff preference, availability, customer verification, booking confirmation, reschedule/cancel policy, optional deposit, spam protection.

**Acceptance:** Server rechecks availability on confirmation; public endpoint exposes no private CRM records.

### 4.24 QR check-in — R2
**Functions:** Branch QR, mobile check-in, booking lookup, guest token, consent, queue confirmation and rate limiting.

**Acceptance:** QR does not contain personal data; repeated check-in does not create duplicate visits.

### 4.25 WhatsApp communication — R2
**Functions:** Opt-in records, manual prefilled links in pilot, approved templates, appointment reminders, rebooking, delivery status, opt-out and message cost limits.

**Acceptance:** No automated marketing without valid consent; opt-out suppresses future marketing; failures visible.

### 4.26 Advanced payroll — R3
**Functions:** Salary periods, fixed salary/daily wage, attendance adjustments, advances, deductions, commission, approvals, payslips and payout records; statutory rules separately validated.

**Acceptance:** Locked payroll periods require adjustment entries; totals reconcile to earnings and deductions.

### 4.27 Multi-branch operations — R3
**Functions:** Branch switching, consolidated reports, shared or branch-specific catalog, staff transfers, stock transfers, branch targets and access controls.

**Acceptance:** Branch-scoped users cannot see other branches; consolidated reports avoid double counting transfers.

### 4.28 Marketing automation — R3
**Functions:** Consent-based segmentation, campaigns, scheduling, templates, frequency caps, suppression lists, coupons, attribution and campaign analytics.

**Acceptance:** Opt-outs honored at send time; campaign retries do not duplicate sends.

### 4.29 Customer mobile experience — R3
**Functions:** Responsive account/PWA, bookings, receipts, packages, loyalty, preferences, feedback, privacy requests and notification settings.

**Acceptance:** Customer can access only their own verified account data; cancellation follows policy.

### 4.30 AI business assistant — R3
**Functions:** Read-only business summaries, demand trends, suggested rebooking segments and inventory forecasts; human approval for actions; opt-in and data minimization.

**Acceptance:** Outputs identify source period and uncertainty; no autonomous financial changes or cross-tenant access.

## 5. Screen inventory and UX requirements

| Screen | Main content and actions |
|---|---|
| Landing/pricing | Product benefits, demo, plans, FAQs, trial CTA, privacy/terms |
| Login/register/reset | Accessible form, verification, errors, recovery |
| Setup wizard | Salon → branch → hours/tax → services → staff → first bill |
| Dashboard | Date/branch filter, KPI cards, charts, alerts, drill-down |
| Live Salon | Waiting / in service / ready to bill / completed; staff availability; check-in and assign |
| Calendar | Staff columns, time grid, date navigation, appointment drawer |
| Appointment detail | Customer, services, staff, status timeline, reschedule/cancel |
| POS | Searchable service grid left, customer and cart right, discount/tax, sticky checkout |
| Payment dialog | Tender rows, remaining due, reference, verification, confirm |
| Invoice detail | Immutable line items, payment timeline, print, authorized refund/void |
| Customers | Search/filter, add, import, duplicate review |
| Customer profile | Summary, visits, receipts, dues, notes, consent, packages when enabled |
| Services | Categories, price/duration, variants, staff eligibility |
| Staff | Directory, profile, shifts, attendance, commission, permissions |
| Expenses | List, add, receipt upload, approval/reversal |
| Cash register | Opening float, movements, count, discrepancy and closing |
| Reports | Filters, summary, charts, drill-down and export |
| Inventory/purchases | Stock table, movements, batch/expiry, supplier, receiving |
| Membership/loyalty | Catalog, issue, redemption, ledgers |
| Marketing | Segments, consent, templates, send history |
| Settings | Salon/branch, hours, tax, receipts, users, roles, devices, language |
| Subscription | Current plan, usage, renewal, invoices, upgrade/cancel |
| Offline sync center | Device status, queued items, conflict details, retry/support |
| Staff mobile | My day, clock in/out, assigned visit, own earnings |
| Public booking | Service → staff/time → contact verification → confirmation |
| Customer account | Bookings, receipts, packages, preferences |
| Admin overview | Active salons, trials, MRR, churn, health, support |
| Admin detail | Salon metadata, plan, flags, audited support access |
| Admin plans/support/audit | Versioned plan editor, tickets, logs, maintenance |

All screens require loading, empty, error, unauthorized and applicable offline states. Design sample data must be fictional. No hardcoded demo data in production. The POS should support keyboard and touch use; avoid mandatory CRM registration for walk-ins.

## 6. Business workflows and state machines

### Customer visit
Arrival → identify or guest → select services → assign staff → waiting → in service → completed → ready to bill → checkout → closed. Cancelled/abandoned visits retain reason. Appointment and visit are distinct records. One visit may have multiple service assignments and invoices only under explicit split-billing policy. Direct quick billing may create a completed visit atomically.

### Appointment
Requested (public if approval required) → confirmed → checked in → in service → completed. Confirmed may become cancelled or no-show; rescheduling records previous slot and releases it atomically. Use half-open time intervals [start,end), staff working hours, breaks, leave and service buffers. Concurrent allocation must be guarded by database constraints/transaction locks, not UI alone. Multi-service bookings reserve each staff interval.

### Billing
Draft → posted → partially paid / paid (derived from payment ledger). Void and refund are separate authorized events, not deletion. Drafts may be discarded. Posted line descriptions, prices, tax and commission rules are immutable snapshots. Payment states: pending, externally recorded/unverified, verified, failed, reversed. Never infer successful UPI payment from a screenshot or client callback. Cash is recorded by authorized operator; gateway payments verified server-side. Outstanding dues are tracked per invoice; collection creates a new payment, not new sales.

### Daily close
Open register with float → record cash movements → count cash → compare expected → explain discrepancy → approve/close. Unsynced local transactions must be resolved or explicitly flagged as provisional before final close. A closed period is corrected through dated adjustment entries. Separate sales, collections, refunds, tax and expenses. Estimated operating surplus is not statutory profit.

### Staff earnings
Service completion/posted invoice triggers commission according to configured recognition policy (default posted and paid proportionally). Save commission rule and allocation. Approve earnings → payout → adjustment on refund. Fixed salary/daily wage configuration in R1; full payroll R3. Never recalculate historical earnings using new rates.

### Customer privacy
Capture purpose-specific consent; allow withdrawal; restrict photo access; handle access/export/correction/deletion requests. Retain legally required financial records while minimizing or pseudonymizing other data where lawful. No marketing consent bundled into mandatory billing.

### Subscription lifecycle
Trial → active → past due → grace → restricted/read-only → cancelled/archived. Upgrade after verified payment; downgrade at next cycle by default. Existing data is not deleted when limits decrease; block new over-limit creation and permit export. Cancellation stops renewal, not immediate access unless requested and permitted. Owner and platform admin can see status and dates. Webhook events are authenticated and deduplicated.

## 7. Financial rules
Use integer paise or fixed-precision decimal; never binary floating point for authoritative calculations. INR default. Store currency on financial records. Quantity × unit price → eligible line discount → allocated bill discount → taxable base → applicable tax → rounding → total. Define inclusive/exclusive pricing and deterministic allocation of rounding residuals. Example (illustrative, not a tax determination): ₹500 service, 10% discount, assumed 18% exclusive tax = ₹450 base + ₹81 tax = ₹531 total. ₹300 cash + ₹231 UPI settles ₹531. Tax applicability, rates, invoice fields, numbering, credit notes and retention require Indian tax professional validation before commercial use.

Invoice sequence scoped by legal entity/financial year and approved series; allocate atomically. Offline provisional receipts use distinct IDs and are not represented as statutory invoices unless a compliant preallocated numbering scheme is approved. Refunds link original invoice/payment, enforce cumulative cap and adjust tax/commission/loyalty as applicable. Refund tender and provider settlement tracked independently. No hard deletion of posted financial records. Record all discount overrides and approvals. Support thermal 58/80 mm and A4 print layouts, browser print and reprint marking. No raw card details or UPI PIN storage.

## 8. Technical architecture
Next.js + TypeScript, Tailwind CSS + shadcn/ui, PostgreSQL/Supabase Auth and Storage, Vercel hosting, Razorpay proposed for subscriptions, PWA service worker and IndexedDB. Use supported pinned versions, lockfile and documented migrations. Provider choice, cost and regional hosting must be verified. Modular monolith initially; separate domain services for billing, appointments, identity, inventory and subscriptions. Server-side transactions for critical operations. Background jobs for reminders, exports, webhook processing and retries; transactional outbox for reliable side effects. No privileged service key in client bundle. Separate dev/staging/production projects and secrets.

Suggested repository: `app/`, `components/`, `features/`, `lib/`, `server/`, `supabase/migrations/`, `tests/`, `public/`, `docs/`. Use shared typed validation schemas; generated database types; lint, typecheck and tests in CI. Feature flags default off for unfinished modules.

## 9. Database design
UUID primary keys unless a documented alternative is required. Tenant-owned rows have salon_id; branch-scoped rows also branch_id. Composite foreign keys enforce same-tenant relationships. Global identity and platform catalog tables are exceptions. Common fields: created_at, updated_at, created_by, version where mutable. Financial records use append-only events or controlled state transitions. Soft deactivate master data; no cascading deletion of posted records.

| Domain | Tables and key fields/relationships |
|---|---|
| Tenancy | salons(name,timezone,status), branches(salon_id,address,hours), salon_settings, branch_settings |
| Identity | profiles(auth_user_id), salon_users(user_id,salon_id), roles, permissions, role_permissions, user_roles, user_branch_access, invitations, devices |
| Customers | customers(normalized_phone,name), customer_notes, customer_consents, customer_merge_events, customer_media, customer_accounts |
| Catalog | service_categories, services(category_id,duration,price,tax_code), service_variants, branch_service_prices, staff_services |
| Staff | staff(user_id optional,employment_status), staff_shifts, staff_breaks, staff_leave, attendance, compensation_rules |
| Booking | appointments(customer_id,status,start,end), appointment_services, staff_reservations, waitlist_entries |
| Visits | visits(appointment_id optional,customer_id optional,status), visit_services(service_id,staff_id,start,end), queue_events |
| Billing | invoices(visit_id,number,currency,total,status), invoice_items(snapshot,qty,price,discount,tax), invoice_sequences, payments(invoice_id,method,amount,status,reference), refunds, refund_items, credit_notes, payment_allocations |
| Finance | expense_categories, expenses, cash_registers, cash_register_sessions, cash_movements, reconciliation_adjustments |
| Earnings | commission_rules, commission_entries(invoice_item_id,staff_id,amount), commission_payouts, payroll_periods, payroll_items, salary_advances |
| Stock | products, product_batches, suppliers, purchases, purchase_items, goods_receipts, stock_movements, service_consumption_recipes, stock_transfers |
| Retention | package_definitions, customer_packages, package_redemptions, loyalty_accounts, loyalty_transactions, referrals |
| SaaS | plans, plan_versions, plan_entitlements, subscriptions, subscription_events, platform_invoices, feature_flags |
| Communication | message_templates, campaigns, message_jobs, delivery_events, notification_preferences |
| Platform | support_tickets, support_access_grants, audit_logs, activity_logs, export_jobs, privacy_requests |
| Reliability | idempotency_keys, sync_operations, sync_conflicts, webhook_events, outbox_events |

Relationships: salon 1:N branches/users/customers; customer 1:N appointments/visits/invoices; appointment 1:N services/reservations; visit 1:N visit services; invoice 1:N items/payments/refunds; invoice item 1:N commission entries; register 1:N sessions 1:N movements; product 1:N batches/movements. Package and loyalty balances derive from ledgers. Distinguish salon user membership from customer package membership.

Constraints: unique invoice series/number per legal entity/year; unique tenant operation ID; unique provider event ID; positive quantities; nonnegative monetary amounts where appropriate; valid time intervals; no overlapping exclusive staff reservations (PostgreSQL exclusion constraint or equivalent transactional guard); no cross-tenant foreign keys. Index salon_id plus branch/date/status, normalized phone, invoice number, appointment staff/time and pending jobs. Use transactional locking for refunds, redemption, sequence allocation and cash close. Exact SQL migrations and query plans are implementation deliverables, not supplied executable schema.

## 10. API contract baseline
Versioned `/api/v1` endpoints or equivalent typed server actions. Authenticate, resolve membership, authorize permission and entitlement, validate input, execute transaction, return typed response. Never trust client-supplied salon_id, prices, totals or role claims without verification. Use pagination and bounded date ranges. Standard error: `{code,message,fieldErrors,requestId}`; 400 validation, 401 authentication, 403 permission, 404 scoped missing resource, 409 conflict, 422 business rule, 429 throttling, 503 retryable outage.

| Resource | Operations |
|---|---|
| /salons, /branches, /settings | setup, read, authorized update |
| /customers | search, create, update, merge, consent, history |
| /services, /staff | list, create, update, deactivate |
| /appointments | availability, create, reschedule, cancel, check-in |
| /visits | create, assign, start, complete, abandon |
| /invoices | draft, preview, post, detail, print, void request |
| /payments, /refunds | record, verify, collect due, approve refund |
| /registers | open, movement, reconcile, close |
| /expenses, /attendance, /commissions | record, correct, approve, report |
| /reports, /exports | filtered summaries, asynchronous export |
| /sync | push operation batch, pull scoped changes, resolve conflict |
| /subscriptions | checkout, change plan, cancel, status |
| /webhooks/payments | signature verification, durable event processing |
| /inventory, /packages, /loyalty | R2 stock and credit ledger operations |
| /public/booking | public catalog, availability, verified booking |
| /admin | platform-only tenant metadata, plans, support, flags |

Use Idempotency-Key for financial and sync mutations; same key with different payload returns conflict. Optimistic version checks for mutable records. Webhook raw body verification, event deduplication and provider reconciliation. Document request/response schemas in OpenAPI before integration testing.

## 11. Offline and recovery design
Register trusted counter devices online. Cache only necessary tenant/branch data and app shell; do not cache admin pages, secrets or full CRM exports. IndexedDB stores operation UUID, device ID, tenant/branch, actor, local timestamp, schema version, dependency IDs, payload, status and retry count. Queue states: pending → sending → acknowledged / conflict / rejected. Preserve queue across restart where storage persists; browser eviction, private mode and device loss remain risks. Request persistent storage where supported; warn if unavailable. Provide explicit sync button and foreground retry; background sync is best effort, not guaranteed.

Offline allowed: walk-in, local draft, cash recording, unverified external UPI recording, provisional receipt, cached service lookup and limited customer lookup. Offline prohibited: refunds, permission changes, subscription changes, gateway verification, final shared availability confirmation, final register close. Define offline authorization lease (proposed maximum 12 hours), device revocation on reconnect, and owner-approved exception handling for transactions captured before revocation. Offline lease cannot guarantee immediate remote revocation; minimize cached data and require device OS security.

On reconnect authenticate, validate lease and scope, send dependency-ordered operations, deduplicate server-side, post atomically, return canonical IDs and invoice numbers, acknowledge only after commit, then pull changes. Retry transient errors with exponential backoff/jitter; do not retry permanent validation failures indefinitely. Never overwrite financial records with last-write-wins. Price changes, duplicate customers, closed registers and permission changes enter conflict review; preserve original captured facts. Use provisional receipts until canonical posting. Multi-device offline shared appointments are not guaranteed. Test browser crash, network flap, replay, partial batch, clock skew, expired lease, quota failure and schema migration. No claim of zero data loss for unsynced device-local transactions.

## 12. Security, privacy and business continuity
- PostgreSQL RLS on every exposed tenant table and storage policy; verify SELECT/INSERT/UPDATE/DELETE independently. Derive scope from authenticated membership. Privileged functions use fixed search path and explicit authorization; service-role access limited to backend jobs.
- MFA for platform admins and owners (proposed mandatory), session expiry, device revocation, secure cookies, CSRF protection where applicable, CSP, rate limits, input validation, output escaping, parameterized queries, dependency scanning and secret rotation.
- TLS in transit; provider encryption at rest; minimize local data. Signed short-lived attachment URLs, MIME/size validation and malware scanning where available. No sensitive customer content in logs or analytics.
- Audit financial changes, role changes, exports, support access and subscription actions with actor, reason, request ID, timestamps and redacted changes. Restrict audit retention and access; protect against tampering.
- Daily encrypted backups and point-in-time recovery if supported by selected plan. Proposed commercial RPO ≤24 hours and RTO ≤8 hours, subject to restore testing and provider capability. More stringent financial recovery targets should be evaluated. Quarterly restore drill; backup database and object storage; monitor job failures.
- Incident response: detect, contain, revoke, preserve evidence, assess impact, notify as legally required, recover and review. Maintain incident owner and escalation contacts.
- Privacy notice, terms, data processing agreement, consent management, export/deletion workflow and configurable retention. Validate applicable Indian DPDP and GST obligations with qualified counsel; do not assume one retention period fits all data. No production customer data in development.

## 13. Commercial plans and entitlements
Proposed prices, not validated willingness to pay. 14-day trial. Annual pricing and taxes to be decided. R2/R3 features must not be sold as available until released.

| Plan | Monthly | Proposed limits/features |
|---|---:|---|
| Starter | ₹299 | 1 branch, 3 active staff, POS, CRM, calendar, basic reports |
| Professional | ₹599 | 1 branch, unlimited staff subject to fair-use policy, commission, inventory and booking when released |
| Business | ₹999 | Up to 3 branches when supported, packages, loyalty, advanced reports, priority support |

Core security, data export, basic financial integrity and offline billing must not be paywalled. Entitlements are versioned server-side, with usage counters and atomic limit checks. Proposed grace period 7 days, then read-only/export; retention after cancellation proposed 90 days subject to contract and legal review. Show renewal date, amount, taxes, cancellation and payment status. No hidden auto-renewal; obtain appropriate authorization. WhatsApp fees and payment fees may require separate usage pricing. At 100 salons × ₹599 = ₹59,900 gross MRR before costs/taxes/churn.

## 14. Testing and release gates
Unit tests: money rounding, tax allocation, discounts, commissions, state transitions, entitlement limits. Integration: atomic posting, split payments, refunds, appointment concurrency, RLS, storage policies, webhooks, cash close, package redemption. End-to-end: onboarding → walk-in → service → payment → receipt → report; appointment → reschedule → checkout; offline → restart → sync; subscription expiry → export. Security: cross-tenant ID substitution, privilege escalation, revoked sessions, malicious input, upload abuse, webhook forgery. Accessibility: keyboard, screen reader, contrast, Hindi layout. Performance proposed: p95 common online reads <500 ms server-side under agreed pilot load, checkout posting <2 s excluding gateway, measure rather than promise. Test thermal printers and supported Chrome/Edge/Safari versions. Restore backup in staging. Financial test fixtures reconcile exactly to paise.

Release gate: no unresolved critical/high security defects, no known financial integrity defects, verified tenant isolation, tested restore, documented support and incident procedures, approved statutory invoice configuration, successful offline conflict tests and owner pilot sign-off. R2/R3 gates repeat relevant tests. Maintain regression suite and rollback plan; database migrations backward-compatible where feasible.

## 15. Delivery roadmap
| Stage | Indicative timing | Scope |
|---|---|---|
| Discovery/specification | Days 1–3 | Owner interviews, workflow and decision approval |
| UX design | Days 4–7 | Core screens, design tokens, clickable prototype |
| Functional pilot | Days 8–14 | Auth, setup, catalog, staff, CRM, queue, basic calendar, POS, cash/UPI recording, receipt, daily sales |
| Pilot feedback | Days 15–21 | 2–3 salons, controlled data, usability and reconciliation |
| Commercial R1 | Days 22–35 | Remaining R1, offline, permissions, subscriptions, audit |
| QA/security | Days 36–42 | Regression, concurrency, recovery, compliance review |
| Launch | Days 43–45 | Only if release gates pass |
| R2 | After R1 stability | Stock, packages, loyalty, public booking, QR, WhatsApp |
| R3 | After validated demand | Payroll, multi-branch, marketing, customer experience, AI |

Seven-day pilot is not a production-ready release. 45 days is an indicative planning assumption and may be insufficient depending on team capacity and offline/security complexity. Prioritize correctness over schedule. Use synthetic data until pilot security controls are verified.

## 16. Implementation instructions for development agents
Read this specification before coding. Implement vertical slices, starting with tenant isolation and onboarding, then catalog/customer, appointment/visit, billing/payment, cash/commission, reports, offline and subscription. For each slice: migration → authorization → domain transaction → API → UI → automated tests → acceptance demo. Do not replace server persistence with mock state. Do not invent business rules silently; document unresolved decisions. Do not expose secrets or disable RLS to fix errors. Keep migrations reproducible, use seed data only in nonproduction, document environment variables without values, and maintain a changelog. Run lint/typecheck/test/build before merging. Review generated code and financial logic manually. Deliver deployment, monitoring, rollback, backup and support runbooks.

## 17. Open decisions and assumptions
- Working brand, purple theme, Hindi support, branch manager template, Live Salon and responsive PWA are proposed design choices.
- Validate GST registration scenarios, tax rates, invoice numbering, offline receipt legality, refunds and retention with qualified Indian professionals.
- Confirm actual salon workflows, printer hardware, staff commission rules, anonymous billing, payment verification and offline device needs through interviews.
- Approve subscription limits, grace/retention periods, annual pricing, messaging costs and support SLA.
- Select hosting region, provider plans, backup/PITR capabilities, payment gateway and WhatsApp provider after due diligence.
- Confirm payroll statutory scope, inventory costing, package revenue recognition and multi-branch legal entity model before corresponding releases.
- Detailed SQL migrations, OpenAPI schemas, pixel-perfect designs, legal policies and executable tests remain implementation deliverables. This is a comprehensive product-level baseline, not a verified exhaustive implementation or legal certification.

## 18. Definition of done
A feature is done only when its authorized workflow, validation, persistence, error states, accessibility, audit behavior, relevant offline behavior, automated tests, documentation and acceptance criteria are complete. A release is done only after its release gates and stakeholder approval. Changes to this specification must be versioned with rationale and impact on data, security, UI and tests.

---
**End of SalonStudio Master Product Specification v2.0**
