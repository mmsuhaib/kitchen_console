"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ManagerNav from "@/app/_components/ManagerNav";
import AppHeader from "@/app/_components/AppHeader";
import { BUSINESS_TIME_ZONE, businessDateOf } from "@/lib/business-time";

// ----- Shape of the report the API sends back -----

type DailyReport = {
  date: string;
  timeZone: string;
  completedCount: number;
  revenue: string;
  completedOrders: { id: number; reference: string; completedAt: string; total: string }[];
  notIncludedInRevenue: { cancelledCount: number; cancelledValue: string };
};

// Saved by the login page. Used ONLY to decide whether to show this screen:
// the server checks the real role on every request.
type CurrentUser = { name: string; role: string };
const CURRENT_USER_KEY = "current-user";

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: BUSINESS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ManagerReportsPage() {
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  // The chosen business day. It is set to today (in the restaurant's timezone, not the
  // computer's) in the effect below: reading the clock during render is not allowed,
  // because Next.js also renders this page ahead of time, when "today" is unknown.
  const [date, setDate] = useState("");
  const [report, setReport] = useState<DailyReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    setDate(businessDateOf(new Date())); // read the clock only here, in the browser
    setUser(saved);
  }, [router]);

  // ----- Load the report for the chosen day -----

  const loadReport = useCallback(async () => {
    if (!date) return; // the date box was cleared
    setLoading(true);
    try {
      const response = await fetch(`/api/reports/daily?date=${encodeURIComponent(date)}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not load the report");
        setReport(null);
        return;
      }
      setReport(data);
      setError(null);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }, [date, router]);

  useEffect(() => {
    // loadReport sets state only after the network answers (or not at all), not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user) loadReport();
  }, [user, loadReport]);

  if (!user) return null; // deciding where to send the user

  // ----- Screen -----

  return (
    <>
      <AppHeader user={user} nav={<ManagerNav current="/manager/reports" />} />
      <main className="mx-auto w-full max-w-3xl flex-1 p-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-stone-900">Daily report</h1>
            <p className="text-sm text-stone-500">
              Business day in {BUSINESS_TIME_ZONE}. Orders count on the day they were completed.
            </p>
          </div>
          <div className="flex items-end gap-2">
            <label className="field-label">
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input normal-case tracking-normal"
              />
            </label>
            <button type="button" onClick={loadReport} disabled={loading || !date} className="btn btn-ghost">
              ↻ Refresh
            </button>
          </div>
        </div>

        {!date && <p className="alert alert-info mb-4">Pick a date to see its report.</p>}
        {error && (
          <p role="alert" className="alert alert-error mb-4">
            {error}
          </p>
        )}
        {loading && !report && <p className="text-stone-500">Loading report...</p>}

        {report && (
          <>
            <div className="mb-6 grid grid-cols-2 gap-4">
              <div className="card p-5">
                <p className="text-sm font-medium text-stone-500">Completed orders</p>
                <p className="mt-1 text-4xl font-bold text-stone-900">{report.completedCount}</p>
              </div>
              <div className="card bg-gradient-to-br from-orange-500 to-orange-600 p-5 ring-0">
                <p className="text-sm font-medium text-orange-100">Revenue</p>
                <p className="mt-1 text-4xl font-bold text-white">₹{report.revenue}</p>
              </div>
            </div>

            <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">
              Completed orders (stored order totals)
            </h2>
            {report.completedOrders.length === 0 ? (
              <p className="mb-4 rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
                No orders were completed on {report.date}.
              </p>
            ) : (
              <div className="card mb-4 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-stone-50">
                    <tr className="text-left text-xs tracking-wide text-stone-500 uppercase">
                      <th className="px-4 py-2.5 font-medium">Order</th>
                      <th className="px-4 py-2.5 font-medium">Completed at</th>
                      <th className="px-4 py-2.5 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.completedOrders.map((order) => (
                      <tr key={order.id}>
                        <td className="px-4 py-2.5 font-medium">{order.reference}</td>
                        <td className="px-4 py-2.5 text-stone-600">{formatTime(order.completedAt)}</td>
                        <td className="px-4 py-2.5 text-right">₹{order.total}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-stone-200 bg-stone-50">
                    <tr className="font-semibold">
                      <td className="px-4 py-3" colSpan={2}>
                        Total ({report.completedCount} orders)
                      </td>
                      <td className="px-4 py-3 text-right">₹{report.revenue}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <p className="alert alert-info">
              {report.notIncludedInRevenue.cancelledCount === 0
                ? "No orders were cancelled on this day."
                : `${report.notIncludedInRevenue.cancelledCount} cancelled order${
                    report.notIncludedInRevenue.cancelledCount === 1 ? "" : "s"
                  } (₹${report.notIncludedInRevenue.cancelledValue}) not included in revenue.`}
            </p>
          </>
        )}
      </main>
    </>
  );
}
