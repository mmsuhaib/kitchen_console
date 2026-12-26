import Link from "next/link";

// Links between the manager's screens. The "_components" folder starts with
// an underscore, so Next.js never turns it into a page URL.
const LINKS = [
  { href: "/kitchen", label: "Kitchen queue" },
  { href: "/manager/menu", label: "Menu" },
  { href: "/manager/reports", label: "Reports" },
];

export default function ManagerNav({ current }: { current: string }) {
  return (
    <nav className="flex gap-1 rounded-xl bg-stone-100 p-1 text-sm">
      {LINKS.map((link) =>
        link.href === current ? (
          <span key={link.href} className="rounded-lg bg-white px-3 py-1.5 font-medium text-stone-900 shadow-sm">
            {link.label}
          </span>
        ) : (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-lg px-3 py-1.5 text-stone-600 hover:bg-white/70 hover:text-stone-900"
          >
            {link.label}
          </Link>
        ),
      )}
    </nav>
  );
}
