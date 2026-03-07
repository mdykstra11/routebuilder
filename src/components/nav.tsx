"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const links = [
  { href: "/", label: "Dashboard", icon: "◉" },
  { href: "/actions", label: "Actions", icon: "✅" },
  { href: "/triggers", label: "Service Addresses", icon: "⚡" },
  { href: "/campaigns", label: "City Campaigns", icon: "📍" },
  { href: "/clients", label: "Client Settings", icon: "⚙" },
  { href: "/budgets", label: "Budgets", icon: "💵" },
  { href: "/reports", label: "Reports", icon: "📊" },
];

const adminLinks = [
  { href: "/settings", label: "Settings", icon: "🔧" },
  { href: "/users", label: "Users", icon: "👤" },
];

interface NavProps {
  pendingActionsCount?: number;
}

export function Nav({ pendingActionsCount = 0 }: NavProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <nav className="w-56 flex-none bg-gray-900 text-gray-100 flex flex-col">
      <div className="px-5 py-5 border-b border-gray-700">
        <div className="text-sm font-semibold text-gray-400 uppercase tracking-widest">
          Campaign
        </div>
        <div className="text-lg font-bold text-white mt-0.5">Tracker</div>
      </div>

      <ul className="flex-1 px-3 py-4 space-y-0.5">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          const showBadge = link.href === "/actions" && pendingActionsCount > 0;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  active
                    ? "bg-blue-600 text-white font-medium"
                    : "text-gray-400 hover:bg-gray-800 hover:text-white"
                }`}
              >
                <span className="text-base leading-none">{link.icon}</span>
                <span className="flex-1">{link.label}</span>
                {showBadge && (
                  <span className="ml-auto bg-orange-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center leading-none">
                    {pendingActionsCount > 99 ? "99+" : pendingActionsCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="px-3 pb-2 border-t border-gray-700 pt-3 space-y-0.5">
        {adminLinks.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                active
                  ? "bg-blue-600 text-white font-medium"
                  : "text-gray-400 hover:bg-gray-800 hover:text-white"
              }`}
            >
              <span className="text-base leading-none">{link.icon}</span>
              <span>{link.label}</span>
            </Link>
          );
        })}
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 hover:text-white transition-colors"
        >
          <span className="text-base leading-none">→</span>
          <span>Log out</span>
        </button>
      </div>
    </nav>
  );
}
