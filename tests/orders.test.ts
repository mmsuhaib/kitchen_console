// Order intake: snapshots, server-side totals, unavailable items, duplicate submits.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { api, login, menuItemId, newRequestId, placeDemoOrder, prisma } from "./helpers";

let cashier: string;
let manager: string;

before(async () => {
  [cashier, manager] = await Promise.all([login("cashier"), login("manager")]);
});

after(async () => {
  await prisma.$disconnect();
});

test("AC-01 changing a menu price after ordering does not change the stored order", async () => {
  const order = await placeDemoOrder(cashier, "ac01");
  assert.equal(order.total, "500.00");

  const chicken = await menuItemId("Chicken Rice");
  try {
    // Manager raises the price after the order was placed.
    const change = await api("PATCH", `/api/menu-items/${chicken}`, manager, { price: "999.00" });
    assert.equal(change.status, 200);

    // Database: the order total and the line snapshot are exactly as before.
    const stored = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { total: true, lines: { where: { menuItemId: chicken }, select: { unitPrice: true, itemName: true } } },
    });
    assert.equal(stored.total.toFixed(2), "500.00");
    assert.equal(stored.lines[0].unitPrice.toFixed(2), "150.00");
    assert.equal(stored.lines[0].itemName, "Chicken Rice");

    // A new order uses the new price.
    const newOrder = await api("POST", "/api/orders", cashier, {
      requestId: newRequestId("ac01-new"),
      items: [{ menuItemId: chicken, quantity: 1 }],
    });
    assert.equal(newOrder.status, 201);
    assert.equal(newOrder.body.order.total, "999.00");
  } finally {
    // Put the demo price back for the other tests.
    await api("PATCH", `/api/menu-items/${chicken}`, manager, { price: "150.00" });
  }
});

test("AC-02a a tampered client total is ignored; the server calculates 500.00", async () => {
  const [chicken, burger] = await Promise.all([menuItemId("Chicken Rice"), menuItemId("Beef Burger")]);
  const requestId = newRequestId("ac02a");

  const response = await api("POST", "/api/orders", cashier, {
    requestId,
    total: 1, // forged
    items: [
      { menuItemId: chicken, quantity: 2, unitPrice: 1 }, // forged price is ignored too
      { menuItemId: burger, quantity: 1 },
    ],
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.order.total, "500.00");
  const stored = await prisma.order.findUniqueOrThrow({ where: { requestId }, select: { total: true } });
  assert.equal(stored.total.toFixed(2), "500.00");
});

test("AC-02b an unavailable item is rejected and no order row is created", async () => {
  const pasta = await menuItemId("Veg Pasta"); // disabled in the seed
  const requestId = newRequestId("ac02b");
  const ordersBefore = await prisma.order.count();

  const response = await api("POST", "/api/orders", cashier, {
    requestId,
    items: [{ menuItemId: pasta, quantity: 1 }],
  });

  assert.equal(response.status, 400);
  assert.match(response.body.error, /not available/);
  assert.equal(await prisma.order.count(), ordersBefore, "no order may be saved");
  assert.equal(await prisma.order.findUnique({ where: { requestId } }), null);
});

test("AC-03a submitting the same request again returns the same order", async () => {
  const chicken = await menuItemId("Chicken Rice");
  const body = { requestId: newRequestId("ac03a"), items: [{ menuItemId: chicken, quantity: 1 }] };

  const first = await api("POST", "/api/orders", cashier, body);
  const second = await api("POST", "/api/orders", cashier, body); // e.g. a refresh or a retry

  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(second.body.duplicate, true);
  assert.equal(second.body.order.id, first.body.order.id);
  assert.equal(second.body.order.reference, first.body.order.reference);
  assert.equal(await prisma.order.count({ where: { requestId: body.requestId } }), 1);
});

test("AC-03b five parallel submits with one requestId create exactly one order", async () => {
  const lemonade = await menuItemId("Lemonade");
  const body = { requestId: newRequestId("ac03b"), items: [{ menuItemId: lemonade, quantity: 1 }] };

  const responses = await Promise.all(Array.from({ length: 5 }, () => api("POST", "/api/orders", cashier, body)));

  for (const response of responses) {
    assert.ok([200, 201].includes(response.status), `unexpected status ${response.status}`);
  }
  assert.equal(responses.filter((r) => r.status === 201).length, 1, "exactly one request creates the order");
  assert.equal(new Set(responses.map((r) => r.body.order.id)).size, 1, "all get the same order");

  // Database: one order, with one set of lines and one creation event.
  const stored = await prisma.order.findMany({
    where: { requestId: body.requestId },
    select: { _count: { select: { lines: true, events: true } } },
  });
  assert.equal(stored.length, 1);
  assert.equal(stored[0]._count.lines, 1);
  assert.equal(stored[0]._count.events, 1);
});
