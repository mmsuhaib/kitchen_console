# Price snapshot design

## The problem

A menu price can change at any time, but an order that was already placed must keep the price it
was sold at. Its receipt, its stored total and every daily report that includes it must never change
afterwards. The client is also not trusted: a browser can send any total or price it likes.

## The design

1. **Two kinds of price.** `MenuItem.price` is the current price, editable by the manager.
   `OrderLine.unitPrice` is a copy taken when the order is created and never updated afterwards.
   The same applies to the name: `OrderLine.itemName` is a copy of `MenuItem.name`.
2. **The server prices every order** (`POST /api/orders`, `app/api/orders/route.ts`). The request
   carries only `menuItemId` and `quantity`. Inside one database transaction the server:
   - reads the items from the database, rejecting unknown or unavailable ones (400);
   - copies each item's current `name` and `price` into the new order line;
   - calculates `total = Σ unitPrice × quantity` with `Prisma.Decimal` (exact decimal arithmetic);
   - saves the order, its lines and its first history row together.
   Any `total`, `price` or `unitPrice` field in the request is ignored.
3. **Money columns are `Decimal(10,2)`**, never floating point, and are sent to clients as strings
   such as `"150.00"`. The manager's price input must have at most 2 decimals, so nothing is
   silently rounded.
4. **Everything after creation reads the snapshot.** The receipt, the kitchen queue and the daily
   report use `Order.total` and `OrderLine.unitPrice`, never `MenuItem.price`. The daily report's
   revenue is the sum of stored `Order.total` values of completed orders.
5. **Menu items are disabled, not deleted**, so past order lines always still point to an existing
   item (the foreign key is `ON DELETE RESTRICT`).

## Worked example

| Step | MenuItem "Chicken Rice" | Order ORD-0060 line | ORD-0060 total |
|---|---|---|---|
| Cashier orders 2 × Chicken Rice (150) + 1 × Beef Burger (200) | 150.00 | 150.00 × 2 | **500.00** |
| Manager changes Chicken Rice to 170 | 170.00 | 150.00 × 2 (unchanged) | **500.00** |
| A new order for 2 × Chicken Rice + 1 × Beef Burger | 170.00 | 170.00 × 2 | 540.00 |
| Daily report after ORD-0060 is completed | | | revenue includes **500.00** |

This is the real sequence behind [sample-daily-summary.md](sample-daily-summary.md): the price was
changed to 170 after ORD-0060 was completed, and the report still shows 500.00.

## How it is proven

| Test | What it checks |
|---|---|
| AC-01 | After the price changes to 999, the stored order total and the line's `unitPrice`/`itemName` in the database are unchanged; a new order uses 999 |
| AC-02a | A forged `total: 1` and a forged line price are ignored; the response and the database both hold 500.00 |
| AC-04b | Report revenue equals the sum of the listed orders' stored totals and the database sum of completed order totals |

## Why not recalculate from the menu?

Recalculating totals from `MenuItem.price` would make old receipts and past reports change whenever
a price changes, and a deleted or renamed item would break past orders. Copying the price and name
at creation costs two extra columns per line and removes that whole class of bugs.
