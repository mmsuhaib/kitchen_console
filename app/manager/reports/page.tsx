"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ManagerNav from "@/app/_components/ManagerNav";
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
  // Starts on today's date in the restaurant's timezone, not the computer's.
  const [date, setDate] = useState(() => businessDateOf(new Date()));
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

  const box = "rounded-lg border border-gray-300 p-4";

  // ----- Screen -----

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <ManagerNav current="/manager/reports" />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Daily report</h1>
          <p className="text-sm text-gray-600">
            Business day in {BUSINESS_TIME_ZONE}. Orders count on the day they were completed.
          </p>
        </div>
        <div className="flex items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded border border-gray-400 px-2 py-1 text-black"
            />
          </label>
          <button type="button" onClick={loadReport} disabled={loading || !date} className="underline disabled:opacity-50">
            Refresh
          </button>
        </div>
      </div>

      {!date && <p className="mb-4 text-sm text-gray-600">Pick a date to see its report.</p>}
      {error && (
        <p role="alert" className="mb-4 rounded bg-red-100 p-3 text-red-900">
          {error}
        </p>
      )}
      {loading && !report && <p>Loading report...</p>}

      {report && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4">
            <div className={box}>
              <p className="text-sm text-gray-600">Completed orders</p>
              <p className="text-3xl font-semibold">{report.completedCount}</p>
            </div>
            <div className={box}>
              <p className="text-sm text-gray-600">Revenue</p>
              <p className="text-3xl font-semibold">{report.revenue}</p>
            </div>
          </div>

          <h2 className="mb-2 text-lg font-semibold">Completed orders (stored order totals)</h2>
          {report.completedOrders.length === 0 ? (
            <p className="mb-4 text-sm text-gray-500">No orders were completed on {report.date}.</p>
          ) : (
            <table className="mb-4 w-full text-sm">
              <thead>
                <tr className="border-b border-gray-300 text-left text-gray-600">
                  <th className="py-1">Order</th>
                  <th className="py-1">Completed at</th>
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {report.completedOrders.map((order) => (
                  <tr key={order.id} className="border-b border-gray-100">
                    <td className="py-1">{order.reference}</td>
                    <td className="py-1">{formatTime(order.completedAt)}</td>
                    <td className="py-1 text-right">{order.total}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="pt-2" colSpan={2}>
                    Total ({report.completedCount} orders)
                  </td>
                  <td className="pt-2 text-right">{report.revenue}</td>
                </tr>
              </tfoot>
            </table>
          )}

          <p className="rounded bg-gray-100 p-3 text-sm text-gray-700">
            {report.notIncludedInRevenue.cancelledCount === 0
              ? "No orders were cancelled on this day."
              : `${report.notIncludedInRevenue.cancelledCount} cancelled order${
                  report.notIncludedInRevenue.cancelledCount === 1 ? "" : "s"
                } (${report.notIncludedInRevenue.cancelledValue}) not included in revenue.`}
          </p>
        </>
      )}
    </main>
  );
}
