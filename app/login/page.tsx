"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type LoggedInUser = { id: number; name: string; email: string; role: string };

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<LoggedInUser | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Login failed");
        return;
      }
      setPassword("");
      // Remember who signed in, so screens know which buttons to show.
      // This is only for display: the server checks the real role on every request.
      localStorage.setItem("current-user", JSON.stringify({ name: data.user.name, role: data.user.role }));

      // Each role has its own screen.
      if (data.user.role === "CASHIER") {
        router.replace("/cashier");
        return;
      }
      if (["KITCHEN", "FULFILMENT", "MANAGER"].includes(data.user.role)) {
        router.replace("/kitchen");
        return;
      }
      setUser(data.user);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-br from-orange-50 via-stone-50 to-amber-50 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-600 text-3xl text-white shadow-lg shadow-orange-200">
            🍳
          </span>
          <div>
            <h1 className="text-2xl font-semibold text-stone-900">Kitchen Console</h1>
            <p className="text-sm text-stone-500">Sign in to take, cook and complete orders</p>
          </div>
        </div>

        <div className="card p-6">
          {user ? (
            <p className="alert alert-success">
              Signed in as <strong>{user.name}</strong> ({user.role}).
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <label className="field-label">
                Email
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@demo.test"
                  className="input text-base normal-case tracking-normal"
                />
              </label>
              <label className="field-label">
                Password
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input text-base normal-case tracking-normal"
                />
              </label>

              {error && (
                <p role="alert" className="alert alert-error">
                  {error}
                </p>
              )}

              <button type="submit" disabled={submitting} className="btn btn-primary py-2.5 text-base">
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
