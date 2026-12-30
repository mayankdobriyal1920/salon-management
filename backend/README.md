# SalonStudio API

Node.js + Express + PostgreSQL backend. Auth uses bcrypt password hashes and
signed JWT access tokens.

## Setup

```bash
cd backend
cp .env.example .env       # then fill in DATABASE_URL and JWT_SECRET
npm install
npm run migrate            # creates app_meta, salons, users, indexes, triggers
npm run dev                # http://localhost:4000
```

Generate a production secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`npm start` fails fast when `NODE_ENV=production` and `JWT_SECRET` is missing.

## Auth endpoints

All paths are relative to the API base. The frontend uses
`NEXT_PUBLIC_API_BASE_URL` + `/api/v1/auth/...`.

| Method | Path                       | Auth | Description                                  |
| ------ | -------------------------- | ---- | -------------------------------------------- |
| GET    | `/health`                  | no   | API + DB status                              |
| POST   | `/api/v1/auth/register`    | no   | Create salon + owner, email an OTP (202)     |
| POST   | `/api/v1/auth/customer-register` | no | Create customer user (no salon), email OTP (202) |
| POST   | `/api/v1/auth/verify-otp`  | no   | Exchange OTP for the access JWT (200)        |
| POST   | `/api/v1/auth/resend-otp`  | no   | Send a fresh OTP (60s cooldown)              |
| POST   | `/api/v1/auth/login`       | no   | Verify password, return JWT (200)            |
| GET    | `/api/v1/auth/me`          | JWT  | Return the authenticated user                |
| POST   | `/api/v1/onboarding/salon` | JWT  | Save salon profile (`/onboarding`)           |
| POST   | `/api/v1/onboarding/salon-setup` | JWT | Save profile (alternate step-1 form)   |
| POST   | `/api/v1/onboarding/business-setup` | JWT | Save hours, services & preferences |
| GET    | `/api/v1/onboarding/status` | JWT | Onboarding progress for the success page   |
| GET    | `/auth/*`                  | —    | Legacy aliases of the auth routes            |

`/api/v1/auth/*` and `/auth/*` serve the same router. All onboarding writes are
scoped to `req.user.salon_id` from the JWT — a client-supplied `salonId` is
ignored.

### Email verification flow

1. `POST /register` creates the salon + owner in one transaction, stores a
   bcrypt-hashed 6-digit OTP (`004_email_otp.sql`) and emails it through
   `mail.caworld.org`. It returns **202** with a short-lived
   `verificationToken` (separate JWT audience `salondesk-otp`) — no access JWT.
2. The frontend opens the OTP modal and posts `{ verificationToken, otp }` to
   `/verify-otp`. On success the user is marked verified, OTP rows are deleted
   and the normal access JWT is returned.
3. `/resend-otp` issues a new code with a 60-second cooldown. Codes expire in
   10 minutes and allow 5 attempts. A verification token cannot be used as an
   access token (and vice versa).
4. `POST /login` on an unverified account returns **403** `EMAIL_NOT_VERIFIED`
   with a fresh `verificationToken`, so the same modal can complete verification.

### Register body

```json
{
  "fullName": "Asha Mehta",
  "salonName": "Asha Salon",
  "email": "asha@example.com",
  "password": "password123",
  "acceptedTerms": true
}
```

### Login body

```json
{ "email": "asha@example.com", "password": "password123" }
```

### Register response (202)

```json
{
  "verificationToken": "<short-lived jwt>",
  "email": "asha@example.com",
  "expiresIn": 10,
  "message": "Verification code sent to asha@example.com."
}
```

### Verify / login success response

```json
{
  "token": "<jwt>",
  "tokenType": "Bearer",
  "expiresIn": "7d",
  "user": {
    "id": "1",
    "salonId": "1",
    "salonName": "Asha Salon",
    "fullName": "Asha Mehta",
    "email": "asha@example.com",
    "role": "owner",
    "emailVerified": false
  }
}
```

Send the token on protected requests as `Authorization: Bearer <jwt>`.
JWT claims are `sub`, `salonId`, `role`, `iss` and `aud`; expiry defaults to
7 days (`JWT_EXPIRES_IN`). The server reloads the user on every request, so
deleted accounts stop working immediately.

### Error response

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "fieldErrors": { "email": "Enter a valid email address." },
  "requestId": "<uuid>"
}
```

Codes: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `INVALID_TOKEN` (401),
`INVALID_CREDENTIALS` (401), `EMAIL_IN_USE` (409), `NOT_FOUND` (404),
`INTERNAL_ERROR` (500). An `error` object with `message`/`code` is also
included for older clients.

## Database

Migrations live in `db/migrations/` and run in order, once each, inside a
transaction. `002_auth.sql` adds:

- `salons` — tenant created at signup (`id`, `name`, timestamps)
- `users` — owner account with `salon_id`, unique case-insensitive email,
  bcrypt `password_hash`, `role`, `accepted_terms_at`, `last_login_at`
- `003_onboarding.sql` extends `salons` with profile/contact/business-hour
  columns and adds `salon_settings` (hours, staff/chairs, currency, GST and
  inventory flags) plus `services` (starter service list, unique per salon)
- `004_email_otp.sql` adds `email_otps` with hashed codes, expiry, attempt
  count and consumption timestamp, cascading from `users`

Registration inserts salon + user atomically. A duplicate email returns 409 and
rolls back the salon, so failed signups never leave orphan tenants.

### Onboarding payloads

`POST /onboarding/salon` (canonical) takes `salonName`, `salonType`, `category`,
optional `gstType`, `country`, `state`, `city`, `address`, `pincode`, `phone`,
`email`, `staff`, `chairs`, `workingDays`, `opening` (`"10:00 AM"`), `closing`
(`"09:00 PM"`) and `timezone`. The alternate `/onboarding/salon-setup` uses
`openingTime`/`closingTime` instead. 12-hour times are stored as 24-hour `TIME`.

`POST /onboarding/business-setup` takes `workingDays` (`["Mon","Tue"]`),
`opening`/`closing` (`"HH:MM"`), `totalStaff`, `serviceChairs`, `washStations`,
`serviceRooms`, `services` (names), `currency` (UI label or ISO code),
`invoicePrefix`, `gstBilling` and `inventoryTracking`. Repeating the call
replaces the starter services instead of duplicating them.

## Testing

```bash
npm test          # unit tests: validation, JWT, error responses (no DB needed)
TEST_DATABASE_URL=postgresql://user:pass@host:5432/disposable_db npm run test:db
```

`test:db` runs HTTP integration tests against a migrated disposable database.
Run `npm run migrate` with the same `DATABASE_URL` first. Test rows are deleted
in an `after` hook.

## Docker Compose

```bash
cd backend
docker compose up -d --build
```

The backend container runs migrations before starting. Port mapping defaults
to `4006:4000` (`BACKEND_PORT`). `JWT_SECRET` is required in `.env`.

## Production / reverse proxy (caworld.org)

Public base URL: `https://caworld.org/api-salon/`. Proxy the path prefix to the
Node service, stripping the prefix:

```nginx
location /api-salon/ {
    proxy_pass http://127.0.0.1:4000/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Set on the server: `NODE_ENV=production`, a strong `JWT_SECRET`, the production
`DATABASE_URL`, `MAIL_USER`/`MAIL_PASS` for the SMTP relay, and a restrictive
`CORS_ORIGIN`. Keep `MAIL_DEBUG=false` in production — SMTP debug logs contain
the message body (including the OTP). Run `npm run migrate` once
during deployment (Compose does this automatically on container start).

When uploading files with SFTP/scp, ensure directories stay world-readable
(`chmod -R a+rX`) — the Docker image runs as the non-root `node` user, and
mode-700 directories cause `MODULE_NOT_FOUND` at startup. Also keep a trailing
newline in `.env` so appended keys do not fuse with the previous line.

The frontend should set:

```bash
NEXT_PUBLIC_API_BASE_URL=https://caworld.org/api-salon
```

Note: JWTs are stored in browser `localStorage` by the current frontend. For
higher-security sessions, move to an httpOnly, Secure, SameSite cookie and add
CSRF protection.
