
"use client";

import { useEffect, useRef, useState } from "react";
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
  LogOut,
} from "lucide-react";

import { LogoutButton } from "@/components/logout-button";

const links = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Chores", href: "/chores", icon: ListTodo },
  { label: "Shopping", href: "/shopping", icon: ShoppingBasket },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Household", href: "/household", icon: Settings2 },
];

export function AppHeader({
  householdName,
  userName,
  userEmail,
}: {
  householdName: string;
  userName: string;
  userEmail: string;
}) {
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
              <span className="max-w-[45vw] truncate sm:max-w-xs">
                {householdName}
              </span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            aria-label="Notifications preview"
            className="flex size-10 items-center justify-center rounded-full border border-[#e7ebe4] text-[#607565]"
          >
            <Bell size={19} />
          </span>

          <UserMenu userName={userName} userEmail={userEmail} />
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

function UserMenu({ userName, userEmail }: { userName: string; userEmail: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = userName.trim().charAt(0).toUpperCase() || "U";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 rounded-full p-0.5 transition hover:bg-[#edf2eb]"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-[#dcebd8] text-sm font-bold text-[#45674d]">
          {initial}
        </span>
        <ChevronDown size={15} className="hidden text-[#91a494] sm:block" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-40 w-64 overflow-hidden rounded-2xl border border-[#e9ede5] bg-white shadow-lg"
        >
          <div className="border-b border-[#f0f2ec] px-4 py-3">
            <p className="truncate text-sm font-semibold text-[#2e4734]">{userName}</p>
            <p className="truncate text-xs text-[#8a9489]">{userEmail}</p>
          </div>
          <Link
            href="/household"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-4 py-3 text-sm text-[#4f6354] hover:bg-[#f4f6f1]"
          >
            <Settings2 size={17} />
            Household settings
          </Link>
          <LogoutButton className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-[#b5473a] hover:bg-[#fdf3f1]">
            <LogOut size={17} />
            Log out
          </LogoutButton>
        </div>
      )}
    </div>
  );
}
