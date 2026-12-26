import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// GET /api/menu
// Any logged-in user can view the menu.
// Disabled items are included with available: false, so the cashier screen
// can show them greyed out. The order endpoint must still reject them.
export async function GET(request: NextRequest) {
  const auth = await requireRole(request); // no roles listed = any logged-in user
  if (!auth.ok) return auth.response;

  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      items: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, price: true, isAvailable: true },
      },
    },
  });

  return Response.json({
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      items: category.items.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price.toFixed(2), // exact money as text, e.g. "150.00"
        available: item.isAvailable,
      })),
    })),
  });
}
