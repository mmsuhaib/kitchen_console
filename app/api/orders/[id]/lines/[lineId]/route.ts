import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { orderDetailSelect, parseId, toOrderDetailResponse } from "@/lib/order-detail";

// PATCH /api/orders/{id}/lines/{lineId}
// Body: { status: "READY" }
// The kitchen marks one item line as prepared. Lines only move PENDING -> READY.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; lineId: string }> },
) {
  const auth = await requireRole(request, ["KITCHEN"]);
  if (!auth.ok) return auth.response;

  // 1. Check the request.
  const raw = await params;
  const orderId = parseId(raw.id);
  const lineId = parseId(raw.lineId);
  if (orderId === null || lineId === null) {
    return Response.json(
      { error: "Order id and line id must be positive whole numbers" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  const { status } = (body ?? {}) as { status?: unknown };
  if (status !== "READY") {
    return Response.json({ error: 'status must be "READY"' }, { status: 400 });
  }

  // 2. The line must exist AND belong to this order.
  const line = await prisma.orderLine.findFirst({
    where: { id: lineId, orderId },
    select: { status: true, order: { select: { status: true } } },
  });
  if (!line) {
    return Response.json({ error: "This order has no such line" }, { status: 404 });
  }

  // 3. Items can be marked ready only while the order is being prepared.
  if (line.order.status !== "PREPARING") {
    return Response.json(
      { error: `Lines can be marked ready only while the order is PREPARING (it is ${line.order.status})` },
      { status: 409 },
    );
  }
  if (line.status === "READY") {
    return Response.json({ error: "This line is already ready" }, { status: 409 });
  }

  // 4. Conditional update: only if the line is still PENDING. If two staff mark
  //    the same line at once, one succeeds and the other gets 409.
  //    (While the order is PREPARING it cannot be cancelled, and it can only
  //    become READY once every line is READY, so this line cannot be left behind.)
  const result = await prisma.orderLine.updateMany({
    where: { id: lineId, orderId, status: "PENDING" },
    data: { status: "READY" },
  });
  if (result.count === 0) {
    return Response.json(
      { error: "Someone else marked this line at the same moment. Reload and try again." },
      { status: 409 },
    );
  }

  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: orderDetailSelect,
  });
  return Response.json({ order: toOrderDetailResponse(order) });
}
