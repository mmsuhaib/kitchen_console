import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import type { Role } from "../app/generated/prisma/client";
import { prisma } from "./prisma";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60; // one working shift

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
};

type SessionPayload = { userId: number; exp: number };

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set in .env (at least 32 characters).");
  }
  return secret;
}

function sign(data: string): string {
  return createHmac("sha256", getSecret()).update(data).digest("base64url");
}

// Token format: "<payload as base64url JSON>.<HMAC signature>"
// The signature means the browser cannot change the user id or expiry.
export function createSessionToken(userId: number): string {
  const payload: SessionPayload = {
    userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data)}`;
}

function readSessionToken(token: string): SessionPayload | null {
  const [data, signature] = token.split(".");
  if (!data || !signature) return null;

  const expected = Buffer.from(sign(data));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString()) as SessionPayload;
    if (typeof payload.userId !== "number" || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null; // expired
    return payload;
  } catch {
    return null;
  }
}

// Returns the logged-in user, or null if there is no valid session.
// The user is re-read from the database, so a deleted user or a changed
// role takes effect on the next request.
export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = readSessionToken(token);
  if (!payload) return null;

  return prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, email: true, role: true },
  });
}

export type AuthResult =
  | { ok: true; user: SessionUser }
  | { ok: false; response: Response };

// Use at the top of an API route:
//   const auth = await requireRole(request, ["CASHIER"]);
//   if (!auth.ok) return auth.response;
//   auth.user  -> the logged-in user
// 401 = not logged in, 403 = logged in but the role is not allowed.
// Leave allowedRoles empty to allow any logged-in user.
export async function requireRole(
  request: NextRequest,
  allowedRoles: Role[] = [],
): Promise<AuthResult> {
  const user = await getSessionUser(request);
  if (!user) {
    return {
      ok: false,
      response: Response.json({ error: "Not logged in" }, { status: 401 }),
    };
  }
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: Response.json(
        { error: "Your role is not allowed to do this" },
        { status: 403 },
      ),
    };
  }
  return { ok: true, user };
}
