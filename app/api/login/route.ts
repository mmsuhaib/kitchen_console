import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, createSessionToken } from "@/lib/auth";

// Compared against when the email is unknown, so a wrong email and a wrong
// password take about the same time and give the same answer.
const dummyHashPromise = hashPassword("not-a-real-password");

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return Response.json({ error: "Email and password are required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  const passwordOk = user
    ? await verifyPassword(password, user.passwordHash)
    : (await verifyPassword(password, await dummyHashPromise), false);

  if (!user || !passwordOk) {
    return Response.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, createSessionToken(user.id), {
    httpOnly: true, // JavaScript in the browser cannot read it
    secure: true, // sent only over HTTPS (browsers allow it on http://localhost)
    sameSite: "lax", // not sent on cross-site form posts
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return Response.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
}
