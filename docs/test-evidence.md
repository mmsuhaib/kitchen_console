# Test evidence

Format follows brief §8: test ID, preconditions, action/input, expected result, actual result,
pass/fail.

## How to run

```powershell
# Terminal 1 (MySQL must be running in XAMPP)
npm run dev

# Terminal 2
npm test
```

`npm test` = check the app is reachable → `prisma db seed` (resets the dev database) → run
`tests/*.test.ts` with Node's built-in test runner, one file at a time. Each mutation test checks the
HTTP response **and** reads the database with Prisma before and after the action. Concurrency tests
send their requests in parallel from independent sessions.

**Last recorded run:** 2026-12-26 09:02 UTC, Node 24.22.1, MariaDB 10.11.16 (XAMPP) —
**9 tests, 9 passed, 0 failed.**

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

## Automated tests

| Test ID | File | Preconditions | Action / input | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|---|
| AC-01 | `tests/orders.test.ts` | Seeded menu; cashier and manager signed in | Cashier orders 2 × Chicken Rice + 1 × Beef Burger; manager PATCHes Chicken Rice price to 999.00; cashier orders 1 × Chicken Rice; price restored to 150.00 afterwards | First order 201 with total 500.00; price change 200; in the DB the first order's total stays 500.00 and its Chicken Rice line keeps `unitPrice` 150.00 and `itemName` "Chicken Rice"; new order total 999.00 | As expected | Pass |
| AC-02a | `tests/orders.test.ts` | Seeded menu; cashier signed in | POST /api/orders with `total: 1`, a forged line `unitPrice: 1`, items 2 × Chicken Rice + 1 × Beef Burger | 201; response total 500.00; DB order total 500.00 | As expected | Pass |
| AC-02b | `tests/orders.test.ts` | Veg Pasta disabled by the seed; order count recorded | POST /api/orders with 1 × Veg Pasta | 400 "Some menu items are not available"; DB order count unchanged; no order with that requestId | As expected | Pass |
| AC-03a | `tests/orders.test.ts` | Cashier signed in | Same body (same requestId) POSTed twice in sequence | First 201, second 200 with `duplicate: true` and the same order id and reference; exactly 1 DB order with that requestId | As expected | Pass |
| AC-03b | `tests/orders.test.ts` | Cashier signed in | 5 identical POSTs with one requestId sent in parallel | All 200/201; exactly one 201; all return the same order id; DB has 1 order, 1 line, 1 history row for that requestId | As expected | Pass |
| AC-04a | `tests/kitchen.test.ts` | New demo order moved to PREPARING; first line READY, second PENDING; history count recorded | Kitchen PATCH status READY; then mark second line ready and retry | 409 "…not ready yet…"; DB status still PREPARING; history count unchanged; after the last line, retry gives 200 READY | As expected | Pass |
| AC-04b | `tests/report.test.ts` | Today's report recorded | Order A taken through to COMPLETED; order B cancelled by manager; report fetched again | completedCount +1; revenue +500.00; A listed, B not; cancelledCount +1; revenue = sum of listed totals = DB sum of completed totals for the day | As expected | Pass |
| AUTH | `tests/kitchen.test.ts` | New PENDING order; all roles signed in | Cashier → ACCEPTED; kitchen → CANCELLED; kitchen POST /orders; cashier POST /categories; kitchen GET /reports/daily; cashier GET /kitchen/queue; manager marks a line; no cookie GET /menu and PATCH status | All role mismatches 403; no-cookie requests 401; DB order still PENDING with 1 history row | As expected | Pass |
| CONC | `tests/kitchen.test.ts` | New PENDING order; two separate kitchen sessions | Both sessions PATCH status ACCEPTED in parallel | One 200 and one 409; DB status ACCEPTED; exactly one ACCEPTED history row | As expected | Pass |

## Manual checks (UI)

These cover screen behaviour the API tests cannot see. They were performed in the browser by the
author; repeat them after `npx prisma db seed` and signing in again.

| Test ID | Preconditions | Action | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|
| UI-01 | Signed out | Open http://localhost:3000 | Redirects to /login | HTTP check only (307 → /login); not yet opened in a browser | Not tested yet |
| UI-02 | Seeded users | Sign in as each role | Cashier → /cashier; kitchen, fulfilment, manager → /kitchen | As expected | Pass |
| UI-03 | Cashier screen | Look at Veg Pasta | Greyed out with a "Not available" badge, Add disabled | As expected | Pass |
| UI-04 | Cashier screen | Add 2 Chicken Rice + 1 Beef Burger, place order | Receipt shows reference, lines, total 500.00, "Payment simulated" | As expected | Pass |
| UI-05 | Items in cart | Refresh the page | Cart is still there | As expected | Pass |
| UI-06 | Items in cart | Double-click Place order quickly | One receipt; one order in the database | As expected | Pass |
| UI-07 | Chicken Rice in cart | Disable Chicken Rice (manager), then place order | Error shown, cart kept, Chicken Rice struck through in red in the cart, Place order disabled until it is removed | As expected | Pass |
| UI-08 | Kitchen screen, PREPARING order with one line ready | Look at Order ready | Disabled until every line is ready | As expected | Pass |
| UI-09 | Two windows (normal + incognito) | Cashier places an order | Appears on the kitchen screen within 10 seconds | As expected | Pass |
| UI-10 | Kitchen screen | Open History, wait for a refresh | History shows time, from → to, actor and stays open | As expected | Pass |
| UI-11 | Signed in as fulfilment / manager | Look at the cards | Fulfilment sees only Complete on READY; manager sees Cancel only on PENDING/ACCEPTED | As expected | Pass |
| UI-12 | Signed in as kitchen | Open /manager/reports | Redirected to /kitchen | As expected | Pass |
| UI-13 | Manager menu screen | Add item "Ice Cream" with price -5 | Server's price error shown, nothing added | As expected | Pass |
| UI-14 | Manager menu screen | Change Chicken Rice to 170 after an order was placed | Old order still 500.00 in kitchen queue/report; new order 540.00 | As expected | Pass |
| UI-15 | Manager reports | Complete an order, cancel another, refresh | Revenue includes the completed order only; note lists the cancelled one as not included | As expected | Pass |
| UI-16 | Kitchen screen, some completed orders | Status filter → COMPLETED | Only completed orders listed | As expected | Pass |
| UI-17 | Manager reports | Change the date to yesterday | 0 completed, 0.00 revenue | As expected | Pass |
| UI-18 | Kitchen screen | Date filter → today, then another day | Only orders created on that business day | Not tested yet (date filter checked through the API by hand only) | Not tested yet |
| UI-19 | Kitchen screen, two or more waiting orders | Look at the waiting times | Longest-waiting order highlighted in red | Not tested yet | Not tested yet |
| UI-20 | Manager menu screen | Change an existing item's price to -5 and save | Server's price error shown, old price kept | Not tested yet | Not tested yet |

## Static checks

| Check | Command | Result (2026-12-26) |
|---|---|---|
| Type check | `npx tsc --noEmit` | No errors |
| Lint | `npx eslint app lib tests prisma` | No errors (plain `npm run lint` also scans the unrelated `.devin/` folder; see README) |

## Failed or unfinished tests

No failures at the last recorded run. The rows marked "Not tested yet" above have not been checked
by hand yet. There is no automated UI test suite (see README, Known limitations);
UI behaviour is covered by the manual checks above.
