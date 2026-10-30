
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  House,
  Menu,
  X,
  LayoutDashboard,
  ListTodo,
  ShoppingBasket,
  Wallet,
  Settings2,
  ChevronDown,
} from "lucide-react";

const links = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Chores", href: "/chores", icon: ListTodo },
  { label: "Shopping", href: "/shopping", icon: ShoppingBasket },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Household", href: "/household", icon: Settings2 },
];

export function AppHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-[#e9ede5] bg-white/95 backdrop-blur">
      <div className="flex h-20 items-center justify-between gap-4 px-5 md:px-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded-xl p-2 text-[#536c59] hover:bg-[#edf2eb] md:hidden"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#94a095]">
              Your Household
            </p>

            <h2 className="flex items-center gap-2 text-lg font-bold text-[#2e4734]">
              <House size={18} className="text-[#6d9674]" />
              Our Happy Home
              <ChevronDown size={16} className="text-[#91a494]" />
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden rounded-full bg-[#eef5e9] px-4 py-2 text-xs font-semibold text-[#52765a] sm:block">
            Demo Workspace
          </span>

          <span
            aria-label="Notifications preview"
            className="flex size-10 items-center justify-center rounded-full border border-[#e7ebe4] text-[#607565]"
          >
            <Bell size={19} />
          </span>

          <div
            aria-label="Demo user"
            className="flex size-10 items-center justify-center rounded-full bg-[#dcebd8] text-sm font-bold text-[#45674d]"
          >
            U
          </div>
        </div>
      </div>

      {menuOpen && (
        <nav className="border-t border-[#edf0e9] bg-white p-4 md:hidden">
          {links.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href ||
              pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm ${
                  active
                    ? "bg-[#eaf1e7] font-semibold text-[#416b4b]"
                    : "text-[#68746b]"
                }`}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
