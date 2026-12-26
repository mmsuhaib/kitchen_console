# Requirement to test mapping

Test IDs refer to [test-evidence.md](test-evidence.md): `AC-*`, `AUTH`, `CONC` are automated API
tests (`npm test`); `UI-*` are manual browser checks.

## §2 Functional requirements

| Brief | Requirement | Where it is implemented | Proven by |
|---|---|---|---|
| 2.1 | Manager creates categories and items with name, price, availability | `POST /api/categories`, `POST/PATCH /api/menu-items`, `/manager/menu` | AUTH (manager-only), UI-13, UI-14 |
| 2.1 | Cashier browses available items and adds quantities to a cart | `/cashier` | UI-03, UI-04 |
| 2.1 | Unavailable items disabled in the UI and validated on submission | `/cashier`, `POST /api/orders` | UI-03, AC-02b |
| 2.1 | Price and quantity recalculated by the backend; client totals not authoritative | `POST /api/orders` | AC-02a |
| 2.2 | Immutable item names, unit prices, quantities; order reference | `OrderLine` snapshot, `ORD-` reference | AC-01, AC-02a |
| 2.2 | Preserve the submitted cart until confirmation | `/cashier` (localStorage) | UI-05, UI-07 |
| 2.2 | Repeated submit handled with a stable request ID | `requestId` unique + replay | AC-03a, AC-03b, UI-06 |
| 2.2 | No real payments; receipt from the server-confirmed order | `/cashier` receipt | UI-04 |
| 2.2 | Reject items disabled since the cart was loaded | `POST /api/orders` | AC-02b, UI-07 |
| 2.3 | Kitchen sees accepted orders sorted by acceptance time with quantities and line status | `GET /api/kitchen/queue`, `/kitchen` | UI-09, queue example in api.md |
| 2.3 | Pending → Accepted → Preparing; mark each line ready | Status and line endpoints | AC-04a, AC-04b |
| 2.3 | Ready only when every required line is ready | Status endpoint | AC-04a, UI-08 |
| 2.3 | Fulfilment records completion | READY → COMPLETED sets `completedAt` | AC-04b |
| 2.3 | Only an authorised actor may cancel, before preparation | Transition table (manager, PENDING/ACCEPTED) | AUTH, AC-04b, UI-11 |
| 2.3 | Actor/time history for each transition | `OrderEvent`, History panel | AC-03b (1 row on create), AC-04a, CONC, UI-10 |
| 2.4 | Queue filtered by status and date; longest waiting highlighted | `GET /api/kitchen/queue`, `/kitchen` | UI-16 (status filter); UI-18 (date filter) and UI-19 (highlight): **Not tested yet** |
| 2.4 | Completed count and revenue for a business day, from stored snapshots, documented timezone | `GET /api/reports/daily`, `lib/business-time.ts`, README | AC-04b, UI-15 |
| 2.4 | Demonstrate price change, duplicate submit, premature Ready, cancelled excluded | Whole flow | AC-01, AC-03a/b, AC-04a, AC-04b |

## §3 Mandatory scope

| # | Requirement | Proven by |
|---|---|---|
| 01 | Menu/category management; cart/order creation with server-calculated snapshots | AC-01, AC-02a, UI-14 |
| 02 | Six-status lifecycle with allowed actors and transitions | AC-04a, AUTH, CONC |
| 03 | Kitchen queue sorted by acceptance time, filters, order detail, line ready | AC-04a, UI-08, UI-09, UI-10 |
| 04 | No orders for disabled items, no duplicate orders, cancellation rules before preparation | AC-02b, AC-03a, AC-03b, AUTH, AC-04b |
| 05 | Daily counts and revenue from completed orders, defined timezone, simulated payment | AC-04b, UI-04, UI-15 |

## §6 Acceptance criteria

| # | Criterion | Proven by |
|---|---|---|
| 01 | Modifying menu prices after order creation does not change stored totals | AC-01, UI-14 |
| 02 | A tampered client total is ignored; unavailable items are rejected | AC-02a, AC-02b |
| 03 | Repeated submit or refresh does not create a second order | AC-03a, AC-03b, UI-05, UI-06 |
| 04 | No Ready while mandatory lines are incomplete; dashboard excludes cancelled orders | AC-04a, AC-04b, UI-08, UI-15 |

## §7 End-to-end demonstration

| Requirement | Proven by |
|---|---|
| Forged total, double submit, unavailable item | AC-02a, AC-03a, AC-03b, AC-02b |
| One line ready, then premature Ready | AC-04a |
| Daily revenue compared to completed order snapshots | AC-04b |
| Mutation tests verify response and database before/after | AC-01, AC-02b, AC-03b, AC-04a, AUTH, CONC |
| Concurrency with independent requests/sessions; rejected request leaves no partial change | AC-03b, CONC |
| Authorization through the API and the UI | AUTH (API), UI-02, UI-11, UI-12 (UI) |
