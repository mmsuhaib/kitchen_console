# Sample daily summary

A real report produced by the app on **2026-12-26** (business timezone Asia/Kolkata), captured from
`GET /api/reports/daily` signed in as the manager.

## What happened that day (after `npx prisma db seed`)

1. The seed created ORD-0001 (PENDING, 500.00) and ORD-0002, which the manager had cancelled
   (190.00).
2. The cashier placed ORD-0060: 2 × Chicken Rice at 150.00 + 1 × Beef Burger at 200.00 = **500.00**
   (sent with a forged `total: 1`, which was ignored).
3. Kitchen accepted it, started preparing, marked both lines ready and set it READY; fulfilment
   completed it.
4. **Afterwards** the manager changed Chicken Rice to **170.00**.

## Report

| Business day | 2026-12-26 (2026-12-25 18:30 UTC to 2026-12-26 18:30 UTC) |
|---|---|
| Completed orders | **1** |
| Revenue | **500.00** |

| Order | Completed at (Asia/Kolkata) | Stored total |
|---|---|---|
| ORD-0060 | 14:32 | 500.00 |
| **Total** | | **500.00** |

Not included in revenue: **1 cancelled order (190.00)**.

## Raw API response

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

## What it shows

- **Snapshot revenue:** the price change to 170.00 happened before this report was read, yet revenue
  is 500.00, the total stored on the order (at today's price it would be 540.00).
- **Cancelled orders excluded:** ORD-0002 (190.00) is reported separately and not added.
- **Only completed orders count:** ORD-0001 is still PENDING and does not appear.
- **Check:** the sum of the listed stored totals (500.00) equals the revenue.
