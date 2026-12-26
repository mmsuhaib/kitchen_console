"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BUSINESS_TIME_ZONE } from "@/lib/business-time";
import ManagerNav from "@/app/_components/ManagerNav";

// ----- Shapes of the data the APIs send back -----

type OrderStatus = "PENDING" | "ACCEPTED" | "PREPARING" | "READY" | "COMPLETED" | "CANCELLED";
type Role = "MANAGER" | "CASHIER" | "KITCHEN" | "FULFILMENT";

type QueueLine = { id: number; itemName: string; quantity: number; status: "PENDING" | "READY" };
type HistoryEntry = {
  from: OrderStatus | null;
  to: OrderStatus;
  at: string;
  by: { name: string; role: Role };
};
type QueueOrder = {
  id: number;
  reference: string;
  status: OrderStatus;
  total: string;
  createdAt: string;
  acceptedAt: string | null;
  waitingMinutes: number | null;
  lines: QueueLine[];
  history: HistoryEntry[];
};
type Queue = { notAccepted: QueueOrder[]; accepted: QueueOrder[] };

// Saved by the login page. Used ONLY to decide which buttons to show:
// the server checks the real role on every request.
type CurrentUser = { name: string; role: Role };
const CURRENT_USER_KEY = "current-user";
const STAFF_ROLES: Role[] = ["KITCHEN", "FULFILMENT", "MANAGER"];

const STATUSES: OrderStatus[] = ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"];
const REFRESH_EVERY_MS = 10_000;

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: BUSINESS_TIME_ZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function KitchenPage() {
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [statusFilter, setStatusFilter] = useState(""); // "" = all active orders
  const [dateFilter, setDateFilter] = useState(""); // "" = any date

  const [queue, setQueue] = useState<Queue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // which button is waiting for the server
  const busyRef = useRef(false); // blocks a second click before React re-renders

  // ----- Who is using the screen -----

  useEffect(() => {
    // localStorage exists only in the browser, so it is read after the first render.
    let saved: CurrentUser | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) ?? "null");
    } catch {
      saved = null;
    }
    if (!saved || !STAFF_ROLES.includes(saved.role)) {
      router.replace(saved?.role === "CASHIER" ? "/cashier" : "/login");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(saved);
  }, [router]);

  // ----- Load the queue (on start, when filters change, every 10 s, after actions) -----

  const loadQueue = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (dateFilter) params.set("date", dateFilter);
    try {
      const response = await fetch(`/api/kitchen/queue?${params}`, { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setLoadError(data.error ?? "Could not load the queue");
        return;
      }
      setQueue({ notAccepted: data.notAccepted, accepted: data.accepted });
      setLoadError(null);
    } catch {
      setLoadError("Could not reach the server. Retrying every 10 seconds.");
    }
  }, [statusFilter, dateFilter, router]);

  useEffect(() => {
    if (!user) return;
    // loadQueue sets state only after the network answers, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadQueue();
    const timer = setInterval(loadQueue, REFRESH_EVERY_MS);
    return () => clearInterval(timer); // stop the old timer when filters change or the page closes
  }, [user, loadQueue]);

  // ----- Actions: every button goes through here -----

  async function send(busyKey: string, url: string, newStatus: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(busyKey);
    setActionError(null);
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        // 409 = the order changed or a rule said no (for example lines not ready).
        // 403 = this role may not do it. Either way: say why and show the latest state.
        const data = await response.json().catch(() => ({}));
        setActionError(data.error ?? "The action was refused");
      }
    } catch {
      setActionError("Could not reach the server. Try again.");
    } finally {
      busyRef.current = false;
      setBusy(null);
      loadQueue(); // always show the latest state after an action
    }
  }

  const changeStatus = (order: QueueOrder, to: OrderStatus) =>
    send(`${order.id}-${to}`, `/api/orders/${order.id}/status`, to);

  const markLineReady = (order: QueueOrder, line: QueueLine) =>
    send(`line-${line.id}`, `/api/orders/${order.id}/lines/${line.id}`, "READY");

  if (!user) return null; // deciding where to send the user

  // The order(s) waiting the longest get a red highlight.
  const allOrders = queue ? [...queue.notAccepted, ...queue.accepted] : [];
  const longestWait = Math.max(0, ...allOrders.map((order) => order.waitingMinutes ?? 0));

  // ----- One order card -----
  // A plain function (not a component defined here), so React keeps each card
  // between refreshes and an open History panel stays open.

  function renderOrderCard(order: QueueOrder) {
    const isLongest = order.waitingMinutes !== null && order.waitingMinutes > 0 && order.waitingMinutes === longestWait;
    const allLinesReady = order.lines.every((line) => line.status === "READY");
    const role = user!.role;
    const button = "rounded px-3 py-1 text-sm text-white disabled:cursor-not-allowed disabled:bg-gray-300";

    return (
      <li key={order.id} className={`rounded-lg border p-3 ${isLongest ? "border-red-500 bg-red-50" : "border-gray-300"}`}>
        <div className="mb-2 flex items-center justify-between">
          <span className="font-semibold">{order.reference}</span>
          <span className="rounded bg-gray-200 px-2 py-0.5 text-xs text-black">{order.status}</span>
        </div>
        {order.waitingMinutes !== null && (
          <p className={`mb-2 text-sm ${isLongest ? "font-semibold text-red-700" : "text-gray-600"}`}>
            {isLongest && "Longest wait · "}waiting {order.waitingMinutes} min
          </p>
        )}

        <ul className="mb-3 flex flex-col gap-1 text-sm">
          {order.lines.map((line) => (
            <li key={line.id} className="flex items-center justify-between">
              <span>
                {line.quantity} × {line.itemName}
              </span>
              {line.status === "READY" ? (
                <span className="text-xs font-semibold text-green-700">READY</span>
              ) : role === "KITCHEN" && order.status === "PREPARING" ? (
                <button
                  type="button"
                  onClick={() => markLineReady(order, line)}
                  disabled={busy !== null}
                  className={`${button} bg-green-700`}
                >
                  Mark ready
                </button>
              ) : (
                <span className="text-xs text-gray-500">pending</span>
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-2">
          {role === "KITCHEN" && order.status === "PENDING" && (
            <button type="button" onClick={() => changeStatus(order, "ACCEPTED")} disabled={busy !== null} className={`${button} bg-black`}>
              Accept
            </button>
          )}
          {role === "KITCHEN" && order.status === "ACCEPTED" && (
            <button type="button" onClick={() => changeStatus(order, "PREPARING")} disabled={busy !== null} className={`${button} bg-black`}>
              Start preparing
            </button>
          )}
          {role === "KITCHEN" && order.status === "PREPARING" && (
            <button
              type="button"
              onClick={() => changeStatus(order, "READY")}
              disabled={busy !== null || !allLinesReady}
              title={allLinesReady ? undefined : "Mark every line ready first"}
              className={`${button} bg-black`}
            >
              Order ready
            </button>
          )}
          {role === "FULFILMENT" && order.status === "READY" && (
            <button type="button" onClick={() => changeStatus(order, "COMPLETED")} disabled={busy !== null} className={`${button} bg-blue-700`}>
              Complete
            </button>
          )}
          {role === "MANAGER" && (order.status === "PENDING" || order.status === "ACCEPTED") && (
            <button type="button" onClick={() => changeStatus(order, "CANCELLED")} disabled={busy !== null} className={`${button} bg-red-700`}>
              Cancel
            </button>
          )}
        </div>

        <details className="mt-3 text-xs text-gray-600">
          <summary className="cursor-pointer">History</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {order.history.map((entry, index) => (
              <li key={index}>
                {formatTime(entry.at)} · {entry.from ?? "new"} → {entry.to} · {entry.by.name} ({entry.by.role})
              </li>
            ))}
          </ul>
        </details>
      </li>
    );
  }

  // ----- Screen -----

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-6">
      {user.role === "MANAGER" && <ManagerNav current="/kitchen" />}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Kitchen queue</h1>
          <p className="text-sm text-gray-600">
            Signed in as {user.name} ({user.role}) · times in {BUSINESS_TIME_ZONE} · refreshes every 10 s
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            Status
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-gray-400 px-2 py-1 text-black"
            >
              <option value="">All active</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Date (placed on)
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded border border-gray-400 px-2 py-1 text-black"
            />
          </label>
          {(statusFilter || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("");
                setDateFilter("");
              }}
              className="underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="mb-4 rounded bg-red-100 p-3 text-red-900">
          {actionError}
        </p>
      )}
      {loadError && (
        <p role="alert" className="mb-4 rounded bg-yellow-100 p-3 text-yellow-900">
          {loadError}
        </p>
      )}
      {!queue && !loadError && <p>Loading queue...</p>}

      {queue && (
        <div className="grid gap-6 md:grid-cols-2">
          <section>
            <h2 className="mb-2 text-lg font-semibold">New (not accepted yet) · {queue.notAccepted.length}</h2>
            {queue.notAccepted.length === 0 && <p className="text-sm text-gray-500">Nothing here.</p>}
            <ul className="flex flex-col gap-3">
              {queue.notAccepted.map(renderOrderCard)}
            </ul>
          </section>
          <section>
            <h2 className="mb-2 text-lg font-semibold">In kitchen (by acceptance time) · {queue.accepted.length}</h2>
            {queue.accepted.length === 0 && <p className="text-sm text-gray-500">Nothing here.</p>}
            <ul className="flex flex-col gap-3">
              {queue.accepted.map(renderOrderCard)}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
