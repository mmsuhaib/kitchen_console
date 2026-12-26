"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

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
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 p-6 md:grid-cols-[1fr_22rem]">
      <section>
        <h1 className="mb-4 text-2xl font-semibold">Menu</h1>

        {menuError && (
          <p role="alert" className="mb-4 rounded bg-red-100 p-3 text-red-900">
            {menuError}{" "}
            <button type="button" onClick={loadMenu} className="underline">
              Try again
            </button>
          </p>
        )}
        {!menu && !menuError && <p>Loading menu...</p>}

        {menu?.map((category) => (
          <div key={category.id} className="mb-6">
            <h2 className="mb-2 text-lg font-semibold">{category.name}</h2>
            <ul className="divide-y divide-gray-200 rounded border border-gray-300">
              {category.items.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center justify-between px-3 py-2 ${
                    item.available ? "" : "bg-gray-100 text-gray-400"
                  }`}
                >
                  <span>
                    {item.name}
                    {!item.available && <span className="ml-2 text-xs">(not available)</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span>{item.price}</span>
                    <button
                      type="button"
                      onClick={() => addItem(item)}
                      disabled={!item.available || receipt !== null}
                      className="rounded bg-black px-3 py-1 text-sm text-white disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                      Add
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <aside className="h-fit rounded-lg border border-gray-300 p-4">
        {receipt ? (
          <div>
            <h2 className="mb-1 text-lg font-semibold">Receipt</h2>
            <p className="text-sm text-gray-600">
              Order <strong>{receipt.reference}</strong> · {receipt.status}
            </p>
            <p className="mb-3 text-sm text-gray-600">
              {new Date(receipt.createdAt).toLocaleString()}
            </p>
            <table className="mb-3 w-full text-sm">
              <tbody>
                {receipt.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-1">
                      {line.itemName} × {line.quantity}
                      <div className="text-xs text-gray-500">@ {line.unitPrice}</div>
                    </td>
                    <td className="py-1 text-right">{line.lineTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="flex justify-between border-t border-gray-300 pt-2 font-semibold">
              <span>Total</span>
              <span>{receipt.total}</span>
            </p>
            <p className="mt-2 text-xs text-gray-500">Payment simulated: no real payment was taken.</p>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="mt-4 w-full rounded bg-black px-4 py-2 text-white"
            >
              New order
            </button>
          </div>
        ) : (
          <div>
            <h2 className="mb-3 text-lg font-semibold">Cart</h2>

            {cart.lines.length === 0 && <p className="text-sm text-gray-500">Cart is empty.</p>}

            <ul className="mb-3 flex flex-col gap-2">
              {cart.lines.map((line) => (
                <li key={line.menuItemId} className="text-sm">
                  <div className="flex items-center justify-between">
                    <span className={isUnavailable(line) ? "text-red-700 line-through" : ""}>
                      {line.name}
                    </span>
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.menuItemId, -1)}
                        disabled={submitting}
                        aria-label={`One less ${line.name}`}
                        className="h-7 w-7 rounded border border-gray-400"
                      >
                        −
                      </button>
                      <span className="w-6 text-center">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.menuItemId, 1)}
                        disabled={submitting || isUnavailable(line) || line.quantity >= MAX_QUANTITY}
                        aria-label={`One more ${line.name}`}
                        className="h-7 w-7 rounded border border-gray-400 disabled:opacity-40"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line.menuItemId)}
                        disabled={submitting}
                        className="ml-1 text-xs text-red-700 underline"
                      >
                        Remove
                      </button>
                    </span>
                  </div>
                  {isUnavailable(line) && (
                    <p className="text-xs text-red-700">No longer available: please remove it.</p>
                  )}
                </li>
              ))}
            </ul>

            {cart.lines.length > 0 && (
              <p className="mb-3 flex justify-between border-t border-gray-300 pt-2 text-sm">
                <span>Estimate (final total comes from the server)</span>
                <span>{formatCents(estimateCents)}</span>
              </p>
            )}

            {error && (
              <p role="alert" className="mb-3 rounded bg-red-100 p-2 text-sm text-red-900">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={placeOrder}
              disabled={submitting || cart.lines.length === 0 || hasUnavailable}
              className="w-full rounded bg-black px-4 py-2 text-white disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              {submitting ? "Placing order..." : canRetry ? "Retry" : "Place order"}
            </button>
          </div>
        )}
      </aside>
    </main>
  );
}
