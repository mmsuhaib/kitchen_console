import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { parseId } from "@/lib/order-detail";
import {
  checkAvailable,
  checkCategoryId,
  checkName,
  checkPrice,
  menuItemSelect,
  toMenuItemResponse,
} from "@/lib/menu-validation";

// PATCH /api/menu-items/{id}
// Body: any of { name, price, available, categoryId }. Only the fields sent are changed.
//
// Changing the price here never changes an existing order: every order line
// keeps its own copy (snapshot) of the name and price from when it was ordered.
// The new price applies only to orders placed from now on.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireRole(request, ["MANAGER"]);
  if (!auth.ok) return auth.response;

  const itemId = parseId((await params).id);
  if (itemId === null) {
    return Response.json({ error: "Item id must be a positive whole number" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  const input = (body ?? {}) as Record<string, unknown>;

  // 1. Check only the fields that were sent, and collect the changes.
  const changes: Prisma.MenuItemUncheckedUpdateInput = {};

  if (input.name !== undefined) {
    const name = checkName(input.name);
    if (!name.ok) return Response.json({ error: name.error }, { status: 400 });
    changes.name = name.value;
  }
  if (input.price !== undefined) {
    const price = checkPrice(input.price);
    if (!price.ok) return Response.json({ error: price.error }, { status: 400 });
    changes.price = price.value;
  }
  if (input.available !== undefined) {
    const available = checkAvailable(input.available);
    if (!available.ok) return Response.json({ error: available.error }, { status: 400 });
    changes.isAvailable = available.value;
  }
  if (input.categoryId !== undefined) {
    const categoryId = checkCategoryId(input.categoryId);
    if (!categoryId.ok) return Response.json({ error: categoryId.error }, { status: 400 });
    changes.categoryId = categoryId.value;
  }

  if (Object.keys(changes).length === 0) {
    return Response.json(
      { error: "Send at least one of: name, price, available, categoryId" },
      { status: 400 },
    );
  }

  // 2. The item must exist, and a new category must exist too.
  const existing = await prisma.menuItem.findUnique({ where: { id: itemId }, select: { id: true } });
  if (!existing) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }
  if (typeof changes.categoryId === "number") {
    const category = await prisma.category.findUnique({ where: { id: changes.categoryId } });
    if (!category) {
      return Response.json({ error: "That category does not exist" }, { status: 400 });
    }
  }

  // 3. Save only the changed fields.
  const item = await prisma.menuItem.update({
    where: { id: itemId },
    data: changes,
    select: menuItemSelect,
  });
  return Response.json({ item: toMenuItemResponse(item) });
}
