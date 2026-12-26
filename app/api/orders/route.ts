import type { NextRequest } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const MAX_QUANTITY_PER_LINE = 100;
const MAX_REQUEST_ID_LENGTH = 191; // size of the requestId column

type OrderItemInput = { menuItemId: number; quantity: number };

// Everything we send back about an order. Built from the stored row,
// so the receipt always shows the snapshot, never today's menu price.
const orderSelect = {
  id: true,
  reference: true,
  requestId: true,
  status: true,
  total: true,
  createdById: true,
  createdAt: true,
  lines: {
    orderBy: { id: "asc" },
    select: { id: true, menuItemId: true, itemName: true, unitPrice: true, quantity: true, status: true },
  },
} satisfies Prisma.OrderSelect;

type StoredOrder = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function toResponse(order: StoredOrder) {
  return {
    id: order.id,
    reference: order.reference,
    requestId: order.requestId,
    status: order.status,
    total: order.total.toFixed(2),
    createdAt: order.createdAt.toISOString(),
    lines: order.lines.map((line) => ({
      id: line.id,
      menuItemId: line.menuItemId,
      itemName: line.itemName,
      unitPrice: line.unitPrice.toFixed(2),
      quantity: line.quantity,
      lineTotal: line.unitPrice.mul(line.quantity).toFixed(2),
      status: line.status,
    })),
  };
}

function badRequest(error: string, details?: unknown) {
  return Response.json(details ? { error, details } : { error }, { status: 400 });
}

// Thrown inside the transaction when an item cannot be ordered.
// Throwing rolls the whole transaction back, so nothing is saved.
class ItemProblem extends Error {
  constructor(message: string, public details: unknown) {
    super(message);
  }
}

// A replayed requestId returns the order it first created.
// Another cashier's requestId is refused, so nobody can read someone else's order.
function replay(existing: StoredOrder, userId: number) {
  if (existing.createdById !== userId) {
    return Response.json(
      { error: "This requestId was already used by another user" },
      { status: 409 },
    );
  }
  return Response.json({ order: toResponse(existing), duplicate: true }, { status: 200 });
}

// POST /api/orders
// Body: { requestId: string, items: [{ menuItemId: number, quantity: number }] }
// Any "total" the client sends is ignored: the server prices every line itself.
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER"]);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  // 1. Check the shape of the request.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Request body must be JSON");
  }
  const { requestId, items } = (body ?? {}) as { requestId?: unknown; items?: unknown };

  if (typeof requestId !== "string" || requestId.trim() === "") {
    return badRequest("requestId is required");
  }
  if (requestId.length > MAX_REQUEST_ID_LENGTH) {
    return badRequest(`requestId must be at most ${MAX_REQUEST_ID_LENGTH} characters`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    return badRequest("items must be a non-empty list");
  }

  const wanted: OrderItemInput[] = [];
  const seen = new Set<number>();
  for (const raw of items) {
    const { menuItemId, quantity } = (raw ?? {}) as { menuItemId?: unknown; quantity?: unknown };
    if (!Number.isInteger(menuItemId) || (menuItemId as number) <= 0) {
      return badRequest("Each item needs a valid menuItemId");
    }
    if (
      !Number.isInteger(quantity) ||
      (quantity as number) < 1 ||
      (quantity as number) > MAX_QUANTITY_PER_LINE
    ) {
      return badRequest(`Quantity must be a whole number from 1 to ${MAX_QUANTITY_PER_LINE}`, {
        menuItemId,
      });
    }
    if (seen.has(menuItemId as number)) {
      return badRequest("Each menu item can appear only once; combine the quantities", {
        menuItemId,
      });
    }
    seen.add(menuItemId as number);
    wanted.push({ menuItemId: menuItemId as number, quantity: quantity as number });
  }

  // 2. Same requestId seen before? Return that order, create nothing.
  //    Checked before item availability, so a retry still gets its order
  //    even if an item was disabled after the first submit.
  const existing = await prisma.order.findUnique({ where: { requestId }, select: orderSelect });
  if (existing) return replay(existing, user.id);

  // 3. Create the order. Everything below happens in one transaction:
  //    either the order, all its lines and its first event are saved, or nothing is.
  try {
    const order = await prisma.$transaction(async (tx) => {
      const menuItems = await tx.menuItem.findMany({
        where: { id: { in: wanted.map((item) => item.menuItemId) } },
        select: { id: true, name: true, price: true, isAvailable: true },
      });
      const byId = new Map(menuItems.map((item) => [item.id, item]));

      const unknownIds = wanted.filter((item) => !byId.has(item.menuItemId)).map((item) => item.menuItemId);
      if (unknownIds.length > 0) {
        throw new ItemProblem("Some menu items do not exist", { menuItemIds: unknownIds });
      }
      const unavailable = menuItems.filter((item) => !item.isAvailable);
      if (unavailable.length > 0) {
        throw new ItemProblem("Some menu items are not available", {
          items: unavailable.map((item) => ({ id: item.id, name: item.name })),
        });
      }

      // Price every line from the database. The name and price copied here
      // are the snapshot: later menu changes never touch this order.
      const lines = wanted.map((item) => {
        const menuItem = byId.get(item.menuItemId)!;
        return {
          menuItemId: menuItem.id,
          itemName: menuItem.name,
          unitPrice: menuItem.price,
          quantity: item.quantity,
        };
      });
      const total = lines.reduce(
        (sum, line) => sum.add(line.unitPrice.mul(line.quantity)),
        new Prisma.Decimal(0),
      );

      // The reference comes from the order id (ORD-0003), which is only known
      // after the insert, so a temporary unique value is stored first.
      const created = await tx.order.create({
        data: {
          reference: `TMP-${crypto.randomUUID()}`,
          requestId,
          status: "PENDING",
          total,
          createdById: user.id,
          lines: { create: lines },
          events: { create: { actorId: user.id, fromStatus: null, toStatus: "PENDING" } },
        },
        select: { id: true },
      });

      return tx.order.update({
        where: { id: created.id },
        data: { reference: `ORD-${String(created.id).padStart(4, "0")}` },
        select: orderSelect,
      });
    });

    return Response.json({ order: toResponse(order), duplicate: false }, { status: 201 });
  } catch (error) {
    if (error instanceof ItemProblem) {
      return badRequest(error.message, error.details);
    }
    // Two submits with the same requestId at the same moment: both passed
    // step 2, but the unique index lets only one insert win. The loser's
    // transaction was rolled back; it returns the winner's order instead.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await prisma.order.findUnique({ where: { requestId }, select: orderSelect });
      if (winner) return replay(winner, user.id);
    }
    throw error;
  }
}
