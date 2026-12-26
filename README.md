# Kitchen Console (Food Order and Kitchen Fulfilment Console)

This is my project for the SE-08 assessment. The brief itself is not included in this repository.

It is a small web app for a restaurant:

- the **cashier** takes an order,
- the **kitchen** accepts it and cooks it item by item,
- **fulfilment** hands it over and marks it completed,
- the **manager** looks after the menu, can cancel an order before cooking starts, and sees a daily revenue report.

The important rules are all checked on the server, not only in the browser:

- The server calculates the order total from the prices in the database. It ignores any total the browser sends.
- Each order saves the item name and price at the time of ordering (a "snapshot"), so changing the menu later does not change old orders.
- Pressing "Place order" twice (or refreshing) does not create two orders.
- An order cannot become Ready until every item in it is ready.
- Every status change is saved with who did it and when.
- Cancelled orders are never counted as revenue.

## Contents

- [Tech stack](#tech-stack)
- [Why I used Next.js API routes instead of NestJS](#why-i-used-nextjs-api-routes-instead-of-nestjs)
- [How to set it up (Windows + XAMPP)](#how-to-set-it-up-windows--xampp)
- [Demo logins](#demo-logins)
- [Screens](#screens)
- [Resetting the demo data](#resetting-the-demo-data)
- [Running the tests](#running-the-tests)
- [Business timezone](#business-timezone)
- [Assumptions](#assumptions)
- [Known limitations](#known-limitations)
- [API documentation](#api-documentation)
- [Database diagram (ER diagram)](#database-diagram-er-diagram)
- [Permission matrix (who can do what)](#permission-matrix-who-can-do-what)
- [Price snapshot design](#price-snapshot-design)
- [Test evidence](#test-evidence)
- [Requirement to test mapping](#requirement-to-test-mapping)
- [Sample daily summary](#sample-daily-summary)
- [Use of AI](#use-of-ai)

## Tech stack

These are the exact versions installed (from `package-lock.json`):

| Part | What I used | Version |
|---|---|---|
| Runtime | Node.js | 24.22.1 (npm 11.19.1) |
| Frontend and backend | Next.js (App Router and Route Handlers) | 16.5.3 |
| UI | React / React DOM | 19.3.1 |
| Styling | Tailwind CSS | 4.3.3 |
| Language | TypeScript | 5.9.3 |
| Database access and migrations | Prisma ORM / @prisma/client | 7.10.1 |
| Database driver | @prisma/adapter-mariadb | 7.10.1 |
| Database | MySQL from XAMPP (it is MariaDB 10.11.16) | |
| Reading `.env` | dotenv | 18.0.10 |
| Tests | Node.js built-in `node:test`, run with tsx | tsx 4.23.16 |
| Linting | ESLint / eslint-config-next | 10.17.0 / 16.5.3 |

There are no paid services and no real payments. Payment is only simulated.

## Why I used Next.js API routes instead of NestJS

The brief says the backend can be "Node.js/NestJS ... or equivalent" and asks to explain the choice if it is different.
My backend is still Node.js, but it is written as Next.js Route Handlers (`app/api/**/route.ts`) inside the same project as the
frontend. I chose this because:

- **It is one project and one command.** The frontend and the API share the same TypeScript code, and `npm run dev` starts
  everything. For a 5-day task that must be set up fresh in the interview, this means no second server, no second port and
  no CORS setup.
- **The backend parts are still separated**, just without NestJS decorators:
  - login and role checks are in `lib/auth.ts` (this does the job of a NestJS guard),
  - input checks are in each route and in `lib/menu-validation.ts` (this does the job of DTO validation),
  - database access goes through Prisma in `lib/prisma.ts`,
  - other shared helpers are in `lib/`.
- **Every rule is checked on the server.** The screens only hide buttons to make them easier to use. Each API route checks
  the login and the role itself, so calling the API directly (for example from Postman) gives the same 401/403/409 errors.
  The API tests show this without using the UI at all.

**About the URLs:** Next.js puts route handlers under `/api`, so the endpoints from the brief look like this:

| In the brief | In this app |
|---|---|
| `GET /menu` | `GET /api/menu` |
| `POST /orders` | `POST /api/orders` |
| `PATCH /orders/{id}/status` | `PATCH /api/orders/{id}/status` |
| `PATCH /orders/{id}/lines/{lineId}` | `PATCH /api/orders/{id}/lines/{lineId}` |
| `GET /kitchen/queue` | `GET /api/kitchen/queue` |
| `GET /reports/daily` | `GET /api/reports/daily` |

I also added four more endpoints (login, and three for the manager to edit the menu). The reason is explained in
[API documentation](#endpoints-i-added-that-are-not-in-the-briefs-list).

## How to set it up (Windows + XAMPP)

**You need:** Node.js 24 (20.19 or newer should also work), Git, and XAMPP with MySQL.

1. **Download the code and install the packages**

   ```powershell
   git clone <repository-url> kitchen-console
   cd kitchen-console
   npm install
   ```

2. **Start MySQL and create an empty database**

   - Open the XAMPP Control Panel and click **Start** next to **MySQL**.
   - Create a database called `kitchen_db`. You can do it in phpMyAdmin (start Apache, open
     http://localhost/phpmyadmin, click **New**, name `kitchen_db`, collation `utf8mb4_unicode_ci`) or with this command:

   ```powershell
   C:\xampp\mysql\bin\mysql.exe -u root -e "CREATE DATABASE kitchen_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```

3. **Make your `.env` file from the example**

   ```powershell
   Copy-Item .env.example .env
   ```

   Open `.env` and check `DATABASE_URL`. XAMPP's default user is `root` with no password, and the example already uses
   that. Then change `SESSION_SECRET` to any random text that is at least 32 characters long.

4. **Create the tables and the Prisma client**

   ```powershell
   npx prisma migrate deploy
   npx prisma generate
   ```

5. **Add the demo data**

   ```powershell
   npx prisma db seed
   ```

   This adds 4 users, 2 categories, 6 menu items (one of them is disabled), one pending order
   (2 × 150 + 1 × 200 = 500.00) and one cancelled order.

6. **Start the app**

   ```powershell
   npm run dev
   ```

   Open http://localhost:3000. It will take you to the login page.

## Demo logins

All demo users have the password **`demo1234`**. These are fake accounts for the demo only.

| Role | Email | Goes to | Can do |
|---|---|---|---|
| Cashier | `cashier@demo.test` | `/cashier` | Take orders |
| Kitchen | `kitchen@demo.test` | `/kitchen` | Accept, start preparing, mark items ready, mark the order ready |
| Fulfilment | `fulfilment@demo.test` | `/kitchen` | Complete orders that are ready |
| Manager | `manager@demo.test` | `/kitchen` | Cancel before cooking starts, edit the menu, see the daily report |

The full list of who can do what is in [Permission matrix](#permission-matrix-who-can-do-what).

## Screens

| URL | Who uses it | What it does |
|---|---|---|
| `/login` | everyone | Sign in. Each role is sent to its own screen. |
| `/cashier` | Cashier | Menu by category (disabled items are greyed out). The cart is kept if you refresh. The receipt shows the order the server saved. |
| `/kitchen` | Kitchen, Fulfilment, Manager | The queue in two lists (new orders, and orders in the kitchen sorted by when they were accepted). Filters for status and date. The longest-waiting order is highlighted. Buttons depend on the role. Each order has its history. Refreshes every 10 seconds. |
| `/manager/menu` | Manager | Add categories and items, change prices, turn items on or off. |
| `/manager/reports` | Manager | Completed orders and revenue for a chosen day. Cancelled orders are shown separately and not counted. |

## Resetting the demo data

```powershell
npx prisma db seed
```

This deletes all orders, menu data and users and adds the demo data again. After this you need to **sign in again**,
because the users get new ids and the old login cookies stop working. (This is on purpose: a deleted user should not stay
logged in.)

## Running the tests

The tests are API tests. They send real HTTP requests to the running app, and they also look in the database to check
what changed before and after each action.

1. Make sure MySQL is running and the app is running in another terminal (`npm run dev`).
2. Run:

   ```powershell
   npm test
   ```

What `npm test` does:

1. checks that the app is running (if not, it stops with a clear message),
2. **runs the seed, so the dev database is reset**,
3. runs the test files in `tests/`, one file at a time.

After the tests, sign in again in the browser.

Other checks I run:

```powershell
npx tsc --noEmit
npx eslint app lib tests prisma
```

(`npm run lint` checks the whole folder, including `.devin/`. That folder holds skill files from an AI tool. It is not
part of the app and has its own lint errors, so I use the command above to check only my code.)

The list of tests and the last results are in [Test evidence](#test-evidence).

## Business timezone

The restaurant's timezone is **Asia/Kolkata (UTC+05:30, no daylight saving)**. It is set in one place:
`lib/business-time.ts`.

The database saves all times in UTC. So one "business day", for example `2026-12-26`, means from
2026-12-25 18:30 UTC up to (but not including) 2026-12-26 18:30 UTC. The kitchen date filter, the daily report and the
times on screen all use this.

## Assumptions

These are decisions I made where the brief did not say exactly what to do:

- **An order counts on the day it was completed.** The daily report uses `completedAt`, not the day the order was placed.
  Revenue is the total of the saved order totals of COMPLETED orders only.
- **"Cancelled on a day"** means the cancel was saved in the history on that business day. Cancelled orders are shown in
  the report only for information and are never added to revenue.
- **Who can cancel:** only the Manager, and only while the order is PENDING or ACCEPTED (before cooking starts).
  PREPARING, READY and COMPLETED orders cannot be cancelled.
- **Status changes and roles:** PENDING→ACCEPTED, ACCEPTED→PREPARING and PREPARING→READY are done by Kitchen.
  READY→COMPLETED is done by Fulfilment. PENDING/ACCEPTED→CANCELLED is done by the Manager. Nothing else is allowed.
- **Items in an order** (order lines) only go from PENDING to READY, only by Kitchen, and only while the order is PREPARING.
- **Order input:** each menu item can be in an order only once, with a whole number quantity from 1 to 100. Any total or
  price sent by the browser is ignored.
- **Double submit:** the cashier screen makes a new request id every time the cart changes. If the same cart is sent again
  (double click, refresh, or retry after a network error), it uses the same id, and the server returns the order it
  already saved (200) instead of making a new one (201). If a different cashier uses the same request id, the server
  refuses it (409).
- **Order number** is `ORD-` plus the order id with 4 digits, for example `ORD-0003`.
- **Prices** can have at most 2 decimal places and must be more than 0. A price like `10.555` is refused, not rounded.
- **Menu items are never deleted**, because old orders point to them. The manager disables them instead.
- **Payment** is only simulated. The receipt says so, and no payment details are collected.

## Known limitations

Things that are not done, or are done in a simple way:

- **Marking one item ready is not saved in the history.** The history (`OrderEvent`) saves every order status change with
  who, from, to and when, as the brief asks. Marking a single item ready changes that item's status, but it is not added
  to the history.
- **There is no logout.** A login lasts 8 hours (one shift). "Switch user" goes to the login page, and signing in as
  someone else replaces the old login.
- **The screens get the role from the login answer** and keep it in the browser's localStorage, only to decide which
  buttons to show. If someone edits it, they will see extra buttons, but the server still says no (403), because it checks
  the real role from the signed cookie on every request. A real app should have a `/api/me` endpoint for this.
- **The kitchen screen checks for new orders every 10 seconds.** It does not get live updates (like WebSockets).
- **No paging** on the kitchen queue or the report. This is fine for a small prototype.
- **The tests need the dev server running and they reset the dev database.** There is no separate test database. The
  screens are checked by hand (listed in the test evidence), not by automated UI tests.
- **The login cookie is `Secure` only when `NODE_ENV=production`**, so it works on plain `http://localhost` while
  developing.
- **The timezone is written in the code** (one constant). To change it, edit `lib/business-time.ts` (the name and the
  offset together).

## API documentation

All the endpoints are Next.js Route Handlers under `/api`. So the brief's `GET /menu` is `GET /api/menu` here, and so on.
Requests and responses are JSON. I copied the examples below from the running app on 2026-12-26. The ids will be
different after you run the seed.

### Basics

- **Login:** `POST /api/login` sets an HTTP-only cookie called `session`. It is signed with HMAC-SHA256 and lasts 8
  hours. Every other endpoint reads this cookie and loads the user and role from the database again on each request.
- **Money** always comes back as a string with two decimals, for example `"150.00"`.
- **Times** are ISO-8601 in UTC, for example `"2026-12-26T09:02:00.370Z"`. Business days use Asia/Kolkata (see [Business timezone](#business-timezone)).
- **Errors** look like `{ "error": "message" }`. Some also have a `details` object.

| Status | What it means here |
|---|---|
| 200 | OK. (Also used when an order is sent again and the server returns the order it already saved.) |
| 201 | Created |
| 400 | Something is wrong with the request: bad JSON, a missing or wrong field, an unknown or unavailable item, a bad date |
| 401 | Not logged in, or the session cookie is wrong or expired |
| 403 | Logged in, but this role is not allowed to do this |
| 404 | The order, line or menu item does not exist |
| 409 | The request is fine, but it does not fit the current state: the status change is not allowed, items are not ready, someone else changed it first, the category name already exists, or the requestId was used by another user |

### All endpoints

| Method | Path | Who can call it | In the brief's list? |
|---|---|---|---|
| POST | `/api/login` | anyone | added by me |
| GET | `/api/menu` | any logged-in user | yes |
| POST | `/api/orders` | CASHIER | yes |
| PATCH | `/api/orders/{id}/status` | depends on the change (see below) | yes |
| PATCH | `/api/orders/{id}/lines/{lineId}` | KITCHEN | yes |
| GET | `/api/kitchen/queue` | KITCHEN, FULFILMENT, MANAGER | yes |
| GET | `/api/reports/daily` | MANAGER | yes |
| POST | `/api/categories` | MANAGER | added by me |
| POST | `/api/menu-items` | MANAGER | added by me |
| PATCH | `/api/menu-items/{id}` | MANAGER | added by me |

#### Endpoints I added that are not in the brief's list

- **`POST /api/login`**: the brief asks for permissions checked on the server and for sample logins, so users need a way
  to sign in.
- **`POST /api/categories`, `POST /api/menu-items`, `PATCH /api/menu-items/{id}`**: section 2.1 of the brief says the
  manager creates categories and menu items with a price, name and availability, and the acceptance criteria need a price
  change after an order is placed. The brief's list only has `GET /menu`, so I added these three for the manager. I did
  not add a delete endpoint on purpose: old orders point to menu items, so an item is disabled instead of deleted.

---

### POST /api/login

Signs in and sets the `session` cookie.

**Request**

```json
{ "email": "cashier@demo.test", "password": "demo1234" }
```

**Response 200** (and the header `Set-Cookie: session=<token>; Path=/; Max-Age=28800; HttpOnly; SameSite=lax`)

```json
{ "user": { "id": 25, "name": "Demo Cashier", "email": "cashier@demo.test", "role": "CASHIER" } }
```

**Errors:** 400 `Request body must be JSON` · 400 `Email and password are required` ·
401 `Invalid email or password`. An unknown email and a wrong password get the same message and take about the same
time, so nobody can find out which emails exist.

---

### GET /api/menu

Returns all categories with all their items, **including disabled ones** (`available: false`). This way the cashier
screen can grey them out and the manager can turn them back on. Sorted by name.

**Response 200**

```json
{
  "categories": [
    {
      "id": 19, "name": "Drinks",
      "items": [
        { "id": 44, "name": "Iced Coffee", "price": "90.00", "available": true },
        { "id": 43, "name": "Lemonade", "price": "50.00", "available": true },
        { "id": 45, "name": "Mango Juice", "price": "70.00", "available": true }
      ]
    },
    {
      "id": 18, "name": "Mains",
      "items": [
        { "id": 41, "name": "Beef Burger", "price": "200.00", "available": true },
        { "id": 40, "name": "Chicken Rice", "price": "150.00", "available": true },
        { "id": 42, "name": "Veg Pasta", "price": "180.00", "available": false }
      ]
    }
  ]
}
```

**Errors:** 401 `Not logged in`.

---

### POST /api/orders

Creates an order from item ids and quantities. The server looks up every price itself and ignores any `total` or price
the browser sends. The item names and prices are copied into the order lines (this is the snapshot). The order, its lines
and the first history row are saved together in one transaction, so either all of them are saved or none.

**Request**

```json
{
  "requestId": "b6c2a1f0-demo",
  "total": 1,
  "items": [
    { "menuItemId": 40, "quantity": 2 },
    { "menuItemId": 41, "quantity": 1 }
  ]
}
```

- `requestId`: required, not empty, up to 191 characters. One id per submit attempt.
- `items`: not empty. Each `menuItemId` only once. `quantity` is a whole number from 1 to 100.
- `total`: ignored. (In this example I sent a fake total of `1` on purpose.)

**Response 201** (a new order. Look at the total: the server worked it out.)

```json
{
  "order": {
    "id": 60,
    "reference": "ORD-0060",
    "requestId": "b6c2a1f0-demo",
    "status": "PENDING",
    "total": "500.00",
    "createdAt": "2026-12-26T09:02:00.370Z",
    "lines": [
      { "id": 87, "menuItemId": 40, "itemName": "Chicken Rice", "unitPrice": "150.00", "quantity": 2, "lineTotal": "300.00", "status": "PENDING" },
      { "id": 88, "menuItemId": 41, "itemName": "Beef Burger", "unitPrice": "200.00", "quantity": 1, "lineTotal": "200.00", "status": "PENDING" }
    ]
  },
  "duplicate": false
}
```

**Response 200** (the same `requestId` sent again, for example after a double click, a refresh or a retry): the same
body, the same order id, and `"duplicate": true`. No new order is made. This also works when the requests arrive at the
exact same moment: `requestId` has a unique index in the database, so only one insert can succeed, and the others return
the order that won.

**Errors**

| Status | Example body |
|---|---|
| 400 | `{ "error": "Some menu items are not available", "details": { "items": [ { "id": 42, "name": "Veg Pasta" } ] } }` |
| 400 | `{ "error": "Some menu items do not exist", "details": { "menuItemIds": [999] } }` |
| 400 | `{ "error": "Quantity must be a whole number from 1 to 100", "details": { "menuItemId": 40 } }` |
| 400 | `requestId is required` · `items must be a non-empty list` · `Each menu item can appear only once; combine the quantities` · `Request body must be JSON` |
| 401 | `Not logged in` |
| 403 | `Your role is not allowed to do this` (not a cashier) |
| 409 | `This requestId was already used by another user` |

---

### PATCH /api/orders/{id}/status

Changes an order to another status. The allowed changes, and which role can do each one, are in one table in
`app/api/orders/[id]/status/route.ts`:

| From | To | Role | Also |
|---|---|---|---|
| PENDING | ACCEPTED | KITCHEN | saves `acceptedAt` |
| PENDING | CANCELLED | MANAGER | |
| ACCEPTED | PREPARING | KITCHEN | |
| ACCEPTED | CANCELLED | MANAGER | |
| PREPARING | READY | KITCHEN | only if every line is READY |
| READY | COMPLETED | FULFILMENT | saves `completedAt` |
| COMPLETED, CANCELLED | (nothing) | | these are final |

The update only happens if the order still has the status the server just read (a conditional update). A history row
(`OrderEvent`: who, from, to, when) is saved in the same transaction. If two people click at the same time, one wins and
the other gets 409, and nothing is saved for the second one.

**Request**

```json
{ "status": "ACCEPTED" }
```

**Response 200** (the full order, with line statuses and history)

```json
{
  "order": {
    "id": 60, "reference": "ORD-0060", "status": "ACCEPTED", "total": "500.00",
    "createdAt": "2026-12-26T09:02:00.370Z",
    "acceptedAt": "2026-12-26T09:02:01.513Z",
    "completedAt": null,
    "lines": [
      { "id": 87, "menuItemId": 40, "itemName": "Chicken Rice", "unitPrice": "150.00", "quantity": 2, "lineTotal": "300.00", "status": "PENDING" },
      { "id": 88, "menuItemId": 41, "itemName": "Beef Burger", "unitPrice": "200.00", "quantity": 1, "lineTotal": "200.00", "status": "PENDING" }
    ],
    "history": [
      { "from": null, "to": "PENDING", "at": "2026-12-26T09:02:00.370Z", "by": { "id": 25, "name": "Demo Cashier", "role": "CASHIER" } },
      { "from": "PENDING", "to": "ACCEPTED", "at": "2026-12-26T09:02:01.513Z", "by": { "id": 26, "name": "Demo Kitchen", "role": "KITCHEN" } }
    ]
  }
}
```

**Errors**

| Status | Example body |
|---|---|
| 400 | `status must be one of: PENDING, ACCEPTED, PREPARING, READY, COMPLETED, CANCELLED` · `Order id must be a positive whole number` |
| 401 | `Not logged in` |
| 403 | `Only KITCHEN can change an order from PENDING to ACCEPTED` |
| 404 | `Order not found` |
| 409 | `An order cannot go from ACCEPTED to COMPLETED` |
| 409 | `1 item line is not ready yet, so the order cannot be READY` |
| 409 | `Someone else changed this order at the same moment. Reload and try again.` |

---

### PATCH /api/orders/{id}/lines/{lineId}

Marks one item in an order as cooked. Only KITCHEN can do it. The line must belong to that order, the order must be
PREPARING, and a line can only go from PENDING to READY.

**Request**

```json
{ "status": "READY" }
```

**Response 200**: the full order, in the same shape as the status endpoint. For example, after marking line 87:

```json
{
  "order": {
    "id": 60, "reference": "ORD-0060", "status": "PREPARING",
    "lines": [
      { "id": 87, "itemName": "Chicken Rice", "quantity": 2, "status": "READY", "...": "..." },
      { "id": 88, "itemName": "Beef Burger", "quantity": 1, "status": "PENDING", "...": "..." }
    ],
    "history": [ "..." ]
  }
}
```

**Errors:** 400 `status must be "READY"` or bad ids · 401 · 403 (not kitchen) ·
404 `This order has no such line` · 409 `Lines can be marked ready only while the order is PREPARING (it is ACCEPTED)` ·
409 `This line is already ready` · 409 `Someone else marked this line at the same moment. Reload and try again.`

---

### GET /api/kitchen/queue

The orders for the kitchen screen, in two lists:

- `notAccepted`: orders without `acceptedAt` (new orders), oldest `createdAt` first.
- `accepted`: orders with `acceptedAt`, **the one accepted first comes first**.

Each order has the same shape as above, plus `waitingMinutes`. This counts from `acceptedAt`, or from `createdAt` if the
order is not accepted yet. It is `null` for COMPLETED and CANCELLED orders.

**Query parameters (both optional)**

| Name | Values | If you leave it out |
|---|---|---|
| `status` | one of the six statuses | PENDING, ACCEPTED, PREPARING and READY |
| `date` | a business day `YYYY-MM-DD`, filters on `createdAt` | any date |

**Example:** `GET /api/kitchen/queue` (shortened)

```json
{
  "filters": { "status": null, "date": null, "timeZone": "Asia/Kolkata" },
  "generatedAt": "2026-12-26T09:02:02.702Z",
  "notAccepted": [
    { "id": 58, "reference": "ORD-0001", "status": "PENDING", "total": "500.00", "acceptedAt": null, "waitingMinutes": 0, "lines": [ "..." ], "history": [ "..." ] }
  ],
  "accepted": [
    { "id": 60, "reference": "ORD-0060", "status": "PREPARING", "total": "500.00", "acceptedAt": "2026-12-26T09:02:01.513Z", "waitingMinutes": 0, "lines": [ "..." ], "history": [ "..." ] }
  ]
}
```

**Errors:** 400 `status must be one of: ...` · 400 `date must be a real date in the form YYYY-MM-DD` (this also happens
for dates that do not exist, like `2026-02-30`) · 401 · 403 (cashier).

---

### GET /api/reports/daily

Completed orders and revenue for one business day. Only COMPLETED orders whose `completedAt` is inside that day are
counted. Revenue adds up their **saved** totals, never today's menu prices. Orders cancelled that day are listed
separately and are not counted.

**Query parameter:** `date` (`YYYY-MM-DD`, optional. If you leave it out, it uses today in Asia/Kolkata.)

**Response 200**

```json
{
  "date": "2026-12-26",
  "timeZone": "Asia/Kolkata",
  "range": { "start": "2026-12-25T18:30:00.000Z", "end": "2026-12-26T18:30:00.000Z" },
  "completedCount": 1,
  "revenue": "500.00",
  "completedOrders": [
    { "id": 60, "reference": "ORD-0060", "completedAt": "2026-12-26T09:02:04.622Z", "total": "500.00" }
  ],
  "notIncludedInRevenue": {
    "note": "Cancelled orders are shown for information only and are not part of revenue.",
    "cancelledCount": 1,
    "cancelledValue": "190.00"
  }
}
```

**Errors:** 400 `date must be a real date in the form YYYY-MM-DD` · 401 · 403 (not manager).

---

### POST /api/categories

**Request** `{ "name": "Desserts" }` (spaces at the start and end are removed. Required. Up to 191 characters.)

**Response 201** `{ "category": { "id": 20, "name": "Desserts" } }`

**Errors:** 400 `name is required` · 401 · 403 ·
409 `A category named "Desserts" already exists`. The database's unique index also stops two managers adding the same
name at the same moment. The database compares names without caring about capital letters.

---

### POST /api/menu-items

**Request**

```json
{ "name": "Ice Cream", "price": "80", "categoryId": 20, "available": true }
```

- `price`: a string or a number, more than 0, with at most 2 decimals and at most 8 digits before the point (the column
  is `Decimal(10,2)`). Values like `10.555`, `-5` or `"1e3"` are refused, not rounded.
- `available`: optional true/false. Default is `true`.

**Response 201** `{ "item": { "id": 46, "name": "Ice Cream", "price": "80.00", "available": true, "categoryId": 20 } }`

**Errors:** 400 `price must be a number with at most 2 decimal places, up to 99999999.99` ·
400 `price must be greater than 0` · 400 `name is required` · 400 `That category does not exist` ·
400 `available must be true or false` · 401 · 403.

---

### PATCH /api/menu-items/{id}

Changes only the fields you send: any of `name`, `price`, `available`, `categoryId`. A price change only affects **new
orders**. Old orders keep their snapshot (see [Price snapshot design](#price-snapshot-design)).

**Request** `{ "price": 95, "available": false }`

**Response 200** `{ "item": { "id": 46, "name": "Ice Cream", "price": "95.00", "available": false, "categoryId": 20 } }`

**Errors:** 400 `Send at least one of: name, price, available, categoryId` (empty body, or only fields it does not
know) · 400 the same field errors as POST · 400 `Item id must be a positive whole number` · 401 · 403 ·
404 `Menu item not found`.

## Database diagram (ER diagram)

I made this from `prisma/schema.prisma` (migration `20261223092430_init`). GitHub and VS Code show the Mermaid code
below as a picture.

```mermaid
erDiagram
    User ||--o{ Order : "creates (createdBy)"
    User ||--o{ OrderEvent : "performs (actor)"
    Category ||--o{ MenuItem : contains
    MenuItem ||--o{ OrderLine : "is ordered as"
    Order ||--|{ OrderLine : has
    Order ||--|{ OrderEvent : "has history"

    User {
        Int id PK
        String name
        String email UK
        String passwordHash "scrypt$salt$hash"
        Role role "MANAGER | CASHIER | KITCHEN | FULFILMENT"
    }
    Category {
        Int id PK
        String name UK
    }
    MenuItem {
        Int id PK
        String name
        Decimal price "Decimal(10,2), current price"
        Boolean isAvailable "default true"
        Int categoryId FK
    }
    Order {
        Int id PK
        String reference UK "ORD-0001, shown on receipt"
        String requestId UK "blocks duplicate submits"
        OrderStatus status "default PENDING"
        Decimal total "Decimal(10,2), calculated by server"
        Int createdById FK
        DateTime createdAt
        DateTime acceptedAt "nullable, queue sort key"
        DateTime completedAt "nullable, report day"
    }
    OrderLine {
        Int id PK
        Int orderId FK
        Int menuItemId FK
        String itemName "snapshot at order time"
        Decimal unitPrice "snapshot at order time, Decimal(10,2)"
        Int quantity
        LineStatus status "PENDING | READY"
    }
    OrderEvent {
        Int id PK
        Int orderId FK
        Int actorId FK
        OrderStatus fromStatus "nullable: null on creation"
        OrderStatus toStatus
        DateTime createdAt
    }
```

### In simple words

- A **User** creates **Orders** and makes status changes (**OrderEvents**).
- A **Category** has many **MenuItems**.
- An **Order** has one or more **OrderLines** (the items in it) and one or more **OrderEvents** (its history).
- Each **OrderLine** points to the **MenuItem** it came from, but it also keeps its own copy of the name and price.

### Enums (fixed lists of values)

| Enum | Values |
|---|---|
| `Role` | MANAGER, CASHIER, KITCHEN, FULFILMENT |
| `OrderStatus` | PENDING, ACCEPTED, PREPARING, READY, COMPLETED, CANCELLED |
| `LineStatus` | PENDING, READY |

### Keys and indexes that protect the rules

| Constraint | Which rule it protects |
|---|---|
| `Order.requestId` unique | Sending the same order again, even at the same moment, cannot make a second order |
| `Order.reference` unique | Every receipt number is different |
| `Category.name` unique | No two categories with the same name, even if two managers add it at the same time |
| `User.email` unique | One account per email |
| Foreign keys (`ON DELETE RESTRICT`) | You cannot delete a menu item, user or order that something else points to, so the history never loses its data |
| Index `(status, acceptedAt)` | Kitchen queue: filter by status and sort by accepted time |
| Index `(status, completedAt)` | Daily report: find the completed orders in a day |

### Notes

- `User` is not in the brief's list of models. I needed it for login, permissions, and to know who made each history row.
- `OrderLine.itemName` and `OrderLine.unitPrice` are copies, not links. They never change after the order is made.
  `MenuItem.price` is today's price. More about this in [Price snapshot design](#price-snapshot-design).

## Permission matrix (who can do what)

The server checks every rule on this page on every request. Roles are checked with `requireRole` in `lib/auth.ts`, and
status changes use the table in `app/api/orders/[id]/status/route.ts`. The screens only hide the buttons a role cannot
use. That is just to make the screens easier to use, it is not the security.

✅ = allowed. ❌ = refused with 403. If you are not logged in at all, you get 401 everywhere except login.

### Endpoints

| Action | Endpoint | Cashier | Kitchen | Fulfilment | Manager |
|---|---|:-:|:-:|:-:|:-:|
| Sign in | `POST /api/login` | ✅ | ✅ | ✅ | ✅ |
| See the menu (with disabled items) | `GET /api/menu` | ✅ | ✅ | ✅ | ✅ |
| Create an order | `POST /api/orders` | ✅ | ❌ | ❌ | ❌ |
| See the kitchen queue | `GET /api/kitchen/queue` | ❌ | ✅ | ✅ | ✅ |
| Mark an item ready | `PATCH /api/orders/{id}/lines/{lineId}` | ❌ | ✅ | ❌ | ❌ |
| Daily report | `GET /api/reports/daily` | ❌ | ❌ | ❌ | ✅ |
| Add a category | `POST /api/categories` | ❌ | ❌ | ❌ | ✅ |
| Add a menu item | `POST /api/menu-items` | ❌ | ❌ | ❌ | ✅ |
| Change price / name / availability | `PATCH /api/menu-items/{id}` | ❌ | ❌ | ❌ | ✅ |

### Order status changes (`PATCH /api/orders/{id}/status`)

| Change | Cashier | Kitchen | Fulfilment | Manager |
|---|:-:|:-:|:-:|:-:|
| PENDING → ACCEPTED | ❌ | ✅ | ❌ | ❌ |
| ACCEPTED → PREPARING | ❌ | ✅ | ❌ | ❌ |
| PREPARING → READY (all items ready) | ❌ | ✅ | ❌ | ❌ |
| READY → COMPLETED | ❌ | ❌ | ✅ | ❌ |
| PENDING → CANCELLED | ❌ | ❌ | ❌ | ✅ |
| ACCEPTED → CANCELLED | ❌ | ❌ | ❌ | ✅ |

Any change that is not in this table is refused with **409** for every role. For example: skipping a step, going
backwards, changing a COMPLETED or CANCELLED order, or cancelling after cooking has started.

### Screens

| Screen | Cashier | Kitchen | Fulfilment | Manager |
|---|:-:|:-:|:-:|:-:|
| `/cashier` | ✅ | — | — | — |
| `/kitchen` | → `/cashier` | ✅ | ✅ | ✅ |
| `/manager/menu`, `/manager/reports` | → `/cashier` | → `/kitchen` | → `/kitchen` | ✅ |

If someone opens another role's screen, they are sent to their own screen (→). This is only for convenience. The API
says no to the actions anyway.

## Price snapshot design

### The problem

The manager can change a menu price at any time. But an order that was already placed must keep the price it was sold
at. Its receipt, its saved total and every daily report that includes it should never change later.

Also, I cannot trust the browser. Someone can send any total or price they want (for example with Postman).

### My solution

1. **There are two kinds of price.**
   - `MenuItem.price` is today's price. The manager can change it.
   - `OrderLine.unitPrice` is a copy made when the order is created. It is never updated after that.

   The name works the same way: `OrderLine.itemName` is a copy of `MenuItem.name`.

2. **The server works out the price of every order** (`POST /api/orders` in `app/api/orders/route.ts`). The request
   only has `menuItemId` and `quantity`. Inside one database transaction, the server:
   - reads the items from the database, and refuses unknown or unavailable ones (400),
   - copies each item's current `name` and `price` into the new order line,
   - calculates `total = sum of (unitPrice × quantity)` using `Prisma.Decimal`, so there are no rounding mistakes,
   - saves the order, its lines and its first history row together.

   If the request has a `total`, `price` or `unitPrice` field, it is ignored.

3. **Money columns are `Decimal(10,2)`**, not floating point numbers. They are sent to the browser as strings like
   `"150.00"`. The manager's price box allows at most 2 decimals, so nothing gets rounded without anyone noticing.

4. **After the order is created, everything reads the snapshot.** The receipt, the kitchen queue and the daily report
   use `Order.total` and `OrderLine.unitPrice`, never `MenuItem.price`. The daily revenue adds up the saved `Order.total`
   of completed orders.

5. **Menu items are disabled, never deleted.** So old order lines always point to an item that still exists. (The
   foreign key is `ON DELETE RESTRICT`.)

### Example

| Step | Chicken Rice on the menu | Line in order ORD-0060 | ORD-0060 total |
|---|---|---|---|
| Cashier orders 2 × Chicken Rice (150) + 1 × Beef Burger (200) | 150.00 | 150.00 × 2 | **500.00** |
| Manager changes Chicken Rice to 170 | 170.00 | 150.00 × 2 (no change) | **500.00** |
| A new order with 2 × Chicken Rice + 1 × Beef Burger | 170.00 | 170.00 × 2 | 540.00 |
| Daily report after ORD-0060 is completed | | | revenue includes **500.00** |

This really happened in the app. It is the report in [Sample daily summary](#sample-daily-summary): the price was
changed to 170 after ORD-0060 was completed, and the report still shows 500.00.

### How I tested it

| Test | What it checks |
|---|---|
| AC-01 | After the price changes to 999, the saved order total and the line's `unitPrice` and `itemName` in the database stay the same. A new order uses 999. |
| AC-02a | A fake `total: 1` and a fake line price are ignored. Both the response and the database have 500.00. |
| AC-04b | The report revenue is the same as the sum of the listed orders' saved totals, and the same as the database sum of completed order totals. |

### Why not just calculate from the menu every time?

If I worked out totals from `MenuItem.price` every time, old receipts and old reports would change whenever a price
changes. And if an item was renamed or deleted, old orders would break. Copying the price and name when the order is
made costs only two extra columns per line, and it removes this whole kind of bug.

## Test evidence

I wrote each test in the format from section 8 of the brief: test ID, preconditions, action/input, expected result,
actual result, pass/fail.

### How to run the tests

```powershell
# Terminal 1 (MySQL must be running in XAMPP)
npm run dev

# Terminal 2
npm test
```

What `npm test` does: first it checks that the app is running, then it runs `prisma db seed` (this resets the dev
database), then it runs `tests/*.test.ts` with Node's built-in test runner, one file at a time.

Every test that changes data checks two things: the HTTP response, **and** the database (read with Prisma) before and
after the action. The concurrency tests send their requests at the same time from separate logins.

**Last run:** 2026-12-26 09:02 UTC, Node 24.22.1, MariaDB 10.11.16 (XAMPP). **9 tests, 9 passed, 0 failed.**

```
✔ AC-04a an order cannot become READY while a line is still pending (563.5929ms)
✔ AUTH the API refuses actions by the wrong role (403) or without login (401) (286.6767ms)
✔ CONC two kitchen sessions accept the same order at once: exactly one succeeds (241.8535ms)
✔ AC-01 changing a menu price after ordering does not change the stored order (432.1979ms)
✔ AC-02a a tampered client total is ignored; the server calculates 500.00 (32.612ms)
✔ AC-02b an unavailable item is rejected and no order row is created (31.8655ms)
✔ AC-03a submitting the same request again returns the same order (51.8697ms)
✔ AC-03b five parallel submits with one requestId create exactly one order (282.485ms)
✔ AC-04b the daily report counts completed orders and excludes cancelled ones (870.0387ms)
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

### Automated tests

| Test ID | File | Preconditions | Action / input | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|---|
| AC-01 | `tests/orders.test.ts` | Demo menu loaded; cashier and manager logged in | Cashier orders 2 × Chicken Rice + 1 × Beef Burger. Manager changes the Chicken Rice price to 999.00. Cashier orders 1 × Chicken Rice. The price is put back to 150.00 at the end. | First order 201 with total 500.00. Price change 200. In the database, the first order's total is still 500.00 and its Chicken Rice line still has `unitPrice` 150.00 and `itemName` "Chicken Rice". The new order's total is 999.00. | As expected | Pass |
| AC-02a | `tests/orders.test.ts` | Demo menu loaded; cashier logged in | POST /api/orders with `total: 1`, a fake line `unitPrice: 1`, and 2 × Chicken Rice + 1 × Beef Burger | 201. Response total 500.00. Database order total 500.00. | As expected | Pass |
| AC-02b | `tests/orders.test.ts` | Veg Pasta is disabled by the seed; number of orders noted | POST /api/orders with 1 × Veg Pasta | 400 "Some menu items are not available". Number of orders in the database is the same. No order with that requestId. | As expected | Pass |
| AC-03a | `tests/orders.test.ts` | Cashier logged in | The same body (same requestId) sent twice, one after the other | First 201, second 200 with `duplicate: true` and the same order id and reference. Exactly 1 order in the database with that requestId. | As expected | Pass |
| AC-03b | `tests/orders.test.ts` | Cashier logged in | 5 identical POSTs with one requestId, all sent at the same time | All are 200 or 201, and exactly one is 201. All return the same order id. The database has 1 order, 1 line and 1 history row for that requestId. | As expected | Pass |
| AC-04a | `tests/kitchen.test.ts` | A new demo order moved to PREPARING; first line READY, second line PENDING; number of history rows noted | Kitchen sets the status to READY. Then marks the second line ready and tries again. | 409 "…not ready yet…". Status in the database is still PREPARING. No new history row. After the last line is ready, trying again gives 200 READY. | As expected | Pass |
| AC-04b | `tests/report.test.ts` | Today's report noted | Order A goes all the way to COMPLETED. Order B is cancelled by the manager. The report is loaded again. | completedCount +1. Revenue +500.00. A is in the list, B is not. cancelledCount +1. Revenue = sum of the listed totals = database sum of the day's completed totals. | As expected | Pass |
| AUTH | `tests/kitchen.test.ts` | A new PENDING order; all roles logged in | Cashier → ACCEPTED; kitchen → CANCELLED; kitchen POST /orders; cashier POST /categories; kitchen GET /reports/daily; cashier GET /kitchen/queue; manager marks a line; no cookie GET /menu and PATCH status | Every wrong role gets 403. Requests with no cookie get 401. The order in the database is still PENDING with 1 history row. | As expected | Pass |
| CONC | `tests/kitchen.test.ts` | A new PENDING order; two separate kitchen logins | Both logins set the status to ACCEPTED at the same time | One 200 and one 409. Status in the database is ACCEPTED. Exactly one ACCEPTED history row. | As expected | Pass |

### Checks I did by hand in the browser (UI)

These check what the screens do, which the API tests cannot see. I did them in the browser myself. To repeat them, run
`npx prisma db seed` first and log in again.

| Test ID | Preconditions | Action | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|
| UI-01 | Logged out | Open http://localhost:3000 | Goes to /login | Only checked with an HTTP request (307 → /login); not opened in a browser yet | Not tested yet |
| UI-02 | Demo users | Log in as each role | Cashier → /cashier; kitchen, fulfilment, manager → /kitchen | As expected | Pass |
| UI-03 | Cashier screen | Look at Veg Pasta | Greyed out with a "Not available" badge, Add does not work | As expected | Pass |
| UI-04 | Cashier screen | Add 2 Chicken Rice + 1 Beef Burger, place the order | Receipt shows the order number, items, total 500.00 and "Payment simulated" | As expected | Pass |
| UI-05 | Items in the cart | Refresh the page | The cart is still there | As expected | Pass |
| UI-06 | Items in the cart | Double-click Place order quickly | One receipt; one order in the database | As expected | Pass |
| UI-07 | Chicken Rice in the cart | Manager disables Chicken Rice, then cashier places the order | Error shown, cart kept, Chicken Rice crossed out in red in the cart, Place order disabled until it is removed | As expected | Pass |
| UI-08 | Kitchen screen, PREPARING order with one item ready | Look at the Order ready button | Disabled until every item is ready | As expected | Pass |
| UI-09 | Two windows (normal + incognito) | Cashier places an order | It shows up on the kitchen screen within 10 seconds | As expected | Pass |
| UI-10 | Kitchen screen | Open History, wait for a refresh | History shows time, from → to and who did it, and stays open | As expected | Pass |
| UI-11 | Logged in as fulfilment / manager | Look at the order cards | Fulfilment only sees Complete on READY orders; manager only sees Cancel on PENDING/ACCEPTED orders | As expected | Pass |
| UI-12 | Logged in as kitchen | Open /manager/reports | Sent back to /kitchen | As expected | Pass |
| UI-13 | Manager menu screen | Add item "Ice Cream" with price -5 | The server's price error is shown, nothing is added | As expected | Pass |
| UI-14 | Manager menu screen | Change Chicken Rice to 170 after an order was placed | The old order is still 500.00 in the kitchen queue and report; a new order is 540.00 | As expected | Pass |
| UI-15 | Manager reports | Complete one order, cancel another, refresh | Revenue only includes the completed order; the note lists the cancelled one as not included | As expected | Pass |
| UI-16 | Kitchen screen, some completed orders | Status filter → COMPLETED | Only completed orders are listed | As expected | Pass |
| UI-17 | Manager reports | Change the date to yesterday | 0 completed, 0.00 revenue | As expected | Pass |
| UI-18 | Kitchen screen | Date filter → today, then another day | Only orders created on that business day | Not tested yet (I only checked the date filter through the API) | Not tested yet |
| UI-19 | Kitchen screen, two or more waiting orders | Look at the waiting times | The longest-waiting order is highlighted in red | Not tested yet | Not tested yet |
| UI-20 | Manager menu screen | Change an existing item's price to -5 and save | The server's price error is shown, the old price stays | Not tested yet | Not tested yet |

### Other checks

| Check | Command | Result (2026-12-26) |
|---|---|---|
| Type check | `npx tsc --noEmit` | No errors |
| Lint | `npx eslint app lib tests prisma` | No errors (`npm run lint` also checks the `.devin/` folder, which is not part of the app; see [Running the tests](#running-the-tests)) |

### Failed or unfinished tests

Nothing failed in the last run. The rows marked "Not tested yet" have not been checked by hand yet. There are no
automated UI tests (see [Known limitations](#known-limitations)), so the screens are covered by the hand checks above.

## Requirement to test mapping

This page links each requirement in the brief to the test that checks it. The test IDs are from
[Test evidence](#test-evidence):

- `AC-*`, `AUTH` and `CONC` are automated API tests (run with `npm test`).
- `UI-*` are checks I did by hand in the browser.

### Section 2: Functional requirements

| Brief | Requirement | Where I built it | Checked by |
|---|---|---|---|
| 2.1 | Manager creates categories and items with a name, price and availability | `POST /api/categories`, `POST/PATCH /api/menu-items`, `/manager/menu` | AUTH (manager only), UI-13, UI-14 |
| 2.1 | Cashier browses available items and adds quantities to a cart | `/cashier` | UI-03, UI-04 |
| 2.1 | Unavailable items are disabled in the UI and checked again when the order is sent | `/cashier`, `POST /api/orders` | UI-03, AC-02b |
| 2.1 | Price and quantity are worked out again by the backend; the browser's total is not trusted | `POST /api/orders` | AC-02a |
| 2.2 | Item names, unit prices and quantities never change after ordering; order number | `OrderLine` snapshot, `ORD-` number | AC-01, AC-02a |
| 2.2 | Keep the cart until the order is confirmed | `/cashier` (localStorage) | UI-05, UI-07 |
| 2.2 | Sending again is handled with a request ID that stays the same | `requestId` unique + returning the saved order | AC-03a, AC-03b, UI-06 |
| 2.2 | No real payments; the receipt comes from the order the server saved | `/cashier` receipt | UI-04 |
| 2.2 | Refuse items that were disabled after the cart was loaded | `POST /api/orders` | AC-02b, UI-07 |
| 2.3 | Kitchen sees accepted orders sorted by accepted time, with quantities and item status | `GET /api/kitchen/queue`, `/kitchen` | UI-09, the queue example in API documentation |
| 2.3 | Pending → Accepted → Preparing; mark each item ready | Status and line endpoints | AC-04a, AC-04b |
| 2.3 | Ready only when every item is ready | Status endpoint | AC-04a, UI-08 |
| 2.3 | Fulfilment marks the order completed | READY → COMPLETED saves `completedAt` | AC-04b |
| 2.3 | Only the right person can cancel, and only before cooking starts | Status table (manager, PENDING/ACCEPTED) | AUTH, AC-04b, UI-11 |
| 2.3 | History of who changed the status and when | `OrderEvent`, History panel | AC-03b (1 row when created), AC-04a, CONC, UI-10 |
| 2.4 | Queue filters by status and date; longest wait highlighted | `GET /api/kitchen/queue`, `/kitchen` | UI-16 (status filter); UI-18 (date filter) and UI-19 (highlight): **Not tested yet** |
| 2.4 | Completed count and revenue for a business day, from saved snapshots, with a written timezone | `GET /api/reports/daily`, `lib/business-time.ts`, [Business timezone](#business-timezone) | AC-04b, UI-15 |
| 2.4 | Show price change, double submit, Ready too early, cancelled not counted | The whole flow | AC-01, AC-03a/b, AC-04a, AC-04b |

### Section 3: Mandatory scope

| # | Requirement | Checked by |
|---|---|---|
| 01 | Menu and category management; cart and order creation with snapshots worked out by the server | AC-01, AC-02a, UI-14 |
| 02 | Six statuses with the allowed roles and changes | AC-04a, AUTH, CONC |
| 03 | Kitchen queue sorted by accepted time, filters, order details, mark item ready | AC-04a, UI-08, UI-09, UI-10 |
| 04 | No orders for disabled items, no duplicate orders, cancel rules before cooking | AC-02b, AC-03a, AC-03b, AUTH, AC-04b |
| 05 | Daily counts and revenue from completed orders, a set timezone, simulated payment | AC-04b, UI-04, UI-15 |

### Section 6: Acceptance criteria

| # | Criterion | Checked by |
|---|---|---|
| 01 | Changing menu prices after an order is made does not change saved totals | AC-01, UI-14 |
| 02 | A fake total from the browser is ignored; unavailable items are refused | AC-02a, AC-02b |
| 03 | Sending again or refreshing does not make a second order | AC-03a, AC-03b, UI-05, UI-06 |
| 04 | No Ready while some items are not done; the report does not count cancelled orders | AC-04a, AC-04b, UI-08, UI-15 |

### Section 7: End-to-end demonstration

| Requirement | Checked by |
|---|---|
| Fake total, double submit, unavailable item | AC-02a, AC-03a, AC-03b, AC-02b |
| One item ready, then trying Ready too early | AC-04a |
| Daily revenue compared with the saved order totals | AC-04b |
| Tests that change data check the response and the database before and after | AC-01, AC-02b, AC-03b, AC-04a, AUTH, CONC |
| Requests at the same time from separate logins; a refused request leaves nothing half-saved | AC-03b, CONC |
| Permissions checked through the API and the UI | AUTH (API), UI-02, UI-11, UI-12 (UI) |

## Sample daily summary

This is a real report from the app for **2026-12-26** (business timezone Asia/Kolkata). I took it from
`GET /api/reports/daily` while logged in as the manager.

### What happened that day (after running `npx prisma db seed`)

1. The seed made ORD-0001 (PENDING, 500.00) and ORD-0002, which the manager had cancelled (190.00).
2. The cashier placed ORD-0060: 2 × Chicken Rice at 150.00 + 1 × Beef Burger at 200.00 = **500.00**. It was sent with
   a fake `total: 1`, which the server ignored.
3. The kitchen accepted it, started preparing, marked both items ready and set it to READY. Fulfilment completed it.
4. **After that**, the manager changed the Chicken Rice price to **170.00**.

### The report

| Business day | 2026-12-26 (2026-12-25 18:30 UTC to 2026-12-26 18:30 UTC) |
|---|---|
| Completed orders | **1** |
| Revenue | **500.00** |

| Order | Completed at (Asia/Kolkata) | Saved total |
|---|---|---|
| ORD-0060 | 14:32 | 500.00 |
| **Total** | | **500.00** |

Not counted in revenue: **1 cancelled order (190.00)**.

### The API response

```json
{
  "date": "2026-12-26",
  "timeZone": "Asia/Kolkata",
  "range": { "start": "2026-12-25T18:30:00.000Z", "end": "2026-12-26T18:30:00.000Z" },
  "completedCount": 1,
  "revenue": "500.00",
  "completedOrders": [
    { "id": 60, "reference": "ORD-0060", "completedAt": "2026-12-26T09:02:04.622Z", "total": "500.00" }
  ],
  "notIncludedInRevenue": {
    "note": "Cancelled orders are shown for information only and are not part of revenue.",
    "cancelledCount": 1,
    "cancelledValue": "190.00"
  }
}
```

### What this shows

- **Revenue uses the saved total.** The price changed to 170.00 before I looked at this report, but revenue is still
  500.00, the total saved on the order. With today's price it would have been 540.00.
- **Cancelled orders are not counted.** ORD-0002 (190.00) is shown on its own and not added.
- **Only completed orders count.** ORD-0001 is still PENDING, so it is not in the list.
- **Check:** the listed saved totals add up to 500.00, which is the same as the revenue.

The database migrations are in `prisma/migrations/`, the schema is `prisma/schema.prisma`, and the demo data is in
`prisma/seed.ts`.

## Use of AI

I used an AI assistant (Claude, by Anthropic) while building this project. It helped me understand concepts, write code
and documents, and come up with tests. I went through every file myself, made sure I understand it, ran the type checker
and the linter, tested every endpoint by hand with Postman and in the browser, and checked the behaviour with the
automated tests above. My design decisions, assumptions and limitations are written in this README.
