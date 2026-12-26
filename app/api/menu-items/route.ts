import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  checkAvailable,
  checkCategoryId,
  checkName,
  checkPrice,
  menuItemSelect,
  toMenuItemResponse,
} from "@/lib/menu-validation";

// POST /api/menu-items
// Body: { name, price, categoryId, available? }   available defaults to true
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  const input = (body ?? {}) as Record<string, unknown>;

  // 1. Check every field. The first problem found is sent back.
  const name = checkName(input.name);
  if (!name.ok) return Response.json({ error: name.error }, { status: 400 });

  const price = checkPrice(input.price);
  if (!price.ok) return Response.json({ error: price.error }, { status: 400 });

  const categoryId = checkCategoryId(input.categoryId);
  if (!categoryId.ok) return Response.json({ error: categoryId.error }, { status: 400 });

  const available = input.available === undefined ? { ok: true as const, value: true } : checkAvailable(input.available);
  if (!available.ok) return Response.json({ error: available.error }, { status: 400 });

  // 2. The category must exist.
  const category = await prisma.category.findUnique({ where: { id: categoryId.value } });
  if (!category) {
    return Response.json({ error: "That category does not exist" }, { status: 400 });
  }

  // 3. Save.
  const item = await prisma.menuItem.create({
    data: {
      name: name.value,
      price: price.value,
      categoryId: categoryId.value,
      isAvailable: available.value,
    },
    select: menuItemSelect,
  });
  return Response.json({ item: toMenuItemResponse(item) }, { status: 201 });
}
