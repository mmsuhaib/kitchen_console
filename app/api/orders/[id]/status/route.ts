import type { NextRequest } from "next/server";
import type { OrderStatus, Role } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { orderDetailSelect, parseId, toOrderDetailResponse } from "@/lib/order-detail";

// THE RULES, all in one place.
// For each current status: which next statuses are allowed, and which role may make that move.
// Anything not listed here is refused with 409.
const TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, Role>>> = {
  PENDING: { ACCEPTED: "KITCHEN", CANCELLED: "MANAGER" },
  ACCEPTED: { PREPARING: "KITCHEN", CANCELLED: "MANAGER" },
  PREPARING: { READY: "KITCHEN" }, // only when every line is READY (checked below)
  READY: { COMPLETED: "FULFILMENT" },
  COMPLETED: {}, // finished: no way out
  CANCELLED: {}, // finished: no way out
};

const ALL_STATUSES = Object.keys(TRANSITIONS) as OrderStatus[];

// Thrown inside the transaction to refuse the change. Throwing rolls
// everything back, so a refused request leaves nothing behind.
class Conflict extends Error {}

// PATCH /api/orders/{id}/status
// Body: { status: "ACCEPTED" | "PREPARING" | "READY" | "COMPLETED" | "CANCELLED" }
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireRole(request); // any logged-in user; the role is checked per move below
  if (!auth.ok) return auth.response;
  const user = auth.user;

  // 1. Check the request.
  const orderId = parseId((await params).id);
  if (orderId === null) {
    return Response.json({ error: "Order id must be a positive whole number" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  const { status: to } = (body ?? {}) as { status?: unknown };
  if (typeof to !== "string" || !ALL_STATUSES.includes(to as OrderStatus)) {
    return Response.json(
      { error: `status must be one of: ${ALL_STATUSES.join(", ")}` },
      { status: 400 },
    );
  }
  const target = to as OrderStatus;

  // 2. Find the order.
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true },
  });
  if (!order) {
    return Response.json({ error: "Order not found" }, { status: 404 });
  }
  const from = order.status;

  // 3. Is this move in the rules table?
  const allowedRole = TRANSITIONS[from][target];
  if (!allowedRole) {
    return Response.json(
      { error: `An order cannot go from ${from} to ${target}` },
      { status: 409 },
    );
  }

  // 4. May this user's role make the move?
  if (user.role !== allowedRole) {
    return Response.json(
      { error: `Only ${allowedRole} can change an order from ${from} to ${target}` },
      { status: 403 },
    );
  }

  // 5. Make the change. Status update and history row are saved together, or not at all.
  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (target === "READY") {
        const notReady = await tx.orderLine.count({
          where: { orderId, status: { not: "READY" } },
        });
        if (notReady > 0) {
          throw new Conflict(
            `${notReady} item line${notReady === 1 ? " is" : "s are"} not ready yet, so the order cannot be READY`,
          );
        }
      }

      // Conditional update: change the row only if its status is still the one we read.
      // If two requests arrive at once, the first one changes it and the second
      // matches zero rows, so it is refused instead of writing a second history row.
      const now = new Date();
      const result = await tx.order.updateMany({
        where: { id: orderId, status: from },
        data: {
          status: target,
          ...(target === "ACCEPTED" && { acceptedAt: now }),
          ...(target === "COMPLETED" && { completedAt: now }),
        },
      });
      if (result.count === 0) {
        throw new Conflict("Someone else changed this order at the same moment. Reload and try again.");
      }

      await tx.orderEvent.create({
        data: { orderId, actorId: user.id, fromStatus: from, toStatus: target, createdAt: now },
      });

      return tx.order.findUniqueOrThrow({ where: { id: orderId }, select: orderDetailSelect });
    });

    return Response.json({ order: toOrderDetailResponse(updated) });
  } catch (error) {
    if (error instanceof Conflict) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
