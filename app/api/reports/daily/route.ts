import type { NextRequest } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { BUSINESS_TIME_ZONE, businessDateOf, businessDayRange } from "@/lib/business-time";

// GET /api/reports/daily?date=2026-12-26
// date is optional; without it the report is for today in the business timezone.
//
// Rules:
// - Only COMPLETED orders count, and an order belongs to the business day in
//   which it was COMPLETED (completedAt), not the day it was placed.
// - Revenue is the sum of each order's stored total. That total was calculated
//   from the line snapshots when the order was placed, so later menu price
//   changes never change a report.
// - Cancelled orders are never part of revenue. They are listed separately,
//   for information only.
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER"]);
  if (!auth.ok) return auth.response;

  // 1. Which business day?
  const date = request.nextUrl.searchParams.get("date") ?? businessDateOf(new Date());
  const range = businessDayRange(date);
  if (!range) {
    return Response.json(
      { error: "date must be a real date in the form YYYY-MM-DD" },
      { status: 400 },
    );
  }
  const inDay = { gte: range.start, lt: range.end };

  // 2. Completed orders of that day, and orders cancelled during that day.
  const [completed, cancelled] = await Promise.all([
    prisma.order.findMany({
      where: { status: "COMPLETED", completedAt: inDay },
      orderBy: [{ completedAt: "asc" }, { id: "asc" }],
      select: { id: true, reference: true, completedAt: true, total: true },
    }),
    // An order counts as cancelled on the day its CANCELLED history row was written.
    prisma.order.findMany({
      where: {
        status: "CANCELLED",
        events: { some: { toStatus: "CANCELLED", createdAt: inDay } },
      },
      select: { total: true },
    }),
  ]);

  // 3. Add up with Decimal, so money is exact (no 0.1 + 0.2 problems).
  const sum = (rows: { total: Prisma.Decimal }[]) =>
    rows.reduce((total, row) => total.add(row.total), new Prisma.Decimal(0));

  return Response.json({
    date,
    timeZone: BUSINESS_TIME_ZONE,
    range: { start: range.start.toISOString(), end: range.end.toISOString() },
    completedCount: completed.length,
    revenue: sum(completed).toFixed(2),
    completedOrders: completed.map((order) => ({
      id: order.id,
      reference: order.reference,
      completedAt: order.completedAt!.toISOString(), // always set on COMPLETED orders
      total: order.total.toFixed(2),
    })),
    notIncludedInRevenue: {
      note: "Cancelled orders are shown for information only and are not part of revenue.",
      cancelledCount: cancelled.length,
      cancelledValue: sum(cancelled).toFixed(2),
    },
  });
}
