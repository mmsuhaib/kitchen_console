// Kitchen workflow: the Ready rule, permissions, and two staff acting at once.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { api, login, markLineReady, placeDemoOrder, prisma, setStatus } from "./helpers";

let cashier: string;
let kitchen: string;
let manager: string;

before(async () => {
  [cashier, kitchen, manager] = await Promise.all([login("cashier"), login("kitchen"), login("manager")]);
});

after(async () => {
  await prisma.$disconnect();
});

test("AC-04a an order cannot become READY while a line is still pending", async () => {
  const order = await placeDemoOrder(cashier, "ac04a");
  await setStatus(kitchen, order.id, "ACCEPTED");
  await setStatus(kitchen, order.id, "PREPARING");
  await markLineReady(kitchen, order.id, order.lines[0].id); // second line stays PENDING

  const eventsBefore = await prisma.orderEvent.count({ where: { orderId: order.id } });

  const response = await api("PATCH", `/api/orders/${order.id}/status`, kitchen, { status: "READY" });

  assert.equal(response.status, 409);
  assert.match(response.body.error, /not ready/);
  // Database: nothing changed.
  const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
  assert.equal(stored.status, "PREPARING");
  assert.equal(await prisma.orderEvent.count({ where: { orderId: order.id } }), eventsBefore, "no history row");

  // Once the last line is ready, READY is allowed.
  await markLineReady(kitchen, order.id, order.lines[1].id);
  const retry = await api("PATCH", `/api/orders/${order.id}/status`, kitchen, { status: "READY" });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.order.status, "READY");
});

test("AUTH the API refuses actions by the wrong role (403) or without login (401)", async () => {
  const order = await placeDemoOrder(cashier, "auth");

  // Cashier tries the kitchen's move.
  const accept = await api("PATCH", `/api/orders/${order.id}/status`, cashier, { status: "ACCEPTED" });
  assert.equal(accept.status, 403);
  // Kitchen tries the manager's move.
  const cancel = await api("PATCH", `/api/orders/${order.id}/status`, kitchen, { status: "CANCELLED" });
  assert.equal(cancel.status, 403);
  // Database: the order and its history are untouched.
  const stored = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    select: { status: true, _count: { select: { events: true } } },
  });
  assert.equal(stored.status, "PENDING");
  assert.equal(stored._count.events, 1);

  // Other role-only endpoints.
  assert.equal((await api("POST", "/api/orders", kitchen, { requestId: "x", items: [] })).status, 403);
  assert.equal((await api("POST", "/api/categories", cashier, { name: "Nope" })).status, 403);
  assert.equal((await api("GET", "/api/reports/daily", kitchen)).status, 403);
  assert.equal((await api("GET", "/api/kitchen/queue", cashier)).status, 403);
  assert.equal((await api("PATCH", `/api/orders/${order.id}/lines/${order.lines[0].id}`, manager, { status: "READY" })).status, 403);

  // No login at all.
  assert.equal((await api("GET", "/api/menu")).status, 401);
  assert.equal((await api("PATCH", `/api/orders/${order.id}/status`, undefined, { status: "ACCEPTED" })).status, 401);
});

test("CONC two kitchen sessions accept the same order at once: exactly one succeeds", async () => {
  const order = await placeDemoOrder(cashier, "conc");
  // Two independent sessions, like two cooks on two screens.
  const [cookA, cookB] = await Promise.all([login("kitchen"), login("kitchen")]);

  const [a, b] = await Promise.all([
    api("PATCH", `/api/orders/${order.id}/status`, cookA, { status: "ACCEPTED" }),
    api("PATCH", `/api/orders/${order.id}/status`, cookB, { status: "ACCEPTED" }),
  ]);

  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  // Database: accepted once, one history row for it.
  const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
  assert.equal(stored.status, "ACCEPTED");
  assert.equal(await prisma.orderEvent.count({ where: { orderId: order.id, toStatus: "ACCEPTED" } }), 1);
});
