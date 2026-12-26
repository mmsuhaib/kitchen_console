// Daily report: completed orders only, stored totals, cancelled orders excluded.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "../app/generated/prisma/client";
import { businessDateOf, businessDayRange } from "../lib/business-time";
import { api, login, markLineReady, placeDemoOrder, prisma, setStatus } from "./helpers";

let cashier: string;
let kitchen: string;
let fulfilment: string;
let manager: string;

before(async () => {
  [cashier, kitchen, fulfilment, manager] = await Promise.all([
    login("cashier"),
    login("kitchen"),
    login("fulfilment"),
    login("manager"),
  ]);
});

after(async () => {
  await prisma.$disconnect();
});

async function report() {
  const response = await api("GET", `/api/reports/daily?date=${businessDateOf(new Date())}`, manager);
  assert.equal(response.status, 200);
  return response.body;
}

test("AC-04b the daily report counts completed orders and excludes cancelled ones", async () => {
  const before = await report();

  // Order A goes all the way to COMPLETED.
  const a = await placeDemoOrder(cashier, "ac04b-done");
  await setStatus(kitchen, a.id, "ACCEPTED");
  await setStatus(kitchen, a.id, "PREPARING");
  for (const line of a.lines) await markLineReady(kitchen, a.id, line.id);
  await setStatus(kitchen, a.id, "READY");
  await setStatus(fulfilment, a.id, "COMPLETED");

  // Order B is cancelled by the manager before preparation.
  const b = await placeDemoOrder(cashier, "ac04b-cancel");
  await setStatus(manager, b.id, "CANCELLED");

  const after = await report();

  // Only A was added to revenue; B shows up only in the "not included" part.
  assert.equal(after.completedCount, before.completedCount + 1);
  assert.equal(new Prisma.Decimal(after.revenue).minus(before.revenue).toFixed(2), "500.00");
  assert.ok(after.completedOrders.some((o: { id: number }) => o.id === a.id));
  assert.ok(!after.completedOrders.some((o: { id: number }) => o.id === b.id));
  assert.equal(after.notIncludedInRevenue.cancelledCount, before.notIncludedInRevenue.cancelledCount + 1);

  // Revenue equals the sum of the listed order snapshots...
  const listed = after.completedOrders.reduce(
    (sum: Prisma.Decimal, o: { total: string }) => sum.add(o.total),
    new Prisma.Decimal(0),
  );
  assert.equal(listed.toFixed(2), after.revenue);

  // ...and the sum of COMPLETED order totals stored in the database for that day.
  const range = businessDayRange(after.date)!;
  const stored = await prisma.order.aggregate({
    where: { status: "COMPLETED", completedAt: { gte: range.start, lt: range.end } },
    _sum: { total: true },
    _count: true,
  });
  assert.equal(stored._count, after.completedCount);
  assert.equal((stored._sum.total ?? new Prisma.Decimal(0)).toFixed(2), after.revenue);
});
