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
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-gray-300 p-6">
        <h1 className="mb-4 text-xl font-semibold">Kitchen Console login</h1>

        {user ? (
          <p className="rounded bg-green-100 p-3 text-green-900">
            Signed in as <strong>{user.name}</strong> ({user.role}).
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Email
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded border border-gray-400 px-3 py-2 text-base text-black"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded border border-gray-400 px-3 py-2 text-base text-black"
              />
            </label>

            {error && (
              <p role="alert" className="rounded bg-red-100 p-2 text-sm text-red-900">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
