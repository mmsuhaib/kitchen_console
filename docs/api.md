# API documentation

All endpoints are Next.js Route Handlers under `/api` (the brief's `GET /menu` is `GET /api/menu`,
and so on). Request and response bodies are JSON. The examples below were captured from the running
app on 2026-12-26; ids depend on the seed run.

## Conventions

- **Authentication:** `POST /api/login` sets an HTTP-only cookie named `session` (signed with
  HMAC-SHA256, valid for 8 hours). Every other endpoint reads that cookie and re-loads the user and
  role from the database on each request.
- **Money** is always returned as a string with two decimals, e.g. `"150.00"`.
- **Times** are ISO-8601 in UTC, e.g. `"2026-12-26T09:02:00.370Z"`. Business days use
  Asia/Kolkata (see the README).
- **Errors** have the shape `{ "error": "message" }`, sometimes with a `details` object.

| Status | Meaning in this API |
|---|---|
| 200 | OK (also: a repeated order submit that returns the existing order) |
| 201 | Created |
| 400 | The request itself is invalid (bad JSON, missing or wrong field, unknown or unavailable item, invalid date) |
| 401 | Not logged in, or the session cookie is invalid or expired |
| 403 | Logged in, but this role may not do this |
| 404 | The order, line or menu item does not exist |
| 409 | The request is valid but conflicts with the current state (transition not allowed, lines not ready, someone else changed it first, duplicate category name, requestId used by another user) |

## Endpoint summary

| Method | Path | Role | In brief's contract |
|---|---|---|---|
| POST | `/api/login` | anyone | added |
| GET | `/api/menu` | any logged-in user | yes |
| POST | `/api/orders` | CASHIER | yes |
| PATCH | `/api/orders/{id}/status` | depends on the move (see below) | yes |
| PATCH | `/api/orders/{id}/lines/{lineId}` | KITCHEN | yes |
| GET | `/api/kitchen/queue` | KITCHEN, FULFILMENT, MANAGER | yes |
| GET | `/api/reports/daily` | MANAGER | yes |
| POST | `/api/categories` | MANAGER | added |
| POST | `/api/menu-items` | MANAGER | added |
| PATCH | `/api/menu-items/{id}` | MANAGER | added |

### Endpoints added beyond the brief's contract

- **`POST /api/login`**: the brief requires server-enforced actor permissions and sample
  credentials, which need a way to sign in.
- **`POST /api/categories`, `POST /api/menu-items`, `PATCH /api/menu-items/{id}`**: brief §2.1 says
  "Manager creates categories and menu items with price, name and availability" and the acceptance
  criteria require a price change after ordering. The contract lists only `GET /menu`, so these
  three were added for the manager. There is deliberately no delete: past orders refer to menu
  items, so an item is disabled instead.

---

## POST /api/login

Signs in and sets the `session` cookie.

**Request**

```json
{ "email": "cashier@demo.test", "password": "demo1234" }
```

**Response 200** (plus header `Set-Cookie: session=<token>; Path=/; Max-Age=28800; HttpOnly; SameSite=lax`)

```json
{ "user": { "id": 25, "name": "Demo Cashier", "email": "cashier@demo.test", "role": "CASHIER" } }
```

**Errors:** 400 `Request body must be JSON` · 400 `Email and password are required` ·
401 `Invalid email or password` (same message and similar timing for an unknown email and a wrong
password).

---

## GET /api/menu

All categories with all their items, **including disabled ones** (`available: false`), so the
cashier screen can grey them out and the manager can re-enable them. Sorted by name.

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

## POST /api/orders

Creates an order from item ids and quantities. The server looks up every price itself; any `total`
or price sent by the client is ignored. Item names and unit prices are copied into the order lines
(the snapshot). Order, lines and the first history row are saved in one transaction.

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

- `requestId`: required, non-empty, up to 191 characters. Identifies one submit attempt.
- `items`: non-empty; each `menuItemId` at most once; `quantity` a whole number from 1 to 100.
- `total`: ignored (shown here forged as `1`).

**Response 201** (new order; note the server's total)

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

**Response 200** (same `requestId` sent again, e.g. double click, refresh or retry): the same body
with the same order id and `"duplicate": true`. No new order is created. This also holds when the
requests arrive at the same moment: the unique index on `requestId` lets only one insert succeed,
and the others return the winner's order.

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

## PATCH /api/orders/{id}/status

Moves an order to another status. The allowed moves and the role for each are one table in
`app/api/orders/[id]/status/route.ts`:

| From | To | Role | Also |
|---|---|---|---|
| PENDING | ACCEPTED | KITCHEN | sets `acceptedAt` |
| PENDING | CANCELLED | MANAGER | |
| ACCEPTED | PREPARING | KITCHEN | |
| ACCEPTED | CANCELLED | MANAGER | |
| PREPARING | READY | KITCHEN | only if every line is READY |
| READY | COMPLETED | FULFILMENT | sets `completedAt` |
| COMPLETED, CANCELLED | (none) | | final |

The status is changed with a conditional update (only if it is still the status that was read), and
a history row (`OrderEvent`: actor, from, to, time) is written in the same transaction. If two
requests race, one succeeds and the other gets 409 with nothing written.

**Request**

```json
{ "status": "ACCEPTED" }
```

**Response 200** (the full order, including line status and history)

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

## PATCH /api/orders/{id}/lines/{lineId}

Marks one order line as prepared. KITCHEN only; the line must belong to the order; the order must be
PREPARING; lines only move PENDING → READY.

**Request**

```json
{ "status": "READY" }
```

**Response 200**: the full order in the same shape as the status endpoint, e.g. after marking line 87:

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

**Errors:** 400 `status must be "READY"` / bad ids · 401 · 403 (not kitchen) ·
404 `This order has no such line` · 409 `Lines can be marked ready only while the order is PREPARING (it is ACCEPTED)` ·
409 `This line is already ready` · 409 `Someone else marked this line at the same moment. Reload and try again.`

---

## GET /api/kitchen/queue

Orders for the kitchen screen, in two lists:

- `notAccepted`: orders without `acceptedAt` (new orders), oldest `createdAt` first.
- `accepted`: orders with `acceptedAt`, **oldest acceptance first**.

Each order has the same shape as above plus `waitingMinutes` (since `acceptedAt`, or since
`createdAt` if not accepted; `null` for COMPLETED and CANCELLED).

**Query parameters (both optional)**

| Name | Values | Default |
|---|---|---|
| `status` | one of the six statuses | PENDING, ACCEPTED, PREPARING and READY |
| `date` | `YYYY-MM-DD` business day, filters on `createdAt` | any date |

**Example:** `GET /api/kitchen/queue` (trimmed)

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

**Errors:** 400 `status must be one of: ...` · 400 `date must be a real date in the form YYYY-MM-DD`
(also for impossible dates such as `2026-02-30`) · 401 · 403 (cashier).

---

## GET /api/reports/daily

Completed orders and revenue for one business day. Only COMPLETED orders whose `completedAt` falls in
the day count; revenue is the sum of their **stored** totals (never current menu prices). Orders
cancelled that day are listed separately and not included.

**Query parameter:** `date` (`YYYY-MM-DD`, optional; default today in Asia/Kolkata).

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

## POST /api/categories

**Request** `{ "name": "Desserts" }` (trimmed; required; up to 191 characters)

**Response 201** `{ "category": { "id": 20, "name": "Desserts" } }`

**Errors:** 400 `name is required` · 401 · 403 ·
409 `A category named "Desserts" already exists` (the database's unique index also catches two
managers adding the same name at once; names are compared case-insensitively by the database).

---

## POST /api/menu-items

**Request**

```json
{ "name": "Ice Cream", "price": "80", "categoryId": 20, "available": true }
```

- `price`: a string or number greater than 0 with at most 2 decimals and at most 8 digits before
  the point (column `Decimal(10,2)`). `10.555`, `-5`, `"1e3"` are rejected, not rounded.
- `available`: optional boolean, default `true`.

**Response 201** `{ "item": { "id": 46, "name": "Ice Cream", "price": "80.00", "available": true, "categoryId": 20 } }`

**Errors:** 400 `price must be a number with at most 2 decimal places, up to 99999999.99` ·
400 `price must be greater than 0` · 400 `name is required` · 400 `That category does not exist` ·
400 `available must be true or false` · 401 · 403.

---

## PATCH /api/menu-items/{id}

Updates only the fields sent: any of `name`, `price`, `available`, `categoryId`. A price change
affects **new orders only**; existing orders keep their snapshot (see
[price-snapshot-design.md](price-snapshot-design.md)).

**Request** `{ "price": 95, "available": false }`

**Response 200** `{ "item": { "id": 46, "name": "Ice Cream", "price": "95.00", "available": false, "categoryId": 20 } }`

**Errors:** 400 `Send at least one of: name, price, available, categoryId` (empty body or only
unknown fields) · 400 same field errors as POST · 400 `Item id must be a positive whole number` ·
401 · 403 · 404 `Menu item not found`.
