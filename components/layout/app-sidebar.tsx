
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ListTodo,
  ShoppingBasket,
  Wallet,
  House,
  Settings2,
  Heart,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Chores", href: "/chores", icon: ListTodo },
  { name: "Shopping List", href: "/shopping", icon: ShoppingBasket },
  { name: "Expenses", href: "/expenses", icon: Wallet },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-[#e7e9e1] bg-white px-4 py-7 md:flex">
      <Link
        href="/dashboard"
        className="mb-12 flex items-center gap-3 px-3"
      >
        <div className="flex size-11 items-center justify-center rounded-2xl bg-[#e6eee3] text-[#446b51]">
          <House size={23} />
        </div>

        <div>
          <p className="text-xl font-bold tracking-tight text-[#263a2d]">
            RoomieHub
          </p>
          <p className="text-xs text-[#8a9489]">
            Better living, together.
          </p>
        </div>
      </Link>

      <p className="mb-4 px-4 text-xs font-semibold uppercase tracking-widest text-[#9ca69b]">
        Workspace
      </p>

      <nav className="space-y-2">
        {navigation.map(({ name, href, icon: Icon }) => {
          const active =
            pathname === href ||
            pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#eaf1e7] text-[#416b4b]"
                  : "text-[#68746b] hover:bg-[#f4f6f1] hover:text-[#263a2d]"
              }`}
            >
              <Icon size={19} />
              {name}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-4 border-t border-[#edf0e9] pt-5">
        <Link
          href="/household"
          className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-[#68746b] hover:bg-[#f4f6f1]"
        >
          <Settings2 size={19} />
          Household Settings
        </Link>

        <div className="rounded-2xl bg-[#f1f5ee] p-5">
          <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-white text-[#719477]">
            <Heart size={18} />
          </div>

          <p className="text-sm font-semibold text-[#36503d]">
            Home is better together
          </p>

          <p className="mt-2 text-xs leading-5 text-[#8a9b8c]">
            A little teamwork makes everyday living easier.
          </p>
        </div>

        <p className="px-3 text-xs text-[#a2ada2]">
          © 2026 RoomieHub
        </p>
      </div>
    </aside>
  );
}
