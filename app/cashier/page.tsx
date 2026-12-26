"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/app/_components/AppHeader";

// ----- Shapes of the data the APIs send back -----

type MenuItem = { id: number; name: string; price: string; available: boolean };
type MenuCategory = { id: number; name: string; items: MenuItem[] };

type OrderLine = {
  id: number;
  itemName: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
};
type Order = {
  reference: string;
  status: string;
  total: string;
  createdAt: string;
  lines: OrderLine[];
};

// One cart row. name and price are only for display and the estimate:
// the server never receives them.
type CartLine = { menuItemId: number; name: string; price: string; quantity: number };

// What is kept in localStorage so a refresh does not lose the cart.
type SavedCart = { requestId: string | null; lines: CartLine[] };

const STORAGE_KEY = "cashier-cart";
const MAX_QUANTITY = 100; // same limit as POST /api/orders

function loadSavedCart(): SavedCart {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as SavedCart | null;
    if (saved && Array.isArray(saved.lines)) return saved;
  } catch {
    // broken data in storage: start with an empty cart
  }
  return { requestId: null, lines: [] };
}

// Money is added up in cents so 0.1 + 0.2 problems cannot happen.
function toCents(price: string): number {
  return Math.round(Number(price) * 100);
}
function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export default function CashierPage() {
  const router = useRouter();

  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [cart, setCart] = useState<SavedCart>({ requestId: null, lines: [] });
  const [cartLoaded, setCartLoaded] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false); // blocks a second click before React re-renders
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [receipt, setReceipt] = useState<Order | null>(null);

  // ----- Menu -----

  const loadMenu = useCallback(async () => {
    try {
      const response = await fetch("/api/menu", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setMenuError(data.error ?? "Could not load the menu");
        return;
      }
      setMenu(data.categories);
      setMenuError(null);
    } catch {
      setMenuError("Could not reach the server to load the menu");
    }
  }, [router]);

  // ----- Cart: restore after a refresh, save on every change -----

  useEffect(() => {
    // localStorage exists only in the browser, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCart(loadSavedCart());
    setCartLoaded(true);
    loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    if (!cartLoaded) return; // do not overwrite the saved cart with the empty starting one
    if (cart.lines.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  }, [cart, cartLoaded]);

  // Every change to the cart contents means a different order,
  // so it gets a new requestId. Retrying an unchanged cart keeps the old one.
  function changeCart(update: (lines: CartLine[]) => CartLine[]) {
    setCart((current) => {
      const lines = update(current.lines).filter((line) => line.quantity > 0);
      return { requestId: lines.length > 0 ? crypto.randomUUID() : null, lines };
    });
    setError(null);
    setCanRetry(false);
  }

  function addItem(item: MenuItem) {
    if (!item.available) return;
    changeCart((lines) => {
      const existing = lines.find((line) => line.menuItemId === item.id);
      if (!existing) {
        return [...lines, { menuItemId: item.id, name: item.name, price: item.price, quantity: 1 }];
      }
      return lines.map((line) =>
        line.menuItemId === item.id
          ? { ...line, quantity: Math.min(line.quantity + 1, MAX_QUANTITY) }
          : line,
      );
    });
  }

  function changeQuantity(menuItemId: number, delta: number) {
    changeCart((lines) =>
      lines.map((line) =>
        line.menuItemId === menuItemId
          ? { ...line, quantity: Math.min(line.quantity + delta, MAX_QUANTITY) }
          : line,
      ),
    );
  }

  function removeLine(menuItemId: number) {
    changeCart((lines) => lines.filter((line) => line.menuItemId !== menuItemId));
  }

  // ----- Submit -----

  async function placeOrder() {
    if (submittingRef.current || !cart.requestId || cart.lines.length === 0) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setCanRetry(false);

    // Only the requestId, item ids and quantities. No names, prices or total.
    const body = {
      requestId: cart.requestId,
      items: cart.lines.map((line) => ({ menuItemId: line.menuItemId, quantity: line.quantity })),
    };

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        // 201 = new order, 200 = this requestId was already saved. Both mean done.
        setReceipt(data.order);
        setCart({ requestId: null, lines: [] });
        return;
      }

      if (response.status >= 500) {
        // The server failed; the order may or may not exist. Retrying with the
        // same requestId is safe: it returns the saved order instead of a new one.
        setError("The server had a problem. Your cart is kept; press Retry.");
        setCanRetry(true);
        return;
      }

      // 400 / 403 / 409: nothing was saved. Keep the cart, show why,
      // and reload the menu so newly disabled items show as unavailable.
      setError(data.error ?? "The order was rejected");
      loadMenu();
    } catch {
      // No answer at all. The order may have been saved before the connection
      // dropped, so Retry sends the same requestId and cannot create a duplicate.
      setError("Could not reach the server. Your cart is kept; press Retry.");
      setCanRetry(true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // ----- Values for the screen -----

  const menuItemsById = new Map(
    (menu ?? []).flatMap((category) => category.items).map((item) => [item.id, item]),
  );
  // A cart line is a problem if the latest menu says it is unavailable or gone.
  const isUnavailable = (line: CartLine) =>
    menu !== null && !menuItemsById.get(line.menuItemId)?.available;
  const hasUnavailable = cart.lines.some(isUnavailable);
  // Estimate uses the latest menu price; the server's total on the receipt is the real one.
  const estimateCents = cart.lines.reduce(
    (sum, line) => sum + toCents(menuItemsById.get(line.menuItemId)?.price ?? line.price) * line.quantity,
    0,
  );

  // ----- Screen -----

  return (
    <>
      <AppHeader />
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-6 p-6 lg:grid-cols-[1fr_24rem]">
        <section>
          <div className="mb-5">
            <h1 className="text-2xl font-semibold text-stone-900">New order</h1>
            <p className="text-sm text-stone-500">Tap an item to add it to the cart.</p>
          </div>

          {menuError && (
            <p role="alert" className="alert alert-error mb-4">
              {menuError}{" "}
              <button type="button" onClick={loadMenu} className="font-medium underline">
                Try again
              </button>
            </p>
          )}
          {!menu && !menuError && <p className="text-stone-500">Loading menu...</p>}

          {menu?.map((category) => (
            <div key={category.id} className="mb-8">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">
                {category.name}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {category.items.map((item) => (
                  <li
                    key={item.id}
                    className={`card flex flex-col justify-between gap-3 p-4 ${
                      item.available ? "" : "bg-stone-100 opacity-60 shadow-none"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`font-medium ${item.available ? "text-stone-900" : "text-stone-500"}`}>
                        {item.name}
                      </span>
                      {!item.available && <span className="badge bg-stone-200 text-stone-600">Not available</span>}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-semibold text-stone-900">₹{item.price}</span>
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        disabled={!item.available || receipt !== null}
                        className="btn btn-primary btn-sm"
                      >
                        + Add
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <aside className="card sticky top-20 p-5">
          {receipt ? (
            <div>
              <div className="mb-4 text-center">
                <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-lg text-emerald-700">
                  ✓
                </span>
                <h2 className="text-lg font-semibold text-stone-900">Order placed</h2>
                <p className="text-2xl font-bold tracking-wide text-orange-600">{receipt.reference}</p>
                <p className="text-xs text-stone-500">
                  {new Date(receipt.createdAt).toLocaleString()} ·{" "}
                  <span className="badge bg-amber-100 text-amber-800">{receipt.status}</span>
                </p>
              </div>
              <table className="mb-3 w-full border-t border-dashed border-stone-300 text-sm">
                <tbody>
                  {receipt.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-2">
                        {line.itemName} × {line.quantity}
                        <div className="text-xs text-stone-500">@ ₹{line.unitPrice}</div>
                      </td>
                      <td className="py-2 text-right">₹{line.lineTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="flex justify-between border-t border-dashed border-stone-300 pt-3 text-lg font-semibold">
                <span>Total</span>
                <span>₹{receipt.total}</span>
              </p>
              <p className="mt-2 text-center text-xs text-stone-500">Payment simulated: no real payment was taken.</p>
              <button type="button" onClick={() => setReceipt(null)} className="btn btn-dark mt-5 w-full py-2.5">
                New order
              </button>
            </div>
          ) : (
            <div>
              <h2 className="mb-4 flex items-center justify-between text-lg font-semibold text-stone-900">
                Cart
                {cart.lines.length > 0 && (
                  <span className="badge bg-orange-100 text-orange-800">
                    {cart.lines.reduce((sum, line) => sum + line.quantity, 0)} items
                  </span>
                )}
              </h2>

              {cart.lines.length === 0 && (
                <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
                  Cart is empty.
                </p>
              )}

              <ul className="mb-4 flex flex-col divide-y divide-stone-100">
                {cart.lines.map((line) => (
                  <li key={line.menuItemId} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className={isUnavailable(line) ? "text-red-700 line-through" : "font-medium"}>
                        {line.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => changeQuantity(line.menuItemId, -1)}
                          disabled={submitting}
                          aria-label={`One less ${line.name}`}
                          className="btn btn-ghost h-7 w-7 p-0"
                        >
                          −
                        </button>
                        <span className="w-7 text-center font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => changeQuantity(line.menuItemId, 1)}
                          disabled={submitting || isUnavailable(line) || line.quantity >= MAX_QUANTITY}
                          aria-label={`One more ${line.name}`}
                          className="btn btn-ghost h-7 w-7 p-0"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLine(line.menuItemId)}
                          disabled={submitting}
                          className="ml-1 text-xs text-stone-400 hover:text-red-600"
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                    {isUnavailable(line) && (
                      <p className="mt-1 text-xs text-red-700">No longer available: please remove it.</p>
                    )}
                  </li>
                ))}
              </ul>

              {cart.lines.length > 0 && (
                <div className="mb-4 rounded-xl bg-stone-50 p-3">
                  <p className="flex justify-between text-base font-semibold">
                    <span>Estimate</span>
                    <span>₹{formatCents(estimateCents)}</span>
                  </p>
                  <p className="text-xs text-stone-500">The final total comes from the server.</p>
                </div>
              )}

              {error && (
                <p role="alert" className="alert alert-error mb-4">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={placeOrder}
                disabled={submitting || cart.lines.length === 0 || hasUnavailable}
                className="btn btn-primary w-full py-3 text-base"
              >
                {submitting ? "Placing order..." : canRetry ? "Retry" : "Place order"}
              </button>
            </div>
          )}
        </aside>
      </main>
    </>
  );
}
