import type { NextRequest } from "next/server";
import { OrderStatus, type Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { orderDetailSelect, toOrderDetailResponse, type OrderDetail } from "@/lib/order-detail";
import { BUSINESS_TIME_ZONE, businessDayRange } from "@/lib/business-time";

const ALL_STATUSES = Object.values(OrderStatus);
// Orders still being worked on. Shown when no status filter is given.
const ACTIVE_STATUSES: OrderStatus[] = ["PENDING", "ACCEPTED", "PREPARING", "READY"];
// Finished orders are no longer waiting, so they get no waiting time.
const FINISHED_STATUSES: OrderStatus[] = ["COMPLETED", "CANCELLED"];

// Minutes the order has been waiting: since the kitchen accepted it,
// or since it was placed if nobody has accepted it yet.
function waitingMinutes(order: OrderDetail, now: Date): number | null {
  if (FINISHED_STATUSES.includes(order.status)) return null;
  const since = order.acceptedAt ?? order.createdAt;
  return Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60000));
}

// GET /api/kitchen/queue?status=PREPARING&date=2026-12-26
// Both query params are optional.
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["KITCHEN", "FULFILMENT", "MANAGER"]);
  if (!auth.ok) return auth.response;

  // 1. Read and check the filters.
  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  const date = params.get("date");

  if (status !== null && !ALL_STATUSES.includes(status as OrderStatus)) {
    return Response.json(
      { error: `status must be one of: ${ALL_STATUSES.join(", ")}` },
      { status: 400 },
    );
  }

  const dayRange = date !== null ? businessDayRange(date) : null;
  if (date !== null && dayRange === null) {
    return Response.json(
      { error: "date must be a real date in the form YYYY-MM-DD" },
      { status: 400 },
    );
  }

  // 2. Build the database filter.
  const where: Prisma.OrderWhereInput = {
    status: status !== null ? (status as OrderStatus) : { in: ACTIVE_STATUSES },
    ...(dayRange && { createdAt: { gte: dayRange.start, lt: dayRange.end } }),
  };

  // 3. Two lists, each in the order the kitchen should handle it:
  //    accepted orders by acceptance time (oldest first), and orders nobody
  //    has accepted yet by the time they were placed (oldest first).
  const [accepted, notAccepted] = await Promise.all([
    prisma.order.findMany({
      where: { ...where, acceptedAt: { not: null } },
      orderBy: [{ acceptedAt: "asc" }, { id: "asc" }],
      select: orderDetailSelect,
    }),
    prisma.order.findMany({
      where: { ...where, acceptedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: orderDetailSelect,
    }),
  ]);

  const now = new Date();
  const withWaiting = (order: OrderDetail) => ({
    ...toOrderDetailResponse(order),
    waitingMinutes: waitingMinutes(order, now),
  });

  return Response.json({
    filters: { status, date, timeZone: BUSINESS_TIME_ZONE },
    generatedAt: now.toISOString(),
    notAccepted: notAccepted.map(withWaiting),
    accepted: accepted.map(withWaiting),
  });
}
