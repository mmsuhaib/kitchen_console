"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import ManagerNav from "@/app/_components/ManagerNav";
import AppHeader from "@/app/_components/AppHeader";

// ----- Shapes of the data -----

type MenuItem = { id: number; name: string; price: string; available: boolean };
type MenuCategory = { id: number; name: string; items: MenuItem[] };

// Saved by the login page. Used ONLY to decide whether to show this screen:
// the server checks the real role on every request.
type CurrentUser = { name: string; role: string };
const CURRENT_USER_KEY = "current-user";

export default function ManagerMenuPage() {
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false); // blocks a second click before React re-renders

  // Form fields
  const [categoryName, setCategoryName] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");

  // Prices being edited, by item id. An item not listed here shows its saved price.
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});

  // ----- Only the manager stays on this screen -----

  useEffect(() => {
    let saved: CurrentUser | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) ?? "null");
    } catch {
      saved = null;
    }
    if (!saved) {
      router.replace("/login");
      return;
    }
    if (saved.role !== "MANAGER") {
      router.replace(saved.role === "CASHIER" ? "/cashier" : "/kitchen");
      return;
    }
    // localStorage exists only in the browser, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(saved);
  }, [router]);

  // ----- Menu (all items, including disabled ones) -----

  const loadMenu = useCallback(async () => {
    try {
      const response = await fetch("/api/menu", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not load the menu");
        return;
      }
      setMenu(data.categories);
    } catch {
      setError("Could not reach the server to load the menu");
    }
  }, [router]);

  useEffect(() => {
    // loadMenu sets state only after the network answers, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user) loadMenu();
  }, [user, loadMenu]);

  // ----- Every action goes through here -----
  // Returns true when the server accepted the change.

  async function send(method: "POST" | "PATCH", url: string, body: object, successMessage: string) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.replace("/login");
        return false;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "The change was refused");
        return false;
      }
      setNotice(successMessage);
      return true;
    } catch {
      setError("Could not reach the server. Try again.");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
      loadMenu(); // always show what is really saved
    }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await send("POST", "/api/categories", { name: categoryName }, `Category "${categoryName.trim()}" added`);
    if (ok) setCategoryName("");
  }

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await send(
      "POST",
      "/api/menu-items",
      { name: itemName, price: itemPrice, categoryId: Number(itemCategoryId) },
      `"${itemName.trim()}" added`,
    );
    if (ok) {
      setItemName("");
      setItemPrice("");
    }
  }

  async function savePrice(item: MenuItem) {
    const draft = priceDrafts[item.id];
    const ok = await send(
      "PATCH",
      `/api/menu-items/${item.id}`,
      { price: draft },
      `${item.name} price saved. Existing orders keep their old price.`,
    );
    if (ok) {
      setPriceDrafts((drafts) => {
        const rest = { ...drafts };
        delete rest[item.id];
        return rest;
      });
    }
  }

  function toggleAvailable(item: MenuItem) {
    send(
      "PATCH",
      `/api/menu-items/${item.id}`,
      { available: !item.available },
      `${item.name} is now ${item.available ? "disabled" : "available"}`,
    );
  }

  if (!user) return null; // deciding where to send the user

  // The item form needs a category; until one is picked, use the first one.
  const selectedCategoryId = itemCategoryId || String(menu?.[0]?.id ?? "");

  // ----- Screen -----

  return (
    <>
      <AppHeader user={user} nav={<ManagerNav current="/manager/menu" />} />
      <main className="mx-auto w-full max-w-4xl flex-1 p-6">
        <h1 className="text-2xl font-semibold text-stone-900">Menu</h1>
        <p className="mb-5 text-sm text-stone-500">
          Price changes apply to new orders only; placed orders keep their price.
        </p>

        {error && (
          <p role="alert" className="alert alert-error mb-4">
            {error}
          </p>
        )}
        {notice && <p className="alert alert-success mb-4">{notice}</p>}

        <div className="mb-8 grid gap-4 md:grid-cols-[1fr_1.6fr]">
          <form onSubmit={addCategory} className="card p-4">
            <h2 className="mb-3 font-semibold text-stone-900">New category</h2>
            <div className="flex gap-2">
              <input
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                placeholder="e.g. Desserts"
                required
                className="input min-w-0 flex-1"
              />
              <button type="submit" disabled={busy} className="btn btn-primary">
                Add
              </button>
            </div>
          </form>

          <form onSubmit={addItem} className="card p-4">
            <h2 className="mb-3 font-semibold text-stone-900">New item</h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Name"
                required
                className="input min-w-0 flex-1"
              />
              <input
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="Price"
                inputMode="decimal"
                required
                className="input w-24"
              />
              <select
                value={selectedCategoryId}
                onChange={(e) => setItemCategoryId(e.target.value)}
                required
                className="input"
              >
                {menu?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <button type="submit" disabled={busy || !selectedCategoryId} className="btn btn-primary">
                Add
              </button>
            </div>
          </form>
        </div>

        {!menu && !error && <p className="text-stone-500">Loading menu...</p>}

        {menu?.map((category) => (
          <section key={category.id} className="mb-8">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">{category.name}</h2>
            {category.items.length === 0 && (
              <p className="rounded-xl border border-dashed border-stone-300 p-4 text-sm text-stone-500">
                No items yet.
              </p>
            )}
            {category.items.length > 0 && (
              <ul className="card divide-y divide-stone-100 overflow-hidden">
                {category.items.map((item) => {
                  const draft = priceDrafts[item.id];
                  const changed = draft !== undefined && draft !== item.price;
                  return (
                    <li
                      key={item.id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        item.available ? "" : "bg-stone-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={item.available ? "font-medium text-stone-900" : "text-stone-400"}>
                          {item.name}
                        </span>
                        {item.available ? (
                          <span className="badge bg-emerald-100 text-emerald-800">Available</span>
                        ) : (
                          <span className="badge bg-stone-200 text-stone-600">Disabled</span>
                        )}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-sm text-stone-400">₹</span>
                        <input
                          value={draft ?? item.price}
                          onChange={(e) => setPriceDrafts((drafts) => ({ ...drafts, [item.id]: e.target.value }))}
                          inputMode="decimal"
                          aria-label={`Price of ${item.name}`}
                          className={`input w-24 text-right ${changed ? "border-orange-400 bg-orange-50" : ""}`}
                        />
                        <button
                          type="button"
                          onClick={() => savePrice(item)}
                          disabled={busy || !changed}
                          className="btn btn-primary"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAvailable(item)}
                          disabled={busy}
                          className={`btn w-20 ${item.available ? "btn-ghost text-red-600" : "btn-success"}`}
                        >
                          {item.available ? "Disable" : "Enable"}
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </main>
    </>
  );
}
