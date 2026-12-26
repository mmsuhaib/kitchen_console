import { Prisma } from "../app/generated/prisma/client";

// Checks shared by "create menu item" and "update menu item".
// Each returns either { ok: true, value } or { ok: false, error } so the
// route can send the error back as a 400.

type Check<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_NAME_LENGTH = 191; // size of the name columns

export function checkName(input: unknown, label = "name"): Check<string> {
  if (typeof input !== "string" || input.trim() === "") {
    return { ok: false, error: `${label} is required` };
  }
  const name = input.trim();
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `${label} must be at most ${MAX_NAME_LENGTH} characters` };
  }
  return { ok: true, value: name };
}

// Price arrives as "150", "150.5", "150.50" or the number 150.
// The column is Decimal(10,2): at most 8 digits before the point and 2 after.
// A price with more decimals (10.555) is refused instead of being quietly rounded.
const PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

export function checkPrice(input: unknown): Check<Prisma.Decimal> {
  const text = typeof input === "number" ? String(input) : input;
  if (typeof text !== "string" || !PRICE_PATTERN.test(text.trim())) {
    return {
      ok: false,
      error: "price must be a number with at most 2 decimal places, up to 99999999.99",
    };
  }
  const price = new Prisma.Decimal(text.trim());
  if (price.lte(0)) {
    return { ok: false, error: "price must be greater than 0" };
  }
  return { ok: true, value: price };
}

export function checkAvailable(input: unknown): Check<boolean> {
  if (typeof input !== "boolean") {
    return { ok: false, error: "available must be true or false" };
  }
  return { ok: true, value: input };
}

export function checkCategoryId(input: unknown): Check<number> {
  if (!Number.isSafeInteger(input) || (input as number) <= 0) {
    return { ok: false, error: "categoryId must be a positive whole number" };
  }
  return { ok: true, value: input as number };
}

// The shape every menu item route sends back.
export const menuItemSelect = {
  id: true,
  name: true,
  price: true,
  isAvailable: true,
  categoryId: true,
} satisfies Prisma.MenuItemSelect;

export function toMenuItemResponse(item: Prisma.MenuItemGetPayload<{ select: typeof menuItemSelect }>) {
  return {
    id: item.id,
    name: item.name,
    price: item.price.toFixed(2),
    available: item.isAvailable,
    categoryId: item.categoryId,
  };
}
