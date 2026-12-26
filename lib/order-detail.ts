import { Prisma } from "../app/generated/prisma/client";

// The full picture of one order, as the kitchen and other staff screens need it:
// the line snapshots with their preparation status, and the history of who
// changed the order's status and when. Shared by the order update routes.
export const orderDetailSelect = {
  id: true,
  reference: true,
  status: true,
  total: true,
  createdAt: true,
  acceptedAt: true,
  completedAt: true,
  lines: {
    orderBy: { id: "asc" },
    select: { id: true, menuItemId: true, itemName: true, unitPrice: true, quantity: true, status: true },
  },
  events: {
    orderBy: { id: "asc" },
    select: {
      fromStatus: true,
      toStatus: true,
      createdAt: true,
      actor: { select: { id: true, name: true, role: true } },
    },
  },
} satisfies Prisma.OrderSelect;

export type OrderDetail = Prisma.OrderGetPayload<{ select: typeof orderDetailSelect }>;

export function toOrderDetailResponse(order: OrderDetail) {
  return {
    id: order.id,
    reference: order.reference,
    status: order.status,
    total: order.total.toFixed(2),
    createdAt: order.createdAt.toISOString(),
    acceptedAt: order.acceptedAt?.toISOString() ?? null,
    completedAt: order.completedAt?.toISOString() ?? null,
    lines: order.lines.map((line) => ({
      id: line.id,
      menuItemId: line.menuItemId,
      itemName: line.itemName,
      unitPrice: line.unitPrice.toFixed(2),
      quantity: line.quantity,
      lineTotal: line.unitPrice.mul(line.quantity).toFixed(2),
      status: line.status,
    })),
    history: order.events.map((event) => ({
      from: event.fromStatus,
      to: event.toStatus,
      at: event.createdAt.toISOString(),
      by: event.actor,
    })),
  };
}

// Route params arrive as text ("12"). Returns the number, or null if it is not a positive whole number.
export function parseId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
