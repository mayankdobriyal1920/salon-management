# T49 · Verify phones, browsers and peripherals

## Objective
Run T10 (small screens and touch) and E01–E10 (error scenarios) on the supported browser/device matrix. Verify every advertised device/browser/printer combination completes its supported tasks with no lost drafts, clipped payment amounts, duplicate charges, or missing receipt lines.

## Device/Browser Matrix

| Device | OS | Browser | Form Factor | Test Scope |
|--------|----|---------|-------------|------------|
| Low-cost Android phone | Android 11+ | Chrome | Mobile (375px+) | T10 + E01–E10 |
| Desktop counter | Windows 10/11 | Chrome/Edge | Desktop (1366px+) | T10 + E01–E10 |
| iPhone | iOS 15+ | Safari | Mobile (390px+) | T10 + E01–E10 |
| iPad | iPadOS 15+ | Safari | Tablet (768px+) | T10 + E01–E10 |
| Thermal printer | N/A | ESC/POS | 58mm/80mm | Receipt printing + PDF fallback |

## Test Scenarios (E01–E10)

### E01 · Saturday rush
- Add two guests, hold the first bill, finish the second, resume the first
- Verify: correct staff, prices, discounts, customer on each; no swapped payment details

### E02 · Last slot
- Two workers book the same chair for overlapping services; move winner, cancel, rebook
- Verify: only one initial booking; free time returns once; cancelled visit has no charge/reminder

### E03 · Daily close
- Open ₹1,000; sell ₹500 cut less 10% and ₹200 product (tax disabled); take ₹200 cash + ₹450 UPI; pay ₹50 cash expense; return unused product for ₹200 cash
- Verify: gross ₹700, billed ₹650, net sales ₹450, net cash ₹0, UPI ₹450, expected drawer ₹950; counting ₹940 → ₹10 shortage

### E04 · Lost connection
- Disconnect after submitting payment; reopen and retry after reconnect
- Verify: one final payment, one sale, one stock movement, one receipt number; if unconfirmed, show pending

### E05 · Customer credit
- Take advance, collect part today, settle rest tomorrow
- Verify: sales counted once, collections by actual date, customer balance ends at zero

### E06 · Delivery
- Receive partial order, repeat receipt, record wastage, complete order
- Verify: opening 2 + 4 received − 1 wasted + 6 received = 11; duplicate receipt adds zero

### E07 · Shared phone
- Switch from owner to stylist, change branch, go Back, sign out
- Verify: no previous owner info, draft, or unauthorised export available

### E08 · Midnight
- Save sale at 23:59 and another at 00:01 India time
- Verify: each sale on correct local day, exactly once across both days

### E09 · New salon
- Start empty account, set three services, bill a guest, print twice
- Verify: no demo sales, one paid invoice, two copies with same number

### E10 · Recovery
- Simulate failed save, printer outage, failed reminder separately
- Verify: preserve unsaved input, retry printing without charging again, surface communication failure separately

## Device-Specific Tests

### Hindi Keyboard
- Enter customer names in Hindi (e.g., राम कुमार शर्मा)
- Verify: names save/display correctly, no character corruption, search works

### Weak Data
- Simulate slow network (2G/3G)
- Verify: no lost drafts, no silent failures, pending states shown, retry works

### App Switching During UPI
- Switch to UPI app during payment, switch back
- Verify: payment state preserved, duplicate charges prevented, pending status shown

### Screen Rotation
- Rotate device (portrait ↔ landscape) during bill entry
- Verify: no data loss, layout adapts, draft preserved

### Interrupted Printing
- Print receipt, cancel mid-print, retry
- Verify: retry prints without duplicate charge, same receipt number

### Thermal Printer (58mm/80mm)
- Print receipt on thermal printer
- Verify: receipt prints correctly, all lines visible, no clipping
- PDF fallback: save as PDF, verify same content

## Test Environment Setup

### Required
- Playwright 1.66.1 with cached Chromium
- Google Chrome (for desktop testing)
- Mobile device emulation (Android/iOS)
- Thermal printer or PDF printer for receipt testing

### Test Commands
```bash
# Unit tests
cd backend && npm test

# Integration tests
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/salondesk_test" npm run test:db

# Build
cd frontend && npm run build

# Lint
npm run lint
```

## Documentation Template

For each device/browser combination, record:

| Device | OS | Browser | Scenario | Result | Issues | Workaround |
|--------|----|---------|----------|--------|--------|------------|

## Sign-off Criteria

- [ ] Every advertised device/browser combination completes all supported tasks
- [ ] No lost drafts across device switches
- [ ] No clipped payment amounts
- [ ] No duplicate charges
- [ ] No missing receipt lines
- [ ] Hindi keyboard input works correctly
- [ ] Thermal printer and PDF fallback both produce valid receipts
- [ ] Limitations documented and published before onboarding

## Limitations

- Physical thermal printer testing requires actual hardware
- Physical Android/iOS device testing requires actual devices
- Weak data simulation uses network throttling, not real network conditions
- App switching during UPI requires actual UPI app installation
