import Link from "next/link";
import type { ReactNode } from "react";

// The bar at the top of every staff screen: app name, who is signed in, and
// (for the manager) the links between screens. It only displays things;
// it does not check permissions — the server does that on every request.

export default function AppHeader({
  user,
  nav,
}: {
  user?: { name: string; role: string } | null;
  nav?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2 font-semibold text-stone-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-base text-white">
              🍳
            </span>
            Kitchen Console
          </span>
          {nav}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user && (
            <span className="flex items-center gap-2 text-stone-600">
              {user.name}
              <span className="badge bg-orange-100 text-orange-800">{user.role}</span>
            </span>
          )}
          <Link href="/login" className="text-stone-500 hover:text-stone-900">
            Switch user
          </Link>
        </div>
      </div>
    </header>
  );
}
