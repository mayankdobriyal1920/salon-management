# SalonStudio — Complete UI Task Backlog (Pages / Modals / Alerts / UI)

**Version:** 1.0 | **Status:** Working baseline for implementation | **Market:** India
**Scope:** Every page, modal, alert, and reusable UI element required by the product specification and present in the desktop design images.

---

## 0. Document control

### 0.1 Sources of truth
| Source | What it contributes |
|---|---|
| `../../SalonStudio_Master_Product_Specification.md` (v2.0) | Functional requirements (§4), screen inventory (§5), state machines (§6), design system (§2), roles (§3), financial rules (§7), offline (§11), security (§12), plans (§13), release gates (§14) |
| `../../desktop/` (15 folders, 89 `.png` images) | Concrete page layouts, fields, tables, charts, buttons, modals, status chips and banners to reproduce pixel-intent |
| `_image_inventory.txt` | Complete enumerated image list used for traceability |

### 0.2 How to read this document
- Each task has a stable ID: `G-##` (global/cross-cutting), `P-###` (page), `M-###` (modal), `A-###` (alert/banner/toast). Reusable components are `C-01`…`C-38`, matching the numbered list in §5.
- Tasks carry a **Release** (`R1`, `R2`, `R3`, or `ALL`) and **Roles** from the six templates (Super Admin, Owner, Manager, Receptionist, Staff, Customer).
- All checkboxes start unchecked. Tick them as done (`- [x]` / `[x]`) when the task's Definition of Done (§8) is satisfied.
- "Source" names the design image and/or spec section the task is derived from.
- "Acceptance" lists the testable condition for marking the task done (aligned with spec §18 Definition of Done).
- Every page task inherits all applicable global tasks (G-01 → G-12) and the state requirements in §0.3.

### 0.3 Universal state requirement (applies to every screen)
Per spec §5 and §2: every screen must implement **loading** (skeletons), **empty**, **error** (retryable), **unauthorized**, and applicable **offline** states. Financial actions show totals and consequences before confirmation. Never show success before persistence is confirmed (or explicitly label local-only success). Display online/offline state, last sync, queued count and actionable errors.

### 0.4 Release legend
- **R1** — commercial foundation (must exist for launch/pilot)
- **R2** — retention and stock (after R1 stability)
- **R3** — scaling and intelligence (after validated demand)
- **ALL** — cross-cutting, required from R1 onward

---

## 1. Global / cross-cutting UI tasks

### G-01 — Application shell (desktop / tablet / mobile)
- [x] Done
- **Source:** spec §2 Layout/Navigation; Dashboard, Reports and most module images.
- **Desktop:** 240 px collapsible sidebar (64 px collapsed), 64 px top bar, responsive content grid, sticky primary actions at checkout.
- **Sidebar:** SalonStudio logo + "SALON BUSINESS OPERATING SYSTEM" tagline; "Main Menu" label; nav items Dashboard, Live Salon (green status dot), Appointments, Customers (CRM), Services & Pricing, Staff & Attendance, Billing (POS) [expandable: New Bill, Invoices, Refunds & Adjustments, Payment History], Memberships, Packages & Offers, Inventory [expandable: Products, Stock Movement, Purchase Orders, Suppliers, Adjustments], Expenses & Payments, Reports & Analytics, Marketing & Communication, Online Booking, Settings. Bottom: "Premium Plan — Valid till 31 Mar 2027 / Manage Subscription →" card.
- **Top bar:** salon/branch selector (thumbnail + salon name + branch + chevron), global search ("Search customer, appointment, service, invoice…"), date control, salon open/closed status pill, notification bell with red badge, help icon, user block (avatar + name + role + chevron).
- **Tablet:** collapsible navigation, adaptive two-column panels. **Mobile:** bottom navigation for frequent role-specific actions, full-screen checkout sheets, no horizontal page overflow.
- **Test widths:** 360, 768, 1024, 1440, 1920 px. Tables may scroll inside their own containers.
- **Acceptance:** nav hides unavailable or clearly labels upgrade actions; access enforced server-side (spec §3); role-specific nav sets render correctly for all six templates; sidebar active state and expandable groups reflect current route.
- **Implementation:** `src/lib/navigation.ts` (nav config for all six roles), `src/components/layout/{app-shell,sidebar,topbar,mobile-nav,placeholder-page}.tsx`; catch-all `src/app/[...slug]/page.tsx` provides navigation placeholders; Lucide icons installed.
- **Verified:** 240 px expanded / 64 px collapsed sidebar, 64 px top bar, no horizontal overflow at 800 px, active link and auto-opening Billing group on `/billing/invoices`, all six role nav sets via the demo role preview, zero console errors. Server-side permission enforcement is a backend deliverable and not implemented here.

### G-02 — Design system foundation
- [x] Done
- **Source:** spec §2 tokens; installed Tailwind v4 theme in `frontend/src/app/globals.css`.
- Tokens: Primary `#7652BE`, hover `#6242A5`, soft `#EEE8FC`, background `#F8F9FC`, surface `#FFFFFF`, text `#182033`, secondary `#596579`, border `#E2E6EF`, success `#16A34A`, warning `#F59E0B`, error `#DC2626`, info `#2563EB`.
- Typography: Inter (latin) + Noto Sans Devanagari (Hindi), 14–16 px body, 12–13 px secondary, 24–32 px page titles, tabular numerals for money, Indian currency formatting.
- Spacing 4/8/12/16/24/32 px; radius 8 px controls / 12 px cards; subtle shadows (mainly overlays).
- **Acceptance:** WCAG 2.2 AA contrast verified including semantic colors; status never communicated by color alone; light theme only in R1.
- **Implementation:** tokens live in `src/styles/_variables.scss`, emitted via `theme.scss` into `@theme inline` in `globals.css`; `src/lib/format.ts` + `src/components/ui/money.tsx` provide Indian-format, tabular-numeral money display from integer paise; `src/components/ui/status-chip.tsx` requires an icon plus text label so status is never color-only; typography tokens `text-caption` (13 px) and `text-page-title` (28 px) added.
- **Contrast fix:** raw success `#16A34A` (3.30:1) and warning `#F59E0B` (2.15:1) fail AA as text on white; added AA-safe text variants `#15803D` and `#B45309`, and darkened placeholder text `#8A94A6` → `#667085`. Raw semantic colors remain for dots/icons only.
- **Verified:** `npm run check:contrast` (21 token pairs + light-theme guard) passes; `npm run build` passes; no `prefers-color-scheme` dark block exists.

### G-03 — Common interaction patterns
- [ ] Done
- **Source:** spec §2 Common interaction patterns.
- Search, filters, saved date ranges, sorting, column visibility, pagination, contextual actions, breadcrumbs, loading skeletons, useful empty states, inline validation, retryable errors, confirmation for destructive operations, unsaved-change warnings, accessible dialogs, success notifications.
- **Acceptance:** all list screens use the shared filter bar and paginator; destructive confirmations show consequence text; unsaved-change guard triggers on navigation away from dirty forms.

### G-04 — Screen state components
- [ ] Done
- **Source:** spec §5 final paragraph; §11 offline.
- Build shared `LoadingSkeleton`, `EmptyState`, `ErrorState` (with retry), `UnauthorizedState`, `OfflineBanner`, `StaleDataNotice`, `SyncStatusIndicator` (online/offline, last sync, queued count, actionable errors).
- **Acceptance:** every screen composes these states; offline data visibly marked stale; no silent success before persistence.

### G-05 — Modal / dialog system
- [ ] Done
- **Source:** spec §2 (accessible dialogs, focus, labels), `../../desktop/` modal images (18 modals identified in §3).
- Base `Dialog` primitive with focus trap, Escape close, overlay click policy, labelled title/description, 44 px touch targets, reduced motion.
- Destructive financial actions (void, refund, deactivate, delete) require explicit confirmation showing totals and consequences before confirm.
- **Acceptance:** keyboard-only operation passes; screen reader announces title; backdrop and focus return handled; no background scroll leak.

### G-06 — Alerts, banners, toasts and status chips
- [ ] Done
- **Source:** spec §2 ("Never communicate status through color alone"), design images (status chips, red notification dot, warning icons, info banners).
- Standardize: `Alert` (info/success/warning/error) with icon + text; `Toast` for transient confirmations; inline field validation; status chips with text labels + color + icon; notification bell badge.
- **Acceptance:** every colored status has a text/icon equivalent; error toasts offer retry where applicable; G-04 offline banner uses warning styling.

### G-07 — Financial action confirmation
- [ ] Done
- **Source:** spec §2, §7, §11.
- Before finalizing payment/refund/void/discount override/expense/register close: show line-item totals, tax, tender split, remaining due, and consequence text. Record overrides and approvals.
- **Acceptance:** totals reconcile to paise; confirmation cannot fire twice (idempotency); posted records immutable; refund cap enforced.

### G-08 — Offline sync center
- [ ] Done
- **Source:** spec §4.15, §11; spec screen inventory "Offline sync center".
- Device status list, registered device management, queued operation count/details, conflict review UI (price change, duplicate customer, closed register, permission change), manual retry, support escalation, last sync time, lease expiry warning (max proposed 12 h).
- **Acceptance:** replay creates one transaction; conflicts surfaced without silent overwrite; provisional receipts clearly labelled; no last-write-wins on financial records.

### G-09 — Accessibility and localization
- [ ] Done
- **Source:** spec §2, §14.
- WCAG 2.2 AA, visible focus, keyboard navigation, ARIA labels, screen-reader announcements, reduced motion, ~44 px touch targets. English + Hindi via translation keys; avoid truncated translated labels; Devanagari font fallback.
- **Acceptance:** automated axe checks pass; Hindi layout tested at 360/768/1024/1440/1920 px; keyboard-only checkout flow passes.

### G-10 — Keyboard shortcuts
- [ ] Done
- **Source:** spec §2 (desktop shortcuts: search, new bill, new appointment; configurable and discoverable).
- Global shortcuts with discoverable help overlay; configurable bindings.
- **Acceptance:** shortcuts do not fire inside inputs; discoverable in a shortcuts dialog.

### G-11 — Receipt / print layouts
- [ ] Done
- **Source:** spec §7 (thermal 58/80 mm, A4, browser print, reprint marking), §4.12.
- Receipt template with salon branding, invoice number, date, line items, tax breakdown, tender, totals, reprint marker.
- **Acceptance:** layouts verified on thermal printers and Chrome/Edge/Safari; reprints marked; no raw card/UPI PIN data.

### G-12 — Role-based UI visibility
- [ ] Done
- **Source:** spec §3 permission matrix, §5 nav.
- Owner, Manager, Receptionist, Staff, Customer, Super Admin nav sets and action-level gating (hide or show labeled upgrade action). Customer identity must not expose internal CRM data. Support access visibly time-limited and audited.
- **Acceptance:** server enforces every action; direct API calls cannot bypass UI gating; no cross-tenant disclosure.

## 2. Page tasks — derived from `../../desktop/` images

### 2.1 Authentication, onboarding & dashboard

#### P-001 — Login page
- [x] Done
- **Type:** Page | **Release:** R1 | **Roles:** All (except Customer app) | **Spec:** §4.1
- **Source:** `../../desktop/Login & Registration/SalonStudio SaaS Login in a Modern Salon.png`
- **Layout:** Split screen over salon photo; left marketing column (badge "✦ Salon Business Management SaaS", headline "Run your salon smarter with SalonStudio", body, four feature rows: Appointments & Walk-ins / Customer CRM & Loyalty / Billing, Payments & GST / Reports & Business Insights); right white rounded auth card with scissors logo + wordmark + tagline.
- **Elements:** Email field (mail icon, placeholder "Enter your email"); Password field (lock icon, show/hide eye toggle); "Forgot password?" link; "Log in →" primary CTA; footer "New to SalonStudio? Create an account".
- **Modals / alerts:** None in default state; inline validation + error toast on failed login (G-06); password-reset route from "Forgot password?".
- **Acceptance:** verified email/phone login; session/device management; expired invitations fail; no cross-tenant access; password visible toggle accessible; keyboard submit works.
- **Implementation:** `src/components/auth/login-page.tsx` + `src/app/login/page.tsx`. Auth routes bypass `AppShell`. Restyled to the shared `AuthShell` (see `src/styles/auth.css`) using `salondesk-signup.html` as the visual reference, including the extracted salon photo at `public/auth/salon-interior.jpg` and the exact radial-gradient + wave background.
- **Verified:** native keyboard submit, inline required/format validation with `aria-invalid` + `aria-describedby`, accessible password show/hide toggle (`aria-pressed`), link routes, zero console errors, clean production build.
- **Backend dependency:** submit calls `POST /api/v1/auth/login` only when `NEXT_PUBLIC_API_BASE_URL` is configured; otherwise it shows an explicit "service not connected" alert instead of faking success. Session/device management, invitation expiry and tenant enforcement remain backend deliverables.

#### P-002 — Signup / registration page
- [x] Done
- **Type:** Page | **Release:** R1 | **Roles:** New owners | **Spec:** §4.1
- **Source:** `../../desktop/Login & Registration/SalonStudio SaaS Signup Dashboard-2.png`
- **Layout:** Same split-screen template; headline "The complete business platform for salons"; four feature rows; right card with logo + "Salon Business Management SaaS".
- **Elements:** Full name, Salon name, Email address, Password (placeholder hint "min 8 characters", eye toggle); unchecked Terms of Service + Privacy Policy consent checkbox (gating); "Sign up" CTA; footer "Already have an account? Log in".
- **Modals / alerts:** Inline validation for 8-char password and consent; duplicate-submission guard so no duplicate salon is created; email/phone verification state.
- **Acceptance:** consent required before submit; duplicate submissions cannot create duplicate salons; terms/privacy links open legal pages.
- **Implementation:** `src/components/auth/signup-page.tsx` + `src/app/signup/page.tsx`, rendered through the shared `AuthShell` with the same background/photo/waves as login. Validation covers required fields, email format, 8-character password and required consent; `submitting` guard blocks duplicate submissions.
- **Backend dependency:** posts to `/api/v1/auth/register` only when `NEXT_PUBLIC_API_BASE_URL` is configured; otherwise shows an explicit "not connected" alert. Verification and duplicate-salon prevention remain backend deliverables.

#### P-003 — Onboarding step 1: salon setup
- [x] Done
- **Type:** Wizard step | **Release:** R1 | **Roles:** Owner | **Spec:** §4.1
- **Source:** `../../desktop/Onboarding/SalonStudio Onboarding Dashboard.png`
- **Layout:** Left rail (logo, 3-step stepper, headline "Set up your salon in a few minutes", illustration); right white card with three numbered sections. Step labels in image: 1 Create Account (active) / 2 Salon Setup / 3 Get Started.
- **Elements — Salon Information:** Salon Name*, Salon Type* (Unisex Salon), Business Category* (Hair, Beauty & Grooming), GST Type* (Registered with GST). **Location & Contact:** Country* (India), State* (Maharashtra), City* (Pune), Full Address*, Pincode*, Business Phone/Mobile* (+91…), Business Email*. **Business Setup:** Number of Staff* (5–10), Number of Service Chairs* (4), Working Days* (Mon–Sun), Business Hours* (10:00 AM–09:00 PM).
- **Buttons:** "‹ Back", "Create Salon & Continue →". Required fields marked with red `*`.
- **Modals / alerts:** Step-permission guard (cannot skip); inline required validation; timezone default Asia/Kolkata captured per spec.
- **Acceptance:** salon name/address/timezone/tax settings/first branch stored; cannot access another tenant; duplicate-safe creation.
- **Implementation:** `src/components/onboarding/onboarding-step1-page.tsx` at `/onboarding/setup`, styled by `src/styles/onboarding-step1.css` transcribed from `SalonStudio Onboarding Dashboard.md`; hero photo extracted to `public/onboarding/salon-hero.jpg`. Onboarding routes bypass `AppShell`.
- **Verified:** all required-field validation with inline error message, required selects marked with red `*`, stepper shows step 1 active (first child styling), no console errors, `npm run build` passes, mobile single-column layout confirmed at 360 px.
- **Backend dependency:** posts to `/api/v1/onboarding/salon-setup` only when `NEXT_PUBLIC_API_BASE_URL` is configured and then routes to `/onboarding/success`; otherwise shows explicit validation/connection status.

#### P-004 — Onboarding step 2: business setup
- [x] Done
- **Type:** Wizard step | **Release:** R1 | **Roles:** Owner | **Spec:** §4.1
- **Source:** `../../desktop/Onboarding/SalonStudio Business Setup Dashboard.png`
- **Layout:** Left rail stepper (1 Salon Details ✓ / 2 Business Setup active / 3 Get Started) + tip card "Almost there!"; right 2×2 grid of sub-cards.
- **Elements:** **Working Hours** — seven day toggle chips (Mon–Fri selected, Sat unselected, Sun light), Business Hours 10:00 AM–09:00 PM. **Staff & Resources** — Total Staff*, Service Chairs*, Wash Stations, Service Rooms. **Add Your Services** — removable chips (Haircut, Beard Trim, Hair Spa, Facial, Hair Colour) with × and "+ Add Service". **Basic Preferences** — Currency* (INR ₹), Invoice Number Prefix* ("SD"), toggle "Enable GST Billing" ON with caption, toggle "Enable Inventory Tracking" OFF with caption.
- **Alert (A-001):** Lavender info banner "You can customize everything later — Add more services, staff, branches, tax settings, inventory and other advanced options from the dashboard."
- **Buttons:** "← Back", "Continue to Get Started →".
- **Acceptance:** service/staff import works; feature flags derive entitlements; inventory toggle must not enable R2 module before release; unsaved-change warning on Back.
- **Implementation:** `src/components/onboarding/business-setup-page.tsx` at `/onboarding/business-setup`, styled by `src/styles/business-setup.css` transcribed from the supplied `SalonStudio Business Setup Dashboard.md`; salon photo extracted to `public/onboarding/salon-setup.webp`. Onboarding routes bypass `AppShell`.
- **Verified:** day toggles with `aria-pressed`, time/number/select inputs, service chip add/remove, GST + inventory toggles, required-field validation (at least one working day, prefix), Back via router, no console errors, `npm run build` passes, responsive block layout confirmed at 800 px.
- **Backend dependency:** posts to `/api/v1/onboarding/business-setup` only when `NEXT_PUBLIC_API_BASE_URL` is configured and then routes to `/onboarding/success`; otherwise shows an explicit validation/connection status. Unsaved-change guard and R2 entitlement enforcement remain follow-ups.

#### P-005 — Onboarding success
- [x] Done
- **Type:** Wizard completion | **Release:** R1 | **Roles:** Owner | **Spec:** §4.1
- **Source:** `../../desktop/Onboarding/SalonStudio Onboarding Success Dashboard.png`
- **Layout:** Left rail stepper (1 ✓ / 2 ✓ / 3 active) + "What's next?" checklist card; right success card with illustration, green check + confetti.
- **Elements:** Heading "Salon Created Successfully! 🎉", subtitle "<Salon> is now live on SalonStudio."; four action cards (Manage Appointments, Create Bills (POS), Add Staff, View Reports); "Go to Dashboard →" CTA; "Take a Quick Tour" outlined; "or" divider; app banner with Google Play / App Store badges.
- **Alert (A-002):** Success state — only show after persistence confirmed (G-04).
- **Acceptance:** success only after server commit; shortcuts route to correct modules; tour launches; checklist reflects completed steps.
- **Implementation:** `src/components/onboarding/onboarding-success-page.tsx` at `/onboarding/success`, styled by `src/styles/onboarding-success.css` transcribed from `SalonStudio Onboarding Success Dashboard.md`; all images extracted to `public/onboarding/success-*.webp` (logo, storefront, salon, stores). Onboarding routes bypass `AppShell`. All icons use the official logo image; no SVG icons used.
- **Verified:** success state after persistence confirmed; action cards (Appointments, Bills, Staff, Reports); Go to Dashboard / Quick Tour CTAs; mobile app stores banner; stepper shows step 3 active; zero console errors, `npm run build` passes.
- **Backend dependency:** routes to dashboard on "Go to Dashboard" click; "Quick Tour" and store links are placeholder until backend provides URLs.

#### P-006 — Owner dashboard / Salon Operations
- [ ] Done
- **Type:** Dashboard | **Release:** R1 | **Roles:** Owner, Manager (scoped) | **Spec:** §4.2
- **Sources:** `../../desktop/Dashboard/SalonStudio Salon Operations Dashboard.png`; alternate richer variant `../../desktop/Appointments/SalonStudio Purple Dashboard Overview.png`
- **Layout:** Sidebar + topbar (salon selector, date picker "Tue, 15 Dec 2026", notification bell with red dot, user Amit Sharma/Owner); grid of KPI cards, Live Salon card, revenue chart, appointments table, recent bills, quick actions. Purple variant adds date-range tabs (Today/This Week/This Month/Custom), 6 KPIs, doughnut "Revenue by Service Category", "Service Performance" top-5, "Staff Attendance (8)", and an **inventory alert card**.
- **Elements:** KPIs — Today's Revenue ₹18,450 (+12%), Total Appointments 24 (+20%), Walk-ins 9 (+13%), Services Completed 18 (+10%), New Customers 5, Membership Renewals 3. Live Salon tiles Waiting 3 / In Service 4 / Ready to Bill 2 / Completed 18 with green "Salon Open"/"Live" chip. Revenue trend area chart (₹1,24,600, Last 7 Days dropdown, 9–15 Dec). Today's Appointments table (Time | Customer | Service | Staff | Status) with "+ Add Appointment" and "View All". Recent Bills table (Bill No | Customer | Amount | Payment | Time). Quick Actions — New Bill (POS), Add Appointment, Add Customer, Add Expense, Manage Services, View Reports. Purple variant also: "Send Offer", "WhatsApp/SMS", "Add Staff".
- **Alerts / chips (A-003):** Green "Salon Open/Live" chip; red notification dot/badge; green growth deltas; status chips In Service (purple), Waiting (amber), Confirmed (green); payment chips UPI (purple), Cash (green), Card (blue); Purple variant: red "3 Items Low" inventory badge listing low-stock items; "Premium Plan — Valid till 31 Mar 2027" subscription card.
- **Acceptance:** totals reconcile to posted records; filters honor branch and business date; offline data marked stale; drill-down opens source records; quick actions respect role permissions.

---

### 2.2 Appointments & scheduling

#### P-010 — Appointment calendar (day scheduler)
- [ ] Done
- **Type:** Page + detail drawer | **Release:** R1 | **Roles:** Owner, Manager, Receptionist | **Spec:** §4.4, §6 (appointment state machine)
- **Source:** `../../desktop/Appointments/SalonStudio Appointments Dashboard.png`
- **Layout:** Tabs Calendar / List View / Waiting List / No-Show & Cancellations; toolbar with date arrows, date picker, search, All Staff / All Status dropdowns; two-column time grid (Time + Appointments) with 30-min rows 10:00 AM–07:30 PM, overlapping appointments laid out side by side; fixed right "Appointment Details" drawer.
- **Elements:** Header actions "+ New Appointment", "Walk-in", "Block Time", "Export". Appointment blocks show customer, service, time, duration, green check; no staff columns in the calendar. Detail drawer: avatar, phone, phone/WhatsApp/message icon buttons, date, 02:00–03:30 PM (90 min), services, assigned staff, Chair C2, green "Status: Confirmed" chip.
- **Alert / indicator (A-004):** Purple dashed current-time line at 02:15 PM with time pill — must use real clock, half-open intervals [start,end).
- **Acceptance:** concurrent bookings for same exclusive staff interval cannot both succeed (DB guard); cancellation releases capacity; reschedule records previous slot; drawer actions Edit/Reschedule/Cancel/Mark Completed work.

#### P-011 — Appointments list view
- [ ] Done
- **Type:** Page + drawer | **Release:** R1 | **Roles:** Owner, Manager, Receptionist | **Spec:** §4.4
- **Source:** `../../desktop/Appointments/SalonStudio Appointments List Dashboard.png`
- **Layout:** Status count chips (All 12, Confirmed 7, Pending 2, Completed 2, Cancelled 1); filters All Staff/Services/Status/Resources + search; table with checkbox, sortable Time, Customer (avatar+phone), Services, Staff (avatar+role), Resource, Duration, Amount, Status, Actions; pagination footer; right drawer.
- **Elements:** Per-row pencil (edit), eye (view), "…" (more); select-all; "Showing 1–12 of 12", rows-per-page. Drawer adds Customer Summary (12 visits, ₹24,600 spend, last visit, 1,250 loyalty points) and Notes "Prefers ammonia-free colour…".
- **Chips (A-005):** Confirmed green, Pending amber, Completed blue, Cancelled red.
- **Acceptance:** sorting/filtering/pagination/search work; row selection; drawer actions; customer summary respects CRM permission (no restricted notes leak).

#### P-012 — No-show & cancellations dashboard
- [ ] Done
- **Type:** Dashboard page | **Release:** R1 | **Roles:** Owner, Manager | **Spec:** §4.4
- **Source:** `../../desktop/Appointments/No-Show and Cancellation Dashboard – SalonStudio.png`
- **Layout:** 5 KPI cards (6 No-Shows / 9 Cancellations / 5.7% no-show rate / 8.6% cancellation rate / 15 affected); date range + service/staff/customer/reason filters + search; sub-tabs All/No-Shows/Cancellations; table; right sidebar with Trends line chart, doughnut "15 Affected", Quick Actions card; pagination.
- **Elements:** Table columns checkbox, #, Customer, Services, Staff, Appointment Time, Status, Reason/Notes, Actions (phone, reschedule, …). Quick Actions: Reschedule No-Shows (6), Follow Up with Customers, View Cancellation Policy, Export Report.
- **Chips (A-006):** No-Show rose/red, Cancelled amber; green/red trend deltas.
- **Acceptance:** reasons retained for cancelled/abandoned visits; status transitions allowed only per state machine; export respects filters/permissions.

#### P-013 — Waiting list dashboard
- [ ] Done
- **Type:** Page + form + insights | **Release:** R1 | **Roles:** Owner, Receptionist | **Spec:** §4.4 (waitlist)
- **Source:** `../../desktop/Appointments/SalonStudio Waiting List Dashboard.png`
- **Layout:** 4 KPIs (12 In Waiting List, 4 Notified Today, 3 Converted, Avg Wait 22 min); filters; table; right column "Add to Waiting List" form above "Waiting List Insights" card; pagination.
- **Elements:** Table columns checkbox, #, Customer, Service Requested, Preferred Time, Wait Time, Priority, Status, Actions (phone, calendar, …). Form: Customer* search ("Search or add customer…"), Service* dropdown, Preferred Time, Priority dropdown (Medium default), "Add to Waiting List" CTA. Insights: Total Added, Converted (25%), Notified, Avg Wait with "Today" dropdown.
- **Chips (A-007):** Priority High red / Medium amber / Low green; Waiting purple; required `*` markers.
- **Acceptance:** priority includes reason (spec §4.5); converting to appointment releases/adjusts capacity; guest support; waitlist entry idempotent.

---

### 2.3 Billing / POS

#### P-020 — POS billing workspace (New Bill)
- [ ] Done
- **Type:** Page / POS form | **Release:** R1 | **Roles:** Owner, Manager, Receptionist | **Spec:** §4.3, §7, §6 (billing)
- **Source:** `../../desktop/Billings/SalonStudio Billing Dashboard in Purple Theme.png`
- **Layout:** Header "+ New Bill", "Quick Sale", "Return / Refund", "Hold Bills (2)", "Online Orders"; 6 KPI cards; three-column workspace — catalog / Current Bill / Customer+Payment.
- **Elements:** Catalog tabs Services/Products/Packages/Memberships, category chips (Hair active, Skin, Spa, Nail, Grooming, Add-ons), service cards with + (Haircut 30m ₹499; Hair Colour 90m ₹2,499; Beard Trim ₹299; Facial ₹1,899; Hair Spa ₹1,499; Manicure ₹699; Pedicure ₹899; De-Tan Facial ₹1,299; Keratin ₹4,999). Current Bill (SD-1029): line table (☑, Service/Product, Staff, Qty, Price, Amount) with staff dropdowns, qty steppers, trash; "+ Add Service", "+ Add Product", "Apply Discount"; totals Subtotal ₹4,497, Discount GOLD10 −₹449, GST 18% ₹728, **Total Payable ₹4,776**; Hold Bill / Clear / Print Preview / **Proceed to Payment**. Right: Customer Details (Megha Desai, Gold Member badge, visits/spend/points/preferences), Payment Method tiles (Cash, Card selected, UPI, Wallet, Split Payment, Other), Receive Payment (Received 4,776, Change 0.00 green), "Generate Invoice & Send Customer" checkbox, SMS/WhatsApp/Email radios.
- **Alert (A-008):** Green offer banner "Offer Applied: GOLD10 — 10% off on services" with dismiss X.
- **Acceptance:** atomic posting; repeated clicks create one invoice (idempotency); invalid discounts rejected; totals/tender reconcile to paise; price snapshot immutable; guest billing without phone; checkout ~15 s target.

#### P-021 — Invoices list
- [ ] Done
- **Type:** Page | **Release:** R1 | **Roles:** Owner, Manager, Receptionist | **Spec:** §4.12
- **Source:** `../../desktop/Billings/SalonStudio Invoices Dashboard in Pune.png`
- **Layout:** Breadcrumb Billing (POS)/Invoices; "+ New Invoice", "Export"; 5 KPIs; tabs All (548)/Paid (526)/Pending (12)/Refunded (10); date/staff/search filters; wide table; pagination.
- **Elements:** Table columns checkbox, sortable Invoice No., Date & Time, Customer, Services/Products chips, Staff, Amount, Discount, Tax, Total, Payment Status, Payment Method, Actions (eye, printer, …).
- **Chips (A-009):** Paid green, Pending amber, Refunded red; payment-method icons (Card purple, UPI, Cash green, Wallet).
- **Acceptance:** invoice sequence scoped by legal entity/financial year, allocated atomically; posted invoices immutable; reprint marking; "New Invoice" opens M-001.

#### P-022 — Payment history
- [ ] Done
- **Type:** Page | **Release:** R1 | **Roles:** Owner, Manager | **Spec:** §4.12
- **Source:** `../../desktop/Billings/SalonStudio Payment History Dashboard.png`
- **Layout:** Breadcrumb; Export + Payment Report; 5 KPIs (Total Payments ₹7,62,300, Transactions 548, Successful 526/96%, Refunded 10, Pending 12); branch/date/method/status filters + search; table; pagination.
- **Elements:** Columns checkbox, sortable Transaction ID, sortable Date & Time, Invoice No., Customer, Amount, Payment Method, Type, Status, Actions (eye, download receipt, …).
- **Chips (A-010):** Type Payment purple / Refund red / Adjustment purple; Status Success green / Pending orange; negative adjustment amounts green.
- **Acceptance:** payment verification status explicit (pending / externally recorded-unverified / verified / failed / reversed); never infer UPI success from screenshot or client callback; collection creates new payment not new sales.

#### P-023 — Refunds & adjustments
- [ ] Done
- **Type:** Page | **Release:** R1 | **Roles:** Owner, Manager (approval policy), Receptionist (request only) | **Spec:** §4.12, §7
- **Source:** `../../desktop/Billings/SalonStudio Refunds & Adjustments Dashboard.png`
- **Layout:** Breadcrumb; Export + "+ New Refund / Adjustment"; 4 KPIs (Total Refunds ₹22,400, Adjustments ₹8,750, Total ₹31,150, Transactions 26); tabs Refunds (16)/Adjustments (10); branch/date/staff/reason filters + search; table; pagination.
- **Elements:** Columns checkbox, Ref./Adj. No., sortable Date & Time, Invoice No., Customer, Type, Reason, Amount, Processed By, Status, Actions (eye, …). Negative adjustment amounts shown green.
- **Chips (A-011):** Completed green, Pending orange; Type Refund pink / Adjustment purple.
- **Acceptance:** refunds link original invoice/payment; cumulative refunds cannot exceed refundable amount; adjustment on refund traceable; tender & provider settlement tracked independently; no hard deletion.

---

### 2.4 Reports & analytics

All seven report screens share the same shell, tab strip, and toolbar (date-range picker, Export dropdown, Generate Report CTA) — build as one tabbed page (`P-040`) with per-tab content. Purple/violet primary; green ▲ favorable, red ▲/▼ unfavorable; Indian numbering (₹5,48,200).

#### P-040 — Reports overview tab
- [ ] Done
- **Type:** Dashboard tab | **Release:** R1 | **Roles:** Owner, Manager (scoped) | **Spec:** §4.13
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Reports & Analytics Dashboard.png`
- **Elements:** Tabs Overview/Sales/Appointment/Customer/Staff/Inventory/Expense/Custom Reports; 5 KPIs (Total Revenue ₹5,48,200 +12.8%, Appointments 432, New Customers 78, Total Expenses ₹1,62,450 red +6.4%, Net Profit ₹3,85,750); Revenue Trend area chart; "Revenue by Service Category" doughnut; Top Services table (#/Service/Bookings/Revenue); Top Customers table (#/Customer/Visits/Revenue); Quick Reports list (Daily Sales, Service Wise Revenue, Staff Performance, Expense Summary, Inventory Consumption).
- **Acceptance:** report totals reconcile to ledger; sales and cash collections shown separately; exports respect filters/permissions.

#### P-041 — Sales reports tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Sales Reports Dashboard.png`
- **Sub-tabs:** Sales Reports, Service Reports, Staff Performance, Customer Reports, Package & Membership, Product Sales, GST Reports.
- **Elements:** 5 KPIs (Total Sales ₹5,48,200, Total Invoices 1,286, Avg Bill ₹426, Total Discounts ₹32,450 red, Net Sales ₹5,15,750); Sales Trend area chart; Sales by Category doughnut; Top Services by Sales table (#/Service/Sales/Share); Sales by Staff table (#/Staff/Sales/Bookings); Quick Sales Reports (Daily Sales, Monthly Summary, Service Wise, Staff Wise, GST Tax Report).
- **Alert (A-012):** Red ▲ on Total Discounts (+6.8%) — unfavorable trend chip.

#### P-042 — Expenses report tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Expenses Report Dashboard.png`
- **Sub-tabs:** Overview, Category Report, Vendor Report, Expense Trend, Recurring Expenses, Branch-wise, Expense Details.
- **Elements:** 7 KPIs (Total Expenses ₹1,92,450 green ▼ −6.8%, Transactions 126, Recurring ₹74,500 "38.7% of total", One-time ₹1,17,950 "61.3%", Avg Daily ₹12,830, Expense-to-Sales 35.1%); Expenses Trend area chart; Expenses by Category doughnut; Top Expense Categories table (#/Category/Amount/Share/Change); Top Vendors table; Quick Expense Reports.
- **Chips:** Green ▼ for favorable decrease, red/green ▲ per category context.

#### P-043 — Appointment analytics tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Appointment Analytics Dashboard.png`
- **Elements:** 6 KPIs (Total 432, Completed 378/87.5%, Upcoming 36, Cancelled 12 red +1.2%, No-Show 6 green ▼ −0.8%, Avg Booking ₹1,450); Appointments Trend line chart; Appointments by Status doughnut; Appointments by Service Category table; Top Staff by Appointments table (#/Staff/Appointments/Completion%); Quick Appointment Reports (Daily Summary, Trend, Service-wise, Staff-wise, Cancellation & No-Show, Upcoming).
- **Alert (A-013):** Red "X" icon + red ▲ on Cancelled KPI.

#### P-044 — Customer analytics tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Customer Analytics Dashboard.png`
- **Elements:** 7 KPIs (Total Customers 2,864, New 286, Returning 2,578, Total Visits 4,932, Avg Spend ₹1,980, Loyalty Members 1,246 "43.5% of total"); Customer Growth Trend combo bar+line; Customers by Type doughnut (Returning 90%/New 10%); Customer Segments by Spend list (High ≥₹5,000 7.5%, Mid ₹2,000–4,999 25.4%, Regular ₹500–1,999 50%, Low <₹500 17.1%); Top Customers by Spend table; Visit Frequency doughnut; Quick Customer Reports (Customer List, New, Returning, RFM Segmentation, Loyalty Members, Inactive Customers).
- **Note:** design x-axis reads "31 Dec" where "3 Dec" expected — confirm before implementation.

#### P-045 — Staff reports tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Staff Reports Dashboard.png`
- **Elements:** 6 KPIs (Total Staff 18, Active 16, Total Services 1,842, Total Sales ₹5,48,200, Top Performer "Priya Deshmukh" trophy icon, Avg Revenue/Staff ₹34,263); Staff Performance Trend combo chart (dual axes Sales ₹ / Services); Services by Staff doughnut; Sales by Staff doughnut; Staff Performance Summary table (#/Name/Role/Services/Sales/Avg Ticket/Commission/★ Rating); Quick Staff Reports (Performance, Sales, Services, Commission, Attendance & Working Hours, Productivity).

#### P-046 — Inventory reports tab
- [ ] Done
- **Source:** `../../desktop/Reports & Analytics/SalonStudio Inventory Reports Dashboard.png`
- **Sub-tabs:** Overview, Stock Report, Stock Movement, Purchase Report, Consumption Report, Supplier Report, Adjustment Report, Expiry Report.
- **Elements:** 7 KPIs (Total Products 628, Stock Value ₹12,58,300, Stock In ₹5,42,100, Stock Out ₹4,79,650, **Low Stock Items 24 red warning**, **Expiring Soon 17 red warning**); Inventory Value Trend area chart; Stock by Category doughnut; Low Stock Items table with red quantity pills; Recent Stock Movement table with red "Out"/green "In" chips; Quick Inventory Reports (Current Stock, Valuation, Movement, Consumption, Purchase, Expiry & Near-Expiry).
- **Alert (A-014):** Red triangle warning icons + red ▲ deltas on Low Stock and Expiring Soon KPIs. This is an R2 module — show upgrade/locked state until released.

#### Shared reusable pieces for §2.4
- KPI card (icon + label + value + delta + sub-label), doughnut chart card with legend (count + % + ₹), area/line trend chart, combo bar+line dual-axis chart, ranking table (5 rows), Quick Reports link list, change/status chips, avatar initial chips, star ratings, "In"/"Out" and low-stock pills.

---

### 2.5 Online booking

All screens share sidebar + topbar + sub-tabs (Overview, Booking Calendar, Bookings, Availability, Services for Booking, Booking Rules, Integrations, Settings) and right-side actions (Reports, Export, primary CTA).

#### P-050 — Online booking overview
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Online Booking Dashboard.png`
- **Elements:** 6 KPIs (Total Bookings 412, Confirmed 356, Pending 24, Cancelled 18 red ▼, New Customers 129, Booking Revenue ₹1,84,600); Booking Settings 6 toggles (Enable Online Booking, Show Real-time Availability, Allow New Customer Booking, Require Advance Payment, Send Confirmations, Send Reminders); Recent Online Bookings mini table + View All; Booking Channels (Website, Mobile App, WhatsApp, Instagram, Facebook) with green Active badges + gear; "Your Booking Link" `https://book.salondesk.com/elite-unisex-salon` + copy icon + QR code + Download QR/Share; Booking Trend combo chart; Top Booked Services horizontal bars.
- **Acceptance:** public booking rechecks availability on confirmation; public endpoint exposes no private CRM records (R2 — lock until released).

#### P-051 — Booking calendar
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Booking Calendar Dashboard.png`
- **Elements:** Day/Week/Staff/Month segmented control, date nav, All Staff/Services filters; staff-column time grid 09:00 AM–08:00 PM 30-min rows with color-coded appointment blocks and grey hatched Lunch Break blocks; right mini calendar, Quick Actions (New Booking, Block Time, Add Break, Staff Availability), Today's Summary (28 total / 24 confirmed / 2 pending / 2 cancelled).
- **Acceptance:** half-open intervals; concurrency guarded server-side; clicking empty slot creates booking.

#### P-052 — Bookings list + detail drawer
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Booking Dashboard Overview.png`
- **Elements:** 6 KPIs; status tabs (All 412, Upcoming 76, Pending 24, Confirmed 256, Completed 336, Cancelled 18); search/date/service/staff/channel filters; 10-column table (checkbox, Booking ID, Customer, Services, Date & Time, Staff, Amount, Status, Source, …) paginated to 52 pages; detail drawer with confirmed badge, customer contact, services, date/time, staff, branch, amount + "Paid Online" badge, source, payment method, buttons Reschedule / Cancel Booking / Mark as Completed / Send Message.
- **Chips (A-015):** Confirmed green, Pending orange, Completed purple, Cancelled red; green "Paid Online".

#### P-053 — Availability calendar
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Availability Calendar Dashboard.png`
- **Elements:** Staff (6) list with on/off toggles + search; center weekly grid (30-min cells, green check available, purple ☕ Break, hatched "Off" Sunday) with Copy Schedule / Set Custom Hours / Week-Day-Month; right Availability Settings (Working Days Mon–Sat, Hours 09:00–07:00, Slot 30 mins, Buffer 10 mins, Show Online Booking toggle), Special Dates & Closures (Weekly Off, Closed (Holiday) with red chips, "+ Add Closure / Block Date"), Availability Summary (48 available/6 break/12 unavailable).

#### P-054 — Services for booking
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Services for Booking Dashboard.png`
- **Elements:** Left service categories (8) with +; center table (checkbox, sortable Service Name, Category, Duration, Price, Online Booking toggle, …) with search/status/list-grid toggle and pagination; right Service Details editor with tabs Details / Booking Settings / Add-ons / Online View, fields Service Name*, Category*, Duration*, Price*, GST 18%, description char counter, Allow Online Booking toggle, slot interval, advance limit, minimum notice, buffer, Cancel/Save/Delete.

#### P-055 — Booking rules
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Online Booking Rules Dashboard.png`
- **Elements:** Rule-set selector + Active badge + Create New/Duplicate/Delete; left 8-section nav (General Rules, Booking Window, Slot & Duration, Payment Rules, Cancellation & Reschedule, Capacity & Limits, Customer Rules, Notifications); cards with dropdowns/toggles/checkboxes (booking window 30 days, min notice 2 h, cut-off 5 PM, slot 30 min, buffer 10 min, advance payment 25% via UPI/Card/Net Banking, cancellation up to 4 h, reschedule up to 2 h, max 3 bookings/customer/day, waitlist enabled, guest booking on, required Name/Mobile/Email, block after 2 no-shows, min age 13); right Rule Summary; green "Rule Set Active" banner; Reset to Default / Save Changes.

#### P-056 — Online booking settings
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Online Booking Settings Dashboard.png`
- **Elements:** Left 8-section settings nav (General, Booking Experience, Payments & Deposits, Time & Availability, Notifications, Customization, Booking Link & QR, SEO & Channels); General Settings card (Enable Online Booking toggle, Booking URL + Copy + Customize, Booking Access radios Open to All/Registered Only/Invite Only, Branches & Services, Booking Policy, Cancellation & Reschedule); phone Booking Page Preview (salon, ★4.8, 1 Service→2 Date & Time→3 Details, service list, Book Appointment); green "Booking is Live" banner; KPIs 1,248 bookings / 86% utilization / 4.8 rating.

#### P-057 — Integrations
- [ ] Done
- **Source:** `../../desktop/Online Booking /SalonStudio Integration Dashboard.png`
- **Elements:** Category filter rail (All, Calendar & Scheduling, Payments & Billing, Communication, CRM & Marketing, Business & Productivity, Other); 2-column integration cards (Google Calendar Connected, Microsoft Outlook, Razorpay Connected, Stripe, WhatsApp Business Connected, Twilio SMS, Meta Connected, Mailchimp) each with status pill, on/off toggle, Configure/Sync Now/Connect/Learn More/View Leads, "…" menu; Integration Status counts (4 Connected, 6 Not Connected, 1 Needs Action, 1 Disabled); Recent Sync Activity; "Need another integration?" info panel + Request Integration.

#### P-058 — Online booking status (summary)
- [ ] Done
- **Chips (A-016):** Confirmed green, Pending orange, Cancelled red, Completed purple, Connected/Active green, Needs Action orange, Disabled purple, Weekly Off grey, Closed (Holiday) red, Break purple, Available green.

### 2.6 Customers, services, packages & memberships

#### P-070 — Customer CRM (list + detail)
- [ ] Done
- **Type:** Master–detail page | **Release:** R1 | **Roles:** Owner, Manager, Receptionist (operational minimum for Staff) | **Spec:** §4.6
- **Source:** `../../desktop/Customers/SalonStudio Customer CRM Dashboard.png`
- **Layout:** Sub-tabs All Customers / Segments / Loyalty & Rewards / Birthday & Reminders / Import–Export; Add Customer / Bulk Actions / More; left ~40% list, right ~60% detail.
- **Elements:** Customer list (1,248) with filter, "Sort: Recent Activity", search, chips All/Active/Inactive/VIP/Member, table (checkbox, Customer, Mobile, Visits, Spend, Points, Status), pagination. Detail: Megha Desai 👑 "Gold Member • CUS-10429", contact icons, Edit; tabs Overview / Appointments / Services / Billing / Membership / Notes; KPIs Visits 12, Spend ₹24,600, Points 1,250, Gold; Customer Insights (last visit, avg spend, preferred services/staff, frequency); Spend Trend "Last 6 Months" bar chart; Tags & Notes with add tag / edit note.
- **Chips (A-017):** Active green, Inactive red, Gold/Platinum/Silver tier badges.
- **Acceptance:** normalized mobile/name search; guest billing works without phone; restricted notes never leak; merge preserves history + audit (M-010 flow).

#### P-071 — Customer segments
- [ ] Done
- **Source:** `../../desktop/Customers/SalonStudio Customer Segments Dashboard.png`
- **Elements:** Segment table (Segment Name, Customers, Type, Created On, Status, Actions) with green enable toggles, edit, "…"; color-coded type chips (Behavioral purple, Value yellow, Engagement blue, Lifecycle green, Product pink, Membership purple, Event yellow, Demographic pink, Custom blue); detail "Loyal Customers" with tabs Overview / Filters & Rules / Members (312) / Campaigns; criteria (Visit Count ≥5, Last 6 months, Active only), Top Members preview, KPIs 312 customers / ₹11,840 avg spend / 7.8 avg visits; Quick Actions Send Campaign, Create Offer, Add to Package.
- **Acceptance:** segments derive from CMS data; consent gating before any campaign (§4.25); no PII exposed to unauthorized roles.

#### P-072 — Loyalty & rewards
- [ ] Done
- **Source:** `../../desktop/Customers/SalonStudio Loyalty & Rewards Dashboard.png`
- **Elements:** 4 KPIs (1,248 Loyal Members +12%, 4,86,500 Points Issued +18%, 3,72,900 Redeemed +15%, 76% Redemption Rate +6%); Loyalty Members table (Customer, Tier, Points Balance, Earned, Redeemed, Last Activity) + points activity feed; Tier Structure (Platinum ≥20,000 → 15% off + priority; Gold 10,000–19,999 → 10% + free add-on; Silver 5,000–9,999 → 5%; Bronze <5,000); Loyalty Program card (Active toggle, ₹1=1 point, 100 pts=₹50 off, 12-month validity); Rewards Catalog (5 rewards with point costs); Loyalty Campaigns ("Double Points Weekend").
- **Alerts (A-018):** green ✓ earned points / red − redeemed points; Active chips.
- **Release:** R2 — show upgrade/locked state in R1. **Acceptance:** points cannot be double-redeemed; refunds reverse eligible points; self-referral policy enforced.

#### P-073 — Birthday & reminders
- [ ] Done
- **Source:** `../../desktop/Customers/SalonStudio Birthday & Reminders Dashboard.png`
- **Elements:** 5 KPIs (12 Birthdays next 30 days, 28 Active Reminders, 18 Due This Week, 6 Overdue red, 94% On-time); Upcoming Birthdays table with gift/WhatsApp/"…" actions; Reminders & Follow-ups sub-tabs All/Due Today/Upcoming/Overdue; Create New Reminder form (Type*, Customer*, Due Date & Time*, Notes); Automated Reminders toggles (Birthday Wishes, Membership Renewal, Package Expiry, No-Show Follow-up, Inactivity); Birthday Campaign banner + Quick Templates.
- **Chips (A-019):** Due Today yellow, Upcoming purple, Overdue red; green on-toggles.
- **Acceptance:** no automated marketing without valid consent; opt-out suppresses future messages (§4.25).

#### P-074 — Services & pricing (service list + detail)
- [ ] Done
- **Source:** `../../desktop/Services/SalonStudio Services & Pricing Dashboard.png`
- **Elements:** Tabs Service List / Categories / Price Management / Add-ons / Service Bundles / Import–Export; category list (All 48, Hair 12, Skin & Beauty 9, Spa & Wellness 6, Nail 5, Men's Grooming 7, Packages 4, Add-ons 5); service table (checkbox, Name, Duration, Price, Status), pagination; detail pane (Basic Details, Pricing & Variations, Staff & Resources, Online Booking, More Settings) with variations (Men's/Women's/Kids haircut) popular stars, media upload (up to 5), settings toggles — allow online booking, show in customer app, require staff assignment, include in membership; Preview/duplicate/trash.
- **Acceptance:** price edits do not alter historical invoices; inactive services cannot be newly booked; branch overrides and effective dates (§4.7).

#### P-075 — Service categories
- [ ] Done
- **Sources:** `../../desktop/Services/SalonStudio Add New Category Modal.png`, `../../desktop/Services/Services Category List.png`
- **Elements:** Category table (Name+thumbnail+description, Services count, Status, Actions); detail pane with Basic Details, Services (15), Online Booking, Display Settings; fields Name*, Code, Description (char counter), Icon/Image (JPG/PNG max 2 MB); 5 setting toggles — show in online booking, show in customer app, require staff assignment, include in memberships, allow in packages; Save/Cancel.
- **Acceptance:** category deactivation prevents new bookings only; existing invoices keep snapshot.

#### P-076 — Add-ons management
- [ ] Done
- **Source:** `../../desktop/Services/SalonStudio Add-ons Management Dashboard.png`
- **Elements:** Add-ons (12) table (Name, Category, Price, Duration, Status); detail tabs Basic Details / Applicable Services / More Settings; fields Name*, Code, Category*, Price*, Duration*, Description; media; settings — show in online booking, show in customer app, mark as popular, allow with multiple services; Add Add-on / Save / Cancel.

#### P-077 — Price management
- [ ] Done
- **Source:** `../../desktop/Services/Services Price Management Dashboard.png`
- **Elements:** Filters + list/grid toggle; service table (Name+ID, Category chip, Duration, Base Price, Status); detail tabs Pricing & Variations / Taxes & Charges / Branch Pricing / More Settings; base price*, duration*, variations with popular stars; **Bulk Price Update** (Update By: Percentage, Change*: 10%, Increase/Decrease radio, Apply); price settings — show in online booking, show in customer app, price includes tax, allow custom price at POS.
- **Acceptance:** deterministic rounding and tax allocation (§7); branch overrides effective-dated.

#### P-078 — Service bundles
- [ ] Done
- **Source:** `../../desktop/Services/SalonStudio Bridal Glow Bundle Dashboard.png`
- **Elements:** Filters All Bundles (8) / Hair / Skin / Bridal / Wellness; bundle table (Name, Category, Services count, Bundle Price, Savings, Status); detail tabs Basic Details / Bundle Services (5) / Pricing & Discounts / More Settings; draggable service rows with durations and individual prices; Total (Individual) ₹6,895, Bundle Price* ₹4,999, Savings ₹1,896 (20%) green chip.
- **Acceptance:** bundle price cannot be bypassed by line-level overrides; commission rules apply per policy.

#### P-079 — Packages & offers (Packages tab)
- [ ] Done
- **Source:** `../../desktop/Packages and Offers/SalonStudio Packages and Offers Dashboard.png`
- **Elements:** 4 KPIs (Packages 12, Offers 8, Sales ₹12,84,500 +18.7%, Redemptions 1,286 +14.2%); tabs Packages (12) / Offers (8); filters + grid/list; package cards with strikethrough original price, discount chip, validity/sessions/sold/redeemed, Active chip + toggle, edit/duplicate/"…".
- **Chips (A-020):** Active green, Draft orange, Inactive off-toggle; red discount chips.
- **Release:** R2. **Acceptance:** concurrent redemptions cannot overspend credits; expiry/refund rules consistent.

#### P-080 — Offers tab
- [ ] Done
- **Source:** `../../desktop/Packages and Offers/SalonStudio Offers Dashboard.png`
- **Elements:** 5 KPIs (Total 8, Active 6, Scheduled 1, Expired 1, Offer Revenue ₹4,86,200 +22.6%); 4 feature promo cards; offers table (Code, Name, Type chip, Discount/Benefit, Validity, Redemptions, Revenue, Status, Actions eye/edit/duplicate/trash).
- **Chips (A-021):** Active green, Scheduled orange, Expired red.
- **Release:** R2.

#### P-081 — Memberships
- [ ] Done
- **Source:** `../../desktop/Memberships/SalonStudio Memberships Dashboard.png`
- **Elements:** 5 KPIs (346 members, 312 active 90.2%, 28 expired 8.1%, ₹9,84,500 revenue, avg ₹3,154); tabs Plans (4) / Members (346) / Transactions; Active Plans Only toggle; plan cards (Classic ₹1,999/3 mo, Premium ₹3,999/6 mo, Elite ₹6,999/12 mo, Student ₹1,499/3 mo) with benefit lists + member counts; members table with Status + Remaining Benefits, view/renew/"…" actions.
- **Chips (A-022):** Active green, Expiring Soon orange, Expired red.
- **Release:** R2. **Acceptance:** package vs. membership identity distinguished from salon user membership (§9).

#### P-082 — Membership members
- [ ] Done
- **Source:** `../../desktop/Memberships/SalonStudio Membership Members Dashboard.png`
- **Elements:** Plan summary banner (Classic Member, Active, ₹1,999/3 Months, green benefit checks, stats 124 total / 118 active / 4 expiring / 2 expired); tabs Members (124) / Transactions / Plan Details; table (Member ID, Name, Phone, Join/Expiry Date, Value, Status, Remaining Benefits, Actions).

---

### 2.7 Staff & attendance

#### P-090 — Staff & Attendance overview
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Staff & Attendance Dashboard.png`
- **Elements:** 9-tab nav (Overview, Staff List, Attendance, Shift & Roster, Roles & Permissions, Commission & Incentives, Performance, Documents); header Add Staff / Bulk Import / Export; 8 KPIs (Total 18, Present 16, On Leave 2, Late 1, Absent 0, Today's Shifts 3, Avg Attendance 94.4% +2.8%); Today's Attendance table; Weekly Shift Schedule grid (D green / E purple / H amber / O red legend); Staff Profile card (Edit / Change Shift / Deactivate); Staff Performance top-3; Attendance Trend chart; Quick Actions (Mark Attendance, Apply Leave, Assign Shift, Set Commission, Upload Document, Manage Role).
- **Acceptance:** deactivation revokes access without deleting historical visits/earnings (§4.8).

#### P-091 — Attendance (daily marking + report)
- [ ] Done
- **Sources:** `../../desktop/Staff And Attendance/SalonStudio Staff Attendance List.png` and `SalonStudio Staff Attendance Dashboard.png` (**visually identical — consolidate into one screen**)
- **Elements:** 5 KPIs (15/18 Present, On Time 13, Late 2, On Leave 1, Absent 2); sub-tabs Daily Attendance / Attendance Report / Leave Requests / Attendance Settings; date picker + All Status/Roles/Shifts filters + search + Mark Attendance + Export; table (checkbox, Staff⇅, Employee ID, Role, Shift⇅, Check In, Check Out, Work Hours, Status, Remarks, Actions) with purple edit pencil; pagination.
- **Chips (A-023):** Present green, Late (12m) amber + orange check-in time, Absent red, On Leave purple.
- **Acceptance:** no duplicate attendance events; manual correction requires approval (§4.9).

#### P-092 — Staff list
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Staff List & Attendance Dashboard.png`
- **Elements:** table (checkbox, Staff⇅, Employee ID, Role, Shift⇅, Joining Date, Status, Commission, Actions edit/view/red-delete); filters status/role/shift + search; pagination. Header Add Staff/Bulk Import/Export.
- **Acceptance:** destructive deactivate/delete uses G-05 confirmation with consequence text.

#### P-093 — Staff performance
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Staff Performance Dashboard.png`
- **Elements:** 4 KPIs (Revenue ₹7,84,500 +14.2%, Services 2,460 +11.6%, Packages 124 +18.1%, Avg Score 87.4/100 +5.9%); Performance Trend dual-line chart; Revenue by Service Category doughnut; Top Performers medal list; table with Staff Performance / Service-wise Performance tabs, columns Staff, Role, Revenue⇅, Services⇅, Packages⇅, Avg Ticket, Performance Score progress bars, Target, Achievement chips, Rating, Actions.
- **Acceptance:** performance derived from posted records; scoped by branch/role.

#### P-094 — Roles & permissions
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Roles and Permissions Dashboard.png`
- **Elements:** Roles (6) list (Stylist, Colourist, Therapist, Barber, Receptionist, Manager) with counts + kebab; detail pane with Active Role toggle, Duplicate/Edit; inner tabs Permissions / Role Details / Assigned Staff; Module Permissions table with View/Create/Edit/Delete checkboxes per module and "Select Access" preset (Custom); Reset to Default / Cancel / Save Permissions.
- **Acceptance:** server enforces action-level permission, branch scope and entitlement (§3, §4.14); permission change history audited.

#### P-095 — Shift & roster
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/Salon Shift and Weekly Staff Roster Dashboard.png`
- **Elements:** 4 KPIs (Total Shifts 3, Assigned Staff 18, Roster Coverage 100%, Unassigned Slots 0 warning); Shift Management (Morning 9–5, Evening 2–10, Full Day 9–6) with Active chips/edit/kebab; Shift Rules (Break 60 min, Grace 10 min in/out, Overtime after 9 h, Auto Assign toggle); weekly roster grid Day/Week/Month with colored M/E/F/Off chips, Auto Generate + Export.
- **Acceptance:** shifts/breaks/leave/holidays feed appointment availability (§4.4); buffers applied.

#### P-096 — Staff documents
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Staff Documents Dashboard.png`
- **Elements:** 4 KPIs (Total 248, Active 232, Expiring Soon 12 amber, Expired 4 red); Folders list (All, Staff Documents, ID Proofs, Contracts, Certificates, Policies, Licenses, Compliance, Others) + "+ New Folder"; All Documents table (Name⇅, Category, Related To, Upload Date, Expiry Date, Status, Actions view/download/more) with file-type badges (PDF red, DOC blue, XLS green); search/category filter/grid-list toggle; Upload Document.
- **Acceptance:** signed short-lived attachment URLs; MIME/size validation; malware scanning where available (§12); no sensitive content in logs.

#### P-097 — Commission & incentives
- [ ] Done
- **Source:** `../../desktop/Staff And Attendance/SalonStudio Commission & Incentives Dashboard.png`
- **Elements:** 4 KPIs (Total Commission ₹1,28,450 +12.6%, Incentives ₹24,500 +8.4%, Payout ₹1,52,950, Avg Earning ₹8,497 +10.2%); Commission Plan Configurations (Service/Product/Package Commission, Incentive Plan) with Active chips; Service Commission Rules (type, apply-to, rate 10%, Tiered Commission table ≤1,000=10%, 1,001–3,000=12%, >3,000=15%); Commission Split doughnut; Earnings table with Staff Earnings / Plan Performance / Payout History tabs; Incentive Targets progress bar; Recent Activity.
- **Acceptance:** commission uses saved rule and eligible base; reversal traceable; no duplicate commission events; never recalculate historical earnings (§6).

---

### 2.8 Expenses & payments

#### P-100 — Expenses (main tab)
- [ ] Done
- **Source:** `../../desktop/Expenses & Payments/SalonStudio Expenses & Payments Dashboard.png`
- **Elements:** 4 KPIs (Total Expenses ₹4,62,750, Total Payments ₹3,29,600, Pending Payments ₹1,33,150/8 Bills amber, Expense Trend ↓12.5% green); tabs Expenses / Payments / Bills–Payables / Expense Categories; filters category/payment status/location/date + search + grid/list; table (checkbox, Expense No↓, Date, Category, Vendor, Description, Amount, Payment Status, Payment Mode, Actions view/edit/more).
- **Chips (A-024):** Paid green, Pending amber, color-coded category chips.
- **Acceptance:** cash expenses link to register movements once; invalid amounts rejected; edits audited (§4.10).

#### P-101 — Expense categories
- [ ] Done
- **Source:** `../../desktop/Expenses & Payments/SalonStudio Expense Categories Dashboard.png`
- **Elements:** KPIs incl. red **Overdue Bills ₹74,200 / 3 Bills**; table (#, Category Name↑, Description, Default Tax %, Status inline Active toggle, Created On, Actions); search + grid/list; Add Category.
- **Alert (A-025):** red Overdue Bills KPI.

#### P-102 — Bills / payables
- [ ] Done
- **Source:** `../../desktop/Expenses & Payments/SalonStudio Bills and Payables Dashboard.png`
- **Elements:** filters supplier/bill status/payment status/date + search; table (Bill No↓, Bill Date, Due Date, Supplier, Category, Bill Amount, Paid Amount, Balance, Status, Payment Status, Actions); non-zero balances highlighted.
- **Chips (A-026):** Pending amber, Unpaid orange, Paid green; red Overdue KPI.
- **Acceptance:** partial receipt/update only received stock (R2 §4.20); duplicate receipt prevented.

#### P-103 — Payments
- [ ] Done
- **Source:** `../../desktop/Expenses & Payments/SalonStudio Payments Dashboard.png`
- **Elements:** filters vendor/mode/status/date + search; table (Payment No↓, Date, Vendor, Bill/Reference No as purple link, Mode, Amount, Status, Remarks, Actions); Add Payment.
- **Note:** payment recording distinct from payment processing (§1 scope boundary).

### 2.9 Inventory (R2 — lock in R1)

#### P-110 — Inventory products
- [ ] Done
- **Source:** `../../desktop/Inventory/SalonStudio Inventory Dashboard.png`
- **Elements:** Header Stock Alert (3), Reports, Export, "+ Add Inventory Item"; 5 KPIs (Total Products 428, Stock Value ₹8,94,250, Low Stock 12 orange, Out of Stock 3 red, Expiring Soon 7 orange); tabs Products / Stock Movement / Purchase Orders / Suppliers / Adjustments; filters category/brand/status + SKU/barcode search + grid/list; table (checkbox, Product Name⇅, SKU/Barcode, Category, Brand, Current Stock, Unit, Reorder Level, Status, Stock Value, Actions eye/edit/⋯).
- **Chips (A-027):** In Stock green, Low Stock orange, Out of Stock red + red numeric quantities; "Stock Alert (3)" header.
- **Acceptance:** every quantity change has a stock movement (§4.19); negative stock policy enforced.

#### P-111 — Inventory adjustments
- [ ] Done
- **Source:** `../../desktop/Inventory/SalonStudio Inventory Adjustments Dashboard.png`
- **Elements:** Export + "+ Add Adjustment"; 4 KPIs (Total 24, Stock In 8 green, Stock Out 12 red, Correction 4 orange); filters type/reason/location/date + search; table (Adjustment No↓, Date & Time, Type, Reason, Location, Items, Qty Change, Value, Remarks, Created By, Actions).
- **Chips:** Stock In green / Stock Out red / Correction purple; signed quantities colored.

#### P-112 — Stock movement
- [ ] Done
- **Source:** `../../desktop/Inventory/SalonStudio Stock Movement Dashboard.png`
- **Elements:** 5 KPIs (Total Movements 1,246, Stock In 732, Stock Out 466, Adjustments 32, Net Change +266); filters type/category/date + search; table (Date & Time↓, Reference No., Product, SKU, Movement Type, Quantity, Balance After, Remarks, User, Actions eye/⋯ only — movements are append-only).
- **Acceptance:** ledger is immutable; no edit action (matches spec append-only requirements).

#### P-113 — Suppliers
- [ ] Done
- **Source:** `../../desktop/Inventory/SalonStudio Suppliers Dashboard.png`
- **Elements:** Import + "+ Add Supplier"; 4 KPIs (Total 36, Active 32, Pending Orders 8 orange, Overdue Orders 3 red); filters status/type/location + GSTIN search; table (Supplier Name⇅, Type, Contact, Phone, Email, GSTIN, Location, Status, Actions).
- **Chips (A-028):** Active green dot, On Hold orange dot; red Overdue Orders KPI.

#### P-114 — Purchase orders
- [ ] Done
- **Source:** `../../desktop/Inventory/SalonStudio Purchase Orders Dashboard.png`
- **Elements:** Reports + Export + "+ Create Purchase Order"; 5 KPIs (Total 128, PO Value ₹8,94,250, Pending 18, Completed 102, Cancelled 8); filters status/supplier/date + search; table (PO No↓, Date, Supplier, Items, Amount, Status, Expected Delivery, Received progress, Actions).
- **Chips (A-029):** Pending orange, Partially Received blue, Completed green, Cancelled red.
- **Acceptance:** partial receipts update only received stock; duplicate receipt prevented (§4.20).

---

### 2.10 Marketing & communication (R2/R3 — lock until released)

#### P-120 — Marketing overview
- [ ] Done
- **Source:** `../../desktop/Marketing Dashboard/SalonStudio Marketing Dashboard.png`
- **Elements:** 9 tabs (Overview, Campaigns, Communications, Templates, Promotions & Offers, Loyalty & Rewards, Automation, Analytics); 6 KPIs (Messages Sent 24,680 +18.4%, Reached 6,928 +15.7%, Response 1,486 +22.9%, Bookings 412 +26.7%, Revenue ₹1,84,600 +28.3%, Conversion 5.9% +0.9pp); Campaign Performance Trend combo chart; Channel Performance doughnut; Customer Segments; Active Campaigns; Message Templates; Quick Actions; Recent Communications; Automation toggles.
- **Chips (A-030):** green ▲ growth chips; green Active/Sent chips.

#### P-121 — Campaigns
- [ ] Done
- **Source:** `../../desktop/Marketing Dashboard/SalonStudio Campaigns Dashboard.png`
- **Elements:** Templates / Reports / Export / "+ Create Campaign"; 8 KPIs; campaign table (Name, Channel, Audience, Schedule, Response, Bookings, Revenue, Status, Actions) + Campaign Performance doughnut + Top Performing Campaigns.
- **Chips (A-031):** Active green, Scheduled purple/orange; green ▲ trends.
- **Acceptance:** opt-outs honored at send time; campaign retries do not duplicate sends (§4.28).

#### P-122 — Communications
- [ ] Done
- **Source:** `../../desktop/Marketing Dashboard/SalonStudio Communications Dashboard.png`
- **Elements:** "+ Send Communication"; 7 KPIs (Total 24,680, Delivered 23,926/97%, Pending 312, **Failed 442 red ▲**, Unique Recipients 6,928, Bookings 412, Revenue ₹1,84,600); Communication Trend stacked bar; Messages by Channel doughnut; Communication Health (all Connected); Recent Communications table with channel filter chips; Quick Actions.
- **Chips (A-032):** red ▲ on Failed; green Connected/Delivered.

#### P-123 — Message templates
- [ ] Done
- **Source:** `../../desktop/Marketing Dashboard/SalonStudio Marketing Templates Dashboard.png`
- **Elements:** "+ Create Template"; 6 KPIs; left Template Categories list; middle templates table (Name, Category, Channel, Message Preview with `{{variables}}`, Usage, Status, Actions edit/copy/⋯); right phone Template Preview + Send Test + Edit Template.
- **Acceptance:** approved templates only; no automated marketing without valid consent (§4.25).

---

### 2.11 Spec-only screens (no design image — must still be built)

These appear in spec §5 and are required for their release. No `../../desktop/` image exists, so produce new designs following G-01/G-02.

| Done | ID | Screen | Release | Roles | Spec | Key content and acceptance |
|:---:|---|---|---|---|---|---|
| [ ] | P-130 | Landing / pricing | R1 | Public | §5 | Product benefits, demo, plans (Starter ₹299 / Professional ₹599 / Business ₹999), FAQs, trial CTA, privacy/terms. R2/R3 features must not be sold as available. |
| [ ] | P-131 | Password reset / verification | R1 | All | §4.1 | Email/phone verification, reset request, token entry, new password; expired/reset tokens fail. |
| [ ] | P-132 | Live Salon | R1 | Owner, Manager, Receptionist | §4.5 | Waiting / In Service / Ready to Bill / Completed columns; check-in, guest token, waiting/estimated time, priority with reason, staff assignment, start/pause/complete, additional services, chair/staff status, abandoned visit. One visit links booking and invoice; repeated checkout cannot duplicate billing. |
| [ ] | P-133 | Payment dialog | R1 | Owner, Manager, Receptionist | §4.3 | Tender rows, remaining due, reference, verification status, confirm; split tender, partial payment, dues; cash recorded by authorized operator; UPI never inferred from screenshot/callback. |
| [ ] | P-134 | Invoice detail | R1 | Owner, Manager, Receptionist | §4.12 | Immutable line items (snapshots), payment timeline, print/reprint marking, authorized void/refund request; no hard deletion. |
| [ ] | P-135 | Cash register | R1 | Owner, Manager (approval), Receptionist | §4.11 | Open shift with float, cash sales/refunds, pay-in/out, expenses, counted cash, expected cash, discrepancy reason, close, owner approval, reopen only via controlled adjustment; expected = opening + inflows − outflows. |
| [ ] | P-136 | Settings | R1 | Owner | §5 | Salon/branch, hours, tax, receipts, users, roles, devices, language (English/Hindi), timezone, business-day cutoff. |
| [ ] | P-137 | Subscription | R1 | Owner, Super Admin | §4.16 | Current plan, usage, renewal date/amount/taxes, upgrade/cancel, invoices, payment status, read-only/export notice after expiry. |
| [ ] | P-138 | Offline sync center | R1 | Owner, Receptionist | §4.15, §11 | Device status, registered devices, queued items, conflict details, retry, support, last sync, lease expiry; provisional receipts clearly labelled. |
| [ ] | P-139 | Staff mobile | R1 | Staff | §5 | My Day, clock in/out, assigned visit, own earnings; no access to other staff's data or financial reports. |
| [ ] | P-140 | Public booking | R2 | Customer (public) | §4.23 | Salon-branded URL, services, staff preference, availability, contact verification, confirmation, reschedule/cancel policy, optional deposit, spam protection; server rechecks availability; no private CRM data. |
| [ ] | P-141 | Customer account | R3 | Customer | §4.29 | Responsive account/PWA, bookings, receipts, packages, loyalty, preferences, feedback, privacy requests, notification settings; access only own verified data. |
| [ ] | P-142 | Admin overview | R1 | Super Admin | §4.17 | Active salons, trials, MRR, churn, health, support, feature flags; no default tenant data access. |
| [ ] | P-143 | Admin detail | R1 | Super Admin | §4.17 | Salon metadata, plan, flags, audited time-limited support access with purpose and revocation. |
| [ ] | P-144 | Admin plans / support / audit | R1 | Super Admin | §4.17 | Versioned plan editor, support tickets, audit log viewer, maintenance; all privileged actions audited. |

---

## 3. Modal / dialog inventory (complete)

Every modal uses G-05 (accessible dialog, focus trap, Escape close, labelled title, 44 px targets, no background scroll). Steps listed are the wizard rails visible in the designs.

| Done | ID | Modal | Source / page | Steps / content | Submit actions |
|:---:|---|---|---|---|---|
| [ ] | M-001 | New Invoice | Billings → Invoices | Customer, Invoice Details (No*/Date*/Staff*/Type), items table, Invoice Summary, Notes, Payment Method*, send Email/WhatsApp | Cancel / Create Invoice |
| [ ] | M-002 | Add Availability | Online Booking → Availability | 1 Availability Details, 2 Working Hours, 3 Breaks, 4 Repeat & Confirm; green preview banner | Cancel / Save Availability |
| [ ] | M-003 | Add New Booking | Online Booking → Bookings | 1 Booking Details, 2 Services & Add-ons, 3 Customer Information, 4 Payment & Confirm; Booking Summary; recurring toggle | Cancel / Save as Draft / Confirm Booking |
| [ ] | M-004 | Add Rule Set | Online Booking → Booking Rules | 8 steps: Basic, Booking Window, Slot & Duration, Payment, Cancellation & Reschedule, Capacity & Limits, Customer Rules, Review & Create; template cards | Cancel / Next: Booking Window |
| [ ] | M-005 | Add Integration | Online Booking → Integrations | 5 steps: Select Integration, Connection Setup, Sync Settings, Mapping & Options, Test & Finish; tool cards + info panel | Cancel / Next: Connection Setup |
| [ ] | M-010 | Add New Customer | Customers → CRM | Basic Details, Address & Contact, Preferences, Membership, Notes; photo upload; ID locked | Cancel / Save Customer |
| [ ] | M-011 | Add New Service | Services → Service List | Basic Details, Pricing & Variations, Staff Assignment, Online Booking, Media & SEO, More Settings | Cancel / Save Service |
| [ ] | M-012 | Add New Category | Services → Categories | Name*, Code, Description, image upload, 5 category setting toggles | Cancel / + Add Category |
| [ ] | M-013 | Create Package | Packages & Offers | 1 Package Details, 2 Add Services, 3 Pricing & Validity, 4 Additional Settings; package type cards | Cancel / Save as Draft / Next |
| [ ] | M-014 | Create Offer | Packages & Offers | 1 Offer Details, 2 Offer Benefits, 3 Validity & Targeting, 4 Display Settings | Cancel / Save as Draft / Create Offer |
| [ ] | M-015 | Create New Service Bundle | Services → Bundles | Basic Details, Services, Pricing & Discounts, Validity & Rules, Media & Display, More Settings; savings chip | Cancel / Create Bundle |
| [ ] | M-020 | Add New Staff | Staff & Attendance | 1 Basic Details, 2 Role & Permissions, 3 Services, 4 Shift & Schedule, 5 Commission & Incentives, 6 Employment Details | Cancel / Next |
| [ ] | M-030 | Add Expense Category | Expenses → Categories | Name*, Description, Default Tax %, Category Type*, Status toggle | Cancel / Add Category |
| [ ] | M-031 | Add Expense | Expenses | 1 Expense Details, 2 Payment Details, 3 Attachments; tax inclusive/exclusive; dropzone PDF/JPG/PNG ≤10 MB | Cancel / Save as Draft / Add Expense |
| [ ] | M-032 | Add Bill | Expenses → Bills | 1 Bill Details, 2 Add Items / Expenses, 3 Payment & Other Info; line items, charges, Bill Summary, attachment | Cancel / Save as Draft / Add Bill |
| [ ] | M-033 | Add Payment | Expenses → Payments | 1 Payment Details, 2 Amount & Allocation, 3 Attachments; bill allocation grid, green "Balance ₹0.00" validation | Cancel / Save as Draft / Add Payment |
| [ ] | M-040 | Add Inventory Item | Inventory → Products | 1 Product Details, 2 Pricing & Stock, 3 Inventory Settings, 4 Additional Info; barcode scan, image upload | Cancel / Save as Draft / Add Item |
| [ ] | M-041 | Add Inventory Adjustment | Inventory → Adjustments | 1 Adjustment Details, 2 Select Items, 3 Remarks & Files; signed quantities, summary recalculation | Cancel / Save as Draft / Add Adjustment |
| [ ] | M-042 | Add Stock Movement | Inventory → Stock Movement | 1 Movement Details, 2 Item & Quantity, 3 Reference & Notes; live new-stock strip | Cancel / Save as Draft / Add Movement |
| [ ] | M-043 | Add Supplier | Inventory → Suppliers | 1 Basic Details, 2 Contact & Address, 3 Business & Terms, 4 Additional Info; "Same as Billing Address" disables shipping | Cancel / Save as Draft / Add Supplier |
| [ ] | M-044 | Create Purchase Order | Inventory → Purchase Orders | 1 PO Details, 2 Add Items, 3 Terms & Delivery, 4 Review & Create; supplier card, totals | Cancel / Save as Draft / Create PO |
| [ ] | M-045 | Create Campaign | Marketing → Campaigns | 1 Campaign Details, 2 Audience & Targeting, 3 Message Content, 4 Schedule & Delivery, 5 Review & Launch; type tiles, channel checkboxes | Cancel / Next |
| [ ] | M-046 | Send Communication (WhatsApp composer) | Marketing → Communications | 1 Compose Message, 2 Select Audience, 3 Schedule & Settings, 4 Review & Send; live phone preview, personalize, quick buttons | Save as Draft / Cancel / Next |
| [ ] | M-047 | Create Message Template | Marketing → Templates | 1 Basic Details, 2 Compose Message, 3 Media & Variables, 4 Preview & Save; variable chips, Send Test | Cancel / Save as Draft / Save Template |
| [ ] | M-050 | Payment dialog | Billing → POS (spec-only) | Tender rows, remaining due, reference, verification status; split/partial | Confirm (idempotent) |
| [ ] | M-051 | Refund approval | Billing → Refunds | Original invoice/payment, amount, reason, cumulative cap check | Request / Approve |
| [ ] | M-052 | Void confirmation | Invoice detail | Consequence text, reason; no deletion | Confirm Void |
| [ ] | M-053 | Discount override approval | POS / Invoices | Override amount, policy check, approver | Confirm Override |
| [ ] | M-054 | Register close confirmation | Cash register | Opening, inflows, outflows, counted, discrepancy reason | Approve & Close |
| [ ] | M-055 | Customer merge | CRM | Duplicate review, preserved history, audit note | Confirm Merge |
| [ ] | M-056 | Consent management | Customer profile | Purpose-specific consent, withdrawal, marketing separate from billing | Save Consent |
| [ ] | M-057 | Device registration | Offline sync center | Device name, trusted status, lease warning | Register / Revoke |
| [ ] | M-058 | Conflict resolution | Offline sync center | Original captured facts vs server version, choose action | Resolve |
| [ ] | M-059 | Subscription change | Subscription | Upgrade / scheduled downgrade, proration, consequences | Confirm Change |
| [ ] | M-060 | Support access grant | Admin detail | Purpose, time limit, scope, audit, revoke | Grant / Revoke |

---

## 4. Alert / banner / toast / chip inventory (complete)

| Done | ID | Signal | Where | Type | Behavior |
|:---:|---|---|---|---|---|
| [ ] | A-001 | "You can customize everything later" | Onboarding step 2 | Info banner | Non-blocking lavender info |
| [ ] | A-002 | "Salon Created Successfully! 🎉" | Onboarding success | Success state | Only after server commit |
| [ ] | A-003 | Salon Open / Live + notification dot + growth deltas | Dashboard | Status chips | Color + text, never color alone |
| [ ] | A-004 | Current-time line (02:15 PM) | Appointment calendar | Indicator | Uses real clock, half-open intervals |
| [ ] | A-005 | Confirmed / Pending / Completed / Cancelled | Appointments | Status chips | Green / amber / blue / red |
| [ ] | A-006 | No-Show / Cancellation + rate trends | No-show dashboard | Status chips | Rose / amber; red ▲ unfavorable |
| [ ] | A-007 | High / Medium / Low priority | Waiting list | Priority chips | Red / amber / green + text |
| [ ] | A-008 | "Offer Applied: GOLD10 — 10% off on services" | POS | Success banner | Dismissible X |
| [ ] | A-009 | Paid / Pending / Refunded | Invoices | Status chips | Green / amber / red |
| [ ] | A-010 | Payment / Refund / Adjustment + Success/Pending | Payment history | Type + status chips | Purple/red/purple; green/orange |
| [ ] | A-011 | Completed / Pending refunds | Refunds | Status chips | Green / orange; negative amounts green |
| [ ] | A-012 | Red ▲ Total Discounts +6.8% | Sales report | Trend chip | Unfavorable red |
| [ ] | A-013 | Red X + red ▲ Cancelled KPI | Appointment analytics | Warning chip | Unfavorable |
| [ ] | A-014 | Low Stock 24 / Expiring Soon 17 red warning icons | Inventory report | Warning KPI | Red triangle + red ▲ |
| [ ] | A-015 | Confirmed / Pending / Completed / Cancelled + Paid Online | Bookings | Status chips | Standard vocabulary |
| [ ] | A-016 | Connected / Needs Action / Disabled / Break / Available / Closed (Holiday) | Online booking | Status chips | Green / orange / purple / purple / green / red |
| [ ] | A-017 | Active / Inactive + Gold/Platinum/Silver | Customer CRM | Status/tier chips | Green / red + tier badges |
| [ ] | A-018 | Earned + / Redeemed − points | Loyalty | Value chips | Green / red |
| [ ] | A-019 | Due Today / Upcoming / Overdue | Birthday & reminders | Status chips | Yellow / purple / red |
| [ ] | A-020 | Active / Draft / Inactive | Packages | Status chips | Green / orange / off-toggle |
| [ ] | A-021 | Active / Scheduled / Expired | Offers | Status chips | Green / orange / red |
| [ ] | A-022 | Active / Expiring Soon / Expired | Memberships | Status chips | Green / orange / red |
| [ ] | A-023 | Present / Late / Absent / On Leave | Attendance | Status chips | Green / amber / red / purple |
| [ ] | A-024 | Paid / Pending + category chips | Expenses | Status chips | Green / amber |
| [ ] | A-025 | Overdue Bills ₹74,200 / 3 Bills | Expenses & categories | Warning KPI | Red |
| [ ] | A-026 | Paid / Pending status + Unpaid | Bills / payables | Status chips | Green / amber / orange |
| [ ] | A-027 | In Stock / Low Stock / Out of Stock + Stock Alert (3) | Inventory | Status chips | Green / orange / red |
| [ ] | A-028 | Stock In / Stock Out / Adjustment | Stock movement | Type chips | Green / red / orange |
| [ ] | A-029 | Pending / Partially Received / Completed / Cancelled | Purchase orders | Status chips | Orange / blue / green / red |
| [ ] | A-030 | Green ▲ growth + Active / Sent | Marketing overview | Trend/status chips | Favorable green |
| [ ] | A-031 | Active / Scheduled | Campaigns | Status chips | Green / purple |
| [ ] | A-032 | Red ▲ Failed 442 + Connected / Delivered | Communications | Status chips | Red unfavorable / green |
| [ ] | A-033 | Active / Inactive | Templates | Status chips | Green / gray |
| [ ] | A-034 | Green "Balance: ₹0.00" full-allocation check | Add Payment | Validation cue | Positive validation |
| [ ] | A-035 | Offline banner + last sync + queued count | Global (G-04) | Warning banner | Stale data explicitly marked |
| [ ] | A-036 | Sync conflict review | Offline sync center | Alert | No silent overwrite |
| [ ] | A-037 | Session expired / revoked device | Global | Error alert | Re-auth required |
| [ ] | A-038 | Subscription read-only / export access | Subscription, global | Warning banner | After grace period |
| [ ] | A-039 | Unauthorized state | Every screen (G-04) | Error state | Scoped 404 / 403 |
| [ ] | A-040 | Retryable error + inline field validation | Every form/list (G-03) | Error | Retry action + fieldErrors |

---

## 5. Reusable UI component inventory (complete)

Build these once in `frontend/src/components/ui/` (shadcn/ui + Tailwind tokens) and compose everywhere:

- [ ] `AppShell` (sidebar + topbar + responsive nav) — G-01
- [ ] `SidebarNavItem` / `ExpandableNavGroup` / `PlanCard`
- [ ] `Topbar` (salon selector, global search, date picker, status pill, notifications, help, profile)
- [ ] `Breadcrumbs`
- [ ] `PageHeader` (title, subtitle, primary/secondary actions)
- [ ] `TabBar` with count badges + sub-tab nav
- [ ] `FilterBar` (search, dropdowns, date-range, saved ranges)
- [ ] `DataTable` (checkbox select-all, sortable headers, column visibility, row actions, "Showing X–Y of Z", rows-per-page)
- [ ] `StatusChip` / `TypeChip` / `PriorityChip` (icon + text + color)
- [ ] `TrendChip` (▲/▼ green/red with context-aware favorability)
- [ ] `KpiCard` (icon, label, value, delta, sub-label)
- [ ] `ChartCard` wrapper + `AreaTrendChart`, `LineChart`, `DonutChart`, `ComboBarLineChart` (dual axis), `HorizontalBarChart`, `StackedBarChart`, `ProgressBar`
- [ ] `MasterDetailLayout` (list + detail pane / drawer)
- [ ] `DetailDrawer` (appointment, booking, customer summary)
- [ ] `Dialog` primitives (G-05) + `WizardRail` (numbered steps + active/completed states)
- [ ] `FormField` (icon-led input, required `*`, inline validation, char counter)
- [ ] `Select` / `MultiSelect` / `Combobox` (with avatar thumbnails)
- [ ] `DatePicker` / `DateTimePicker` / `TimeRangePicker`
- [ ] `Toggle` / `RadioCardGroup` / `CheckboxGroup` / `SegmentedControl`
- [ ] `QuantityStepper` / `SignedNumberInput`
- [ ] `Avatar` (initials/photo) / `AvatarGroup` / `TierBadge` (Gold/Platinum/Silver)
- [ ] `FileDropzone` (PDF/JPG/PNG, max size hint, attached-file chip with remove)
- [ ] `ImageUploader` (up to N images, thumbnail grid)
- [ ] `EmptyState` / `LoadingSkeleton` / `ErrorState` / `UnauthorizedState` (G-04)
- [ ] `OfflineBanner` / `SyncStatusIndicator` / `StaleDataNotice` (G-08)
- [ ] `Alert` / `Toast` / `InfoBanner` / `SuccessBanner` / `WarningBanner` (G-06)
- [ ] `FinancialSummaryCard` (subtotal/discount/tax/total, tabular numerals, ₹ formatting)
- [ ] `PaymentMethodTiles` (Cash/Card/UPI/Wallet/Split/Other)
- [ ] `CalendarGrid` (staff/resource columns, 30-min rows, appointment blocks, current-time line, availability cells, break/off hatches)
- [ ] `PosWorkspace` (catalog / cart / customer-payment three columns)
- [ ] `PlanCard` / `OfferCard` / `MembershipPlanCard` (actions, chips, toggle)
- [ ] `QrCode` + copy/share actions
- [ ] `PhonePreview` (booking page / WhatsApp / template preview)
- [ ] `IconActionMenu` (view/edit/copy/duplicate/delete/more) + `ConfirmDialog` (G-05)
- [ ] `ShortcutsDialog` (G-10) / `HelpTooltip` (ⓘ)
- [ ] `ReceiptTemplate` (58/80 mm thermal + A4 + reprint mark) — G-11
- [ ] `Money` formatter (integer paise, Indian grouping, tabular-nums)
- [ ] `LocalizedText` (English/Hindi translation keys, no truncation)

---

## 6. Traceability matrix — all 89 design images

| # | Image (`../../desktop/`) | Task |
|---|---|---|
| 1 | Appointments/No-Show and Cancellation Dashboard – SalonStudio.png | P-012 |
| 2 | Appointments/SalonStudio Appointments Dashboard.png | P-010 |
| 3 | Appointments/SalonStudio Appointments List Dashboard.png | P-011 |
| 4 | Appointments/SalonStudio Purple Dashboard Overview.png | P-006 |
| 5 | Appointments/SalonStudio Waiting List Dashboard.png | P-013 |
| 6 | Billings/New Invoice Creation Dashboard.png | M-001 |
| 7 | Billings/SalonStudio Billing Dashboard in Purple Theme.png | P-020 |
| 8 | Billings/SalonStudio Invoices Dashboard in Pune.png | P-021 |
| 9 | Billings/SalonStudio Payment History Dashboard.png | P-022 |
| 10 | Billings/SalonStudio Refunds & Adjustments Dashboard.png | P-023 |
| 11 | Customers/Add New Customer Profile Modal.png | M-010 / P-070 |
| 12 | Customers/SalonStudio Birthday & Reminders Dashboard.png | P-073 |
| 13 | Customers/SalonStudio Customer CRM Dashboard.png | P-070 |
| 14 | Customers/SalonStudio Customer Segments Dashboard.png | P-071 |
| 15 | Customers/SalonStudio Loyalty & Rewards Dashboard.png | P-072 |
| 16 | Dashboard/SalonStudio Salon Operations Dashboard.png | P-006 |
| 17 | Expenses & Payments/Add Expense Category Modal.png | M-030 |
| 18 | Expenses & Payments/Add Expense Modal for SalonStudio.png | M-031 |
| 19 | Expenses & Payments/SalonStudio Add Bill Interface.png | M-032 |
| 20 | Expenses & Payments/SalonStudio Add Payment Interface.png | M-033 |
| 21 | Expenses & Payments/SalonStudio Bills and Payables Dashboard.png | P-102 |
| 22 | Expenses & Payments/SalonStudio Expense Categories Dashboard.png | P-101 |
| 23 | Expenses & Payments/SalonStudio Expenses & Payments Dashboard.png | P-100 |
| 24 | Expenses & Payments/SalonStudio Payments Dashboard.png | P-103 |
| 25 | Inventory/Add Supplier Form Modal – SalonStudio.png | M-043 |
| 26 | Inventory/SalonStudio Inventory Adjustment Modal.png | M-041 |
| 27 | Inventory/SalonStudio Inventory Adjustments Dashboard.png | P-111 |
| 28 | Inventory/SalonStudio Inventory Dashboard.png | P-110 |
| 29 | Inventory/SalonStudio Inventory Item Modal.png | M-040 |
| 30 | Inventory/SalonStudio Purchase Order Creation Modal.png | M-044 |
| 31 | Inventory/SalonStudio Purchase Orders Dashboard.png | P-114 |
| 32 | Inventory/SalonStudio Stock Movement Dashboard.png | P-112 |
| 33 | Inventory/SalonStudio Stock Movement Modal.png | M-042 |
| 34 | Inventory/SalonStudio Suppliers Dashboard.png | P-113 |
| 35 | Login & Registration/SalonStudio SaaS Login in a Modern Salon.png | P-001 |
| 36 | Login & Registration/SalonStudio SaaS Signup Dashboard-2.png | P-002 |
| 37 | Marketing Dashboard/SalonStudio Campaigns Dashboard.png | P-121 |
| 38 | Marketing Dashboard/SalonStudio Communications Dashboard.png | P-122 |
| 39 | Marketing Dashboard/SalonStudio Create Campaign Modal.png | M-045 |
| 40 | Marketing Dashboard/SalonStudio Marketing Dashboard.png | P-120 |
| 41 | Marketing Dashboard/SalonStudio Marketing Templates Dashboard.png | P-123 |
| 42 | Marketing Dashboard/SalonStudio Message Template Builder.png | M-047 |
| 43 | Marketing Dashboard/SalonStudio WhatsApp Communication Composer.png | M-046 |
| 44 | Memberships/SalonStudio Membership Members Dashboard.png | P-082 |
| 45 | Memberships/SalonStudio Memberships Dashboard.png | P-081 |
| 46 | Onboarding/SalonStudio Business Setup Dashboard.png | P-004 |
| 47 | Onboarding/SalonStudio Onboarding Dashboard.png | P-003 |
| 48 | Onboarding/SalonStudio Onboarding Success Dashboard.png | P-005 |
| 49 | Online Booking /Add Availability Modal in SalonStudio.png | M-002 |
| 50 | Online Booking /SalonStudio Add New Booking Modal.png | M-003 |
| 51 | Online Booking /SalonStudio Availability Calendar Dashboard.png | P-053 |
| 52 | Online Booking /SalonStudio Booking Calendar Dashboard.png | P-051 |
| 53 | Online Booking /SalonStudio Booking Dashboard Overview.png | P-052 |
| 54 | Online Booking /SalonStudio Booking Rules Setup.png | M-004 |
| 55 | Online Booking /SalonStudio Integration Dashboard.png | P-057 |
| 56 | Online Booking /SalonStudio Integration Selection Modal.png | M-005 |
| 57 | Online Booking /SalonStudio Online Booking Dashboard.png | P-050 |
| 58 | Online Booking /SalonStudio Online Booking Rules Dashboard.png | P-055 |
| 59 | Online Booking /SalonStudio Online Booking Settings Dashboard.png | P-056 |
| 60 | Online Booking /SalonStudio Services for Booking Dashboard.png | P-054 |
| 61 | Packages and Offers/Create Offer Modal in SalonStudio.png | M-014 |
| 62 | Packages and Offers/SalonStudio Create Package Interface.png | M-013 |
| 63 | Packages and Offers/SalonStudio Offers Dashboard.png | P-080 |
| 64 | Packages and Offers/SalonStudio Packages and Offers Dashboard.png | P-079 |
| 65 | Reports & Analytics/SalonStudio Appointment Analytics Dashboard.png | P-043 |
| 66 | Reports & Analytics/SalonStudio Customer Analytics Dashboard.png | P-044 |
| 67 | Reports & Analytics/SalonStudio Expenses Report Dashboard.png | P-042 |
| 68 | Reports & Analytics/SalonStudio Inventory Reports Dashboard.png | P-046 |
| 69 | Reports & Analytics/SalonStudio Reports & Analytics Dashboard.png | P-040 |
| 70 | Reports & Analytics/SalonStudio Sales Reports Dashboard.png | P-041 |
| 71 | Reports & Analytics/SalonStudio Staff Reports Dashboard.png | P-045 |
| 72 | Services/Create New Bridal Glow Bundle.png | M-015 |
| 73 | Services/SalonStudio Add New Category Modal.png | M-012 |
| 74 | Services/SalonStudio Add-ons Management Dashboard.png | P-076 |
| 75 | Services/SalonStudio Bridal Glow Bundle Dashboard.png | P-078 |
| 76 | Services/SalonStudio New Service Form.png | M-011 |
| 77 | Services/SalonStudio Services & Pricing Dashboard.png | P-074 |
| 78 | Services/Services Category List.png | P-075 |
| 79 | Services/Services Price Management Dashboard.png | P-077 |
| 80 | Staff And Attendance/Salon Shift and Weekly Staff Roster Dashboard.png | P-095 |
| 81 | Staff And Attendance/SalonStudio Add New Staff Modal.png | M-020 |
| 82 | Staff And Attendance/SalonStudio Commission & Incentives Dashboard.png | P-097 |
| 83 | Staff And Attendance/SalonStudio Roles and Permissions Dashboard.png | P-094 |
| 84 | Staff And Attendance/SalonStudio Staff & Attendance Dashboard.png | P-090 |
| 85 | Staff And Attendance/SalonStudio Staff Attendance Dashboard.png | P-091 (duplicate of #86) |
| 86 | Staff And Attendance/SalonStudio Staff Attendance List.png | P-091 |
| 87 | Staff And Attendance/SalonStudio Staff Documents Dashboard.png | P-096 |
| 88 | Staff And Attendance/SalonStudio Staff List & Attendance Dashboard.png | P-092 |
| 89 | Staff And Attendance/SalonStudio Staff Performance Dashboard.png | P-093 |

**Coverage:** 89/89 images mapped. 88 unique screens (#85 duplicates #86). Design images cover the R1 areas plus R2/R3 previews; §2.11 adds the 15 spec-required screens with no image.

---

## 7. Additional inconsistencies from image analysis
- Staff overview "Present 16" vs Attendance "15/18 Present".
- Expenses mockup: 156 expenses / 56 bills / 98 payments vs KPI "8 Bills"; Expense Trend ↓12.5% shown in green (favorable).
- "Services & Pricing" new-service image top bar reads "Tue, 15 Dec 2033" (typo).
- Customer Growth Trend x-axis "31 Dec" (expected "3 Dec").
- Reports Overview Total Expenses ₹1,62,450 vs Expenses Report ₹1,92,450.
- Onboarding step labels differ (`Create Account`/`Salon Setup` vs `Salon Details`/`Business Setup`).
- Image purples range ~#6D28D9–#7C3AED; canonical token is `#7652BE` (§2) — reconcile before build.
- No image shows explicit error/empty/loading/unauthorized states — these are required by §5 and defined in G-04/A-040.

---

## 8. Definition of done (applies to every task)
Per spec §18: authorized workflow, validation, persistence, error states, accessibility, audit behavior, relevant offline behavior, automated tests, documentation and acceptance criteria complete. A release is done only after §14 gates (no unresolved critical/high security defects, no financial integrity defects, verified tenant isolation, tested restore, documented support/incident procedures, approved statutory invoice configuration, successful offline conflict tests, owner pilot sign-off). For each slice: migration → authorization → domain transaction → API → UI → automated tests → acceptance demo (spec §16).

---

## 9. Suggested UI build order (vertical slices, spec §15/§16)
- [ ] **G-01 → G-05, C-01…C-12** — shell, design tokens, dialogs, state components, data table (unblocks every screen).
- [ ] **P-001 → P-005** — auth + onboarding + first branch/catalog setup (tenant isolation slice).
- [ ] **P-006** — owner dashboard with reconciled KPIs and drill-down.
- [ ] **P-074…P-078 + M-011/M-012/M-015** — services/catalog slice.
- [ ] **P-070 + M-010** — customer CRM slice (guest billing path included).
- [ ] **P-010…P-013 + P-132** — appointments/waitlist/Live Salon slice.
- [ ] **P-020 + P-133 + M-001** — POS checkout slice (target ~15 s, atomic posting).
- [ ] **P-021…P-023 + M-050/M-051/M-052** — invoices, payments, refunds, receipt printing (G-11).
- [ ] **P-090…P-097 + M-020** — staff, attendance, commission.
- [ ] **P-100…P-103 + P-135 + M-030…M-033/M-054** — expenses and cash register.
- [ ] **P-040…P-046** — reports and CSV export.
- [ ] **G-08 + P-138 + M-057/M-058** — offline billing and sync center.
- [ ] **P-136 + P-137 + P-142…P-144** — settings, subscription, super admin.
- [ ] **R2:** P-079…P-082, P-110…P-114, P-050…P-057, P-120…P-123 and their modals.
- [ ] **R3:** P-139, P-140, P-141 and AI summaries (spec §4.30, human approval only).
