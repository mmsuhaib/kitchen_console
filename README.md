# Food Order and Kitchen Fulfilment Console

A working prototype for the SE-08 assessment brief (not included in this repository): a web console where a cashier takes
orders, the kitchen prepares them line by line, fulfilment completes them, and a manager maintains
the menu, cancels orders before preparation, and reads a daily revenue report.

It enforces the brief's business rules on the server: totals are always recalculated from database
prices, every order keeps a price/name snapshot, repeated submits never create a second order, an
order cannot become Ready until every line is ready, every status change is recorded with actor and
time, and cancelled orders never count as revenue.

## Contents

- [Tech stack](#tech-stack)
- [Why Next.js API routes instead of NestJS](#why-nextjs-api-routes-instead-of-nestjs)
- [Setup from a fresh clone (Windows + XAMPP)](#setup-from-a-fresh-clone-windows--xampp)
- [Sample credentials](#sample-credentials)
- [Screens](#screens)
- [Resetting the demo data](#resetting-the-demo-data)
- [Running the tests](#running-the-tests)
- [Business timezone](#business-timezone)
- [Assumptions](#assumptions)
- [Known limitations](#known-limitations)
- [Documentation](#documentation)
- [AI assistance disclosure](#ai-assistance-disclosure)

## Tech stack

Exact versions installed from `package-lock.json`:

| Part | Technology | Version |
|---|---|---|
| Runtime | Node.js | 24.22.1 (npm 11.19.1) |
| Frontend and backend | Next.js (App Router, Route Handlers) | 16.5.3 |
| UI | React / React DOM | 19.3.1 |
| Styling | Tailwind CSS | 4.3.3 |
| Language | TypeScript | 5.9.3 |
| ORM and migrations | Prisma ORM / @prisma/client | 7.10.1 |
| Database driver | @prisma/adapter-mariadb | 7.10.1 |
| Database | MySQL from XAMPP (MariaDB 10.11.16) | |
| Env loading | dotenv | 18.0.10 |
| Test runner | Node.js built-in `node:test`, run through tsx | tsx 4.23.16 |
| Linting | ESLint / eslint-config-next | 10.17.0 / 16.5.3 |

No paid service, external API or real payment processor is used. Payment is simulated.

## Why Next.js API routes instead of NestJS

The brief allows "Node.js/NestJS ... or equivalent backend" and asks to justify alternatives.
The backend here is Node.js, written as Next.js Route Handlers (`app/api/**/route.ts`) in the same
project as the React frontend:

- **One project, one language, one command.** Frontend and API share TypeScript types and helpers,
  and `npm run dev` starts everything. For a 5-day prototype that has to be set up fresh in an
  interview, this removes a second server, a second port and CORS configuration.
- **The same backend responsibilities are still separated**, just without NestJS decorators:
  authentication and role checks live in `lib/auth.ts` (the equivalent of a NestJS guard),
  validation in each route and in `lib/menu-validation.ts` (the equivalent of DTO validation),
  database access through Prisma in `lib/prisma.ts`, and shared business helpers in `lib/`.
- **Every rule is enforced on the server.** The screens only hide buttons for convenience; each API
  route checks the session and role itself, so calling the API directly (Postman, scripts) gets the
  same 401/403/409 answers. The API tests prove this without any UI.

**Endpoint paths:** Next.js serves route handlers under `/api`, so the brief's contract is served as:

| Brief | This app |
|---|---|
| `GET /menu` | `GET /api/menu` |
| `POST /orders` | `POST /api/orders` |
| `PATCH /orders/{id}/status` | `PATCH /api/orders/{id}/status` |
| `PATCH /orders/{id}/lines/{lineId}` | `PATCH /api/orders/{id}/lines/{lineId}` |
| `GET /kitchen/queue` | `GET /api/kitchen/queue` |
| `GET /reports/daily` | `GET /api/reports/daily` |

Four endpoints were added beyond that list (login and the manager's menu maintenance); see
[docs/api.md](docs/api.md#endpoints-added-beyond-the-briefs-contract).

## Setup from a fresh clone (Windows + XAMPP)

**You need:** Node.js 24 (or 20.19+), Git, and XAMPP with its MySQL module.

1. **Get the code and install dependencies**

   ```powershell
   git clone <repository-url> kitchen-console
   cd kitchen-console
   npm install
   ```

2. **Start MySQL and create an empty database**

   - Open the XAMPP Control Panel and press **Start** next to **MySQL**.
   - Create the database, either in phpMyAdmin (start Apache, open http://localhost/phpmyadmin,
     **New**, name `kitchen_db`, collation `utf8mb4_unicode_ci`) or from a terminal:

   ```powershell
   C:\xampp\mysql\bin\mysql.exe -u root -e "CREATE DATABASE kitchen_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```

3. **Create `.env` from the example**

   ```powershell
   Copy-Item .env.example .env
   ```

   Edit `.env`: set `DATABASE_URL` (XAMPP's default is user `root` with an empty password, which
   the example already uses) and replace `SESSION_SECRET` with any random text of 32+ characters.

4. **Create the tables and generate the Prisma client**

   ```powershell
   npx prisma migrate deploy
   npx prisma generate
   ```

5. **Load the demo data**

   ```powershell
   npx prisma db seed
   ```

   This creates 4 users, 2 categories, 6 menu items (one disabled), one pending order
   (2 × 150 + 1 × 200 = 500.00) and one cancelled order.

6. **Run the app**

   ```powershell
   npm run dev
   ```

   Open http://localhost:3000. It redirects to the login page.

## Sample credentials

All demo users have the password **`demo1234`** (fictional data only).

| Role | Email | Lands on | Can do |
|---|---|---|---|
| Cashier | `cashier@demo.test` | `/cashier` | Take orders |
| Kitchen | `kitchen@demo.test` | `/kitchen` | Accept, start preparing, mark lines ready, mark order ready |
| Fulfilment | `fulfilment@demo.test` | `/kitchen` | Complete ready orders |
| Manager | `manager@demo.test` | `/kitchen` | Cancel before preparation, maintain the menu, daily report |

The full permission matrix is in [docs/permission-matrix.md](docs/permission-matrix.md).

## Screens

| URL | Who | What it does |
|---|---|---|
| `/login` | everyone | Sign in; each role is sent to its own screen |
| `/cashier` | Cashier | Menu by category (disabled items greyed out), cart kept across refreshes, receipt from the server's confirmed order |
| `/kitchen` | Kitchen, Fulfilment, Manager | Queue in two lists (new / in kitchen by acceptance time), status and date filters, longest wait highlighted, buttons by role, history per order, refreshes every 10 s |
| `/manager/menu` | Manager | Add categories and items, change prices, enable/disable items |
| `/manager/reports` | Manager | Completed orders and revenue for a chosen business day; cancelled orders shown as excluded |

## Resetting the demo data

```powershell
npx prisma db seed
```

The seed deletes all orders, menu data and users, then recreates the demo data. Afterwards, **sign
in again**: the users are recreated with new ids, so old login cookies stop working (by design).

## Running the tests

The automated tests are API integration tests: they send real HTTP requests to the running app and
also read the database directly to check its state before and after each change.

1. Make sure MySQL is running and the app is running in another terminal (`npm run dev`).
2. Run:

   ```powershell
   npm test
   ```

`npm test` first checks that the app is reachable (and stops with a clear message if not), then
**runs the seed, which resets the dev database**, then runs the tests in `tests/` one file at a
time. Sign in again in the browser afterwards. Other checks:

```powershell
npx tsc --noEmit
npx eslint app lib tests prisma
```

(`npm run lint` lints the whole folder, including `.devin/`, a folder of AI-tool skill files that is
not part of the app and reports its own errors. The command above checks only the app's code.)

What each test proves, with its last recorded result, is in
[docs/test-evidence.md](docs/test-evidence.md).

## Business timezone

The business timezone is **Asia/Kolkata (UTC+05:30, no daylight saving)**, defined once in
`lib/business-time.ts`. The database stores all times in UTC. A "business day" such as `2026-12-26`
means 2026-12-25 18:30 UTC up to (not including) 2026-12-26 18:30 UTC. The kitchen queue's date
filter, the daily report and the times shown on screen all use this definition.

## Assumptions

- **Report day = completion day.** An order counts in the daily report on the business day it was
  **completed** (`completedAt`), not the day it was placed. Revenue is the sum of the stored order
  totals of COMPLETED orders only.
- **Cancelled on day X** means its `CANCELLED` history row was written on business day X. Cancelled
  orders are reported separately, for information, and never added to revenue.
- **Cancellation rule:** only the Manager can cancel, and only while the order is PENDING or ACCEPTED
  (before preparation begins). PREPARING, READY and COMPLETED orders cannot be cancelled.
- **Transitions and roles:** PENDING→ACCEPTED, ACCEPTED→PREPARING and PREPARING→READY by Kitchen;
  READY→COMPLETED by Fulfilment; PENDING/ACCEPTED→CANCELLED by Manager. Nothing else is allowed.
- **Lines** move only PENDING→READY, only by Kitchen, and only while the order is PREPARING.
- **Order input:** each menu item appears at most once per order, with a whole-number quantity from
  1 to 100. Any total or price sent by the client is ignored.
- **Duplicate submits:** the cashier screen creates a new request id whenever the cart contents
  change; resubmitting an unchanged cart (double click, refresh, retry after a network error) reuses
  it, and the server returns the existing order (200) instead of creating a new one (201). A request
  id used by another cashier is refused (409).
- **Order reference** is `ORD-` plus the order id padded to 4 digits (e.g. `ORD-0003`).
- **Prices** have at most 2 decimal places and must be greater than 0. A price like `10.555` is
  rejected rather than silently rounded.
- **Menu items are never deleted** (old orders refer to them); a manager disables them instead.
- **Payment** is simulated: the receipt says so and no payment data is collected.

## Known limitations

- **Line readiness has no history row.** `OrderEvent` records order status changes (actor, from,
  to, time) as the brief requires; marking an individual line ready updates the line's status but
  is not written to the history.
- **No logout button.** A session lasts one shift (8 hours); signing in as another user replaces it.
- **Screens learn the role from the login response**, saved in the browser's localStorage, only to
  decide which buttons to show. Editing it shows extra buttons, but the server still refuses the
  action (403) because it checks the real role from the signed cookie on every request. A
  production version would add a `/api/me` endpoint.
- **The kitchen screen polls every 10 seconds** instead of receiving live updates (WebSocket/SSE).
- **No pagination** on the kitchen queue or report lists; fine for a prototype's volumes.
- **Tests need the running dev server and reset the dev database**; there is no separate test
  database. UI behaviour is checked manually (listed in the test evidence), not automated.
- **The login cookie is `Secure` only when `NODE_ENV=production`**, so it works on plain
  `http://localhost` during development.
- **Business timezone is fixed in code** (one constant); changing it means editing
  `lib/business-time.ts` (offset and name together).

## Documentation

| Document | Contents |
|---|---|
| [docs/api.md](docs/api.md) | Every endpoint: role, request and response examples, error codes |
| [docs/er-diagram.md](docs/er-diagram.md) | Entity relationship diagram |
| [docs/permission-matrix.md](docs/permission-matrix.md) | Who can do what |
| [docs/price-snapshot-design.md](docs/price-snapshot-design.md) | How prices and totals stay fixed after ordering |
| [docs/test-evidence.md](docs/test-evidence.md) | Test cases in the brief's Section 8 format, plus manual UI checks |
| [docs/requirement-to-test-mapping.md](docs/requirement-to-test-mapping.md) | Each requirement and the test that proves it |
| [docs/sample-daily-summary.md](docs/sample-daily-summary.md) | A real daily report produced by the app |

Database migrations are in `prisma/migrations/`, the schema in `prisma/schema.prisma`, and the seed
in `prisma/seed.ts`.

## AI assistance disclosure

This project was built with the help of an AI assistant (Claude, by Anthropic), used to explain
concepts, draft code and documentation, and suggest tests. I reviewed and understood every file,
ran the type checker and linter, tested each endpoint manually with Postman and in the browser,
and verified the behaviour with the automated tests described above. Design decisions, assumptions
and limitations are documented in this README.
