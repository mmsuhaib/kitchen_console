import type { NextRequest } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { checkName } from "@/lib/menu-validation";

function duplicate(name: string) {
  return Response.json({ error: `A category named "${name}" already exists` }, { status: 409 });
}

// POST /api/categories
// Body: { name: string }
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const name = checkName((body as { name?: unknown } | null)?.name);
  if (!name.ok) return Response.json({ error: name.error }, { status: 400 });

  // Friendly early check. The database's unique index on the name is the real
  // guard: if two managers add the same name at once, one insert fails below.
  const existing = await prisma.category.findUnique({ where: { name: name.value } });
  if (existing) return duplicate(name.value);

  try {
    const category = await prisma.category.create({
      data: { name: name.value },
      select: { id: true, name: true },
    });
    return Response.json({ category }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return duplicate(name.value);
    }
    throw error;
  }
}
