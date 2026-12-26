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
    <nav className="mb-4 flex gap-4 border-b border-gray-300 pb-2 text-sm">
      {LINKS.map((link) =>
        link.href === current ? (
          <span key={link.href} className="font-semibold underline">
            {link.label}
          </span>
        ) : (
          <Link key={link.href} href={link.href} className="text-blue-700 hover:underline">
            {link.label}
          </Link>
        ),
      )}
    </nav>
  );
}
