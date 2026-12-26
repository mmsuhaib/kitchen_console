// Shared tools for the API tests.
// "dotenv/config" must load first, so lib/prisma.ts can find DATABASE_URL.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";

export { prisma };

export const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
export const DEMO_PASSWORD = "demo1234"; // same as prisma/seed.ts

export type Role = "cashier" | "kitchen" | "fulfilment" | "manager";

// Logs in like the browser does and returns the session cookie ("session=...").
// Each call is a separate, independent session.
export async function login(role: Role): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `${role}@demo.test`, password: DEMO_PASSWORD }),
  });
  if (response.status !== 200) {
    throw new Error(`Login as ${role} failed with ${response.status}. Did the seed run?`);
  }
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith("session="));
  if (!cookie) throw new Error(`Login as ${role} returned no session cookie`);
  return cookie.split(";")[0]; // keep only "session=<value>"
}

// Sends one request and returns the status code and the parsed JSON body.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(method: string, path: string, cookie?: string, body?: unknown): Promise<{ status: number; body: any }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(cookie && { Cookie: cookie }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

// A requestId nobody has used yet.
export function newRequestId(label: string): string {
  return `test-${label}-${randomUUID()}`;
}

// Menu item ids change on every seed, so look them up by name.
export async function menuItemId(name: string): Promise<number> {
  const item = await prisma.menuItem.findFirstOrThrow({ where: { name }, select: { id: true } });
  return item.id;
}

// Places the demo order 2 x Chicken Rice (150) + 1 x Beef Burger (200) = 500.
export async function placeDemoOrder(cashier: string, label: string) {
  const [chicken, burger] = await Promise.all([menuItemId("Chicken Rice"), menuItemId("Beef Burger")]);
  const response = await api("POST", "/api/orders", cashier, {
    requestId: newRequestId(label),
    items: [
      { menuItemId: chicken, quantity: 2 },
      { menuItemId: burger, quantity: 1 },
    ],
  });
  if (response.status !== 201) {
    throw new Error(`Could not place the demo order: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.order as { id: number; reference: string; total: string; lines: { id: number }[] };
}

// Moves an order to a status through the API, failing loudly if refused.
export async function setStatus(cookie: string, orderId: number, status: string) {
  const response = await api("PATCH", `/api/orders/${orderId}/status`, cookie, { status });
  if (response.status !== 200) {
    throw new Error(`Could not set order ${orderId} to ${status}: ${response.status} ${JSON.stringify(response.body)}`);
  }
}

export async function markLineReady(kitchen: string, orderId: number, lineId: number) {
  const response = await api("PATCH", `/api/orders/${orderId}/lines/${lineId}`, kitchen, { status: "READY" });
  if (response.status !== 200) {
    throw new Error(`Could not mark line ${lineId} ready: ${response.status} ${JSON.stringify(response.body)}`);
  }
}
