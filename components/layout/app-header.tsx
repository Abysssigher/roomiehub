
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
  Clock3,
  CheckCircle2,
  ReceiptText,
} from "lucide-react";

import { LogoutButton } from "@/components/logout-button";

const links = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Chores", href: "/chores", icon: ListTodo },
  { label: "Shopping", href: "/shopping", icon: ShoppingBasket },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Household", href: "/household", icon: Settings2 },
];

type NotificationActivity = {
  kind: string;
  itemId: string | null;
  subject: string | null;
  amountCents: number | null;
  occurredAt: string;
};

function formatMoney(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function notificationInfo(activity: NotificationActivity) {
  const subject = activity.subject;

  switch (activity.kind) {
    case "member_joined":
      return {
        title: "New housemate",
        description: subject || "A housemate joined your household",
        href: "/household",
      };

    case "chore_added":
      return {
        title: "Chore added",
        description: subject || "A new chore was added",
        href: "/chores",
      };

    case "chore_completed":
      return {
        title: "Chore completed",
        description: subject || "A chore was completed",
        href: "/chores",
      };

    case "item_added":
      return {
        title: "Shopping item added",
        description: subject || "A new item was added",
        href: "/shopping",
      };

    case "item_purchased":
      return {
        title: "Item purchased",
        description: subject || "A shopping item was purchased",
        href: "/shopping",
      };

    case "expense_added":
      return {
        title: "New shared expense",
        description:
          (subject || "Shared expense") +
          (activity.amountCents !== null
            ? ` — ${formatMoney(activity.amountCents)}`
            : ""),
        href: "/expenses",
      };

    case "payment_recorded":
      return {
        title: "Payment recorded",
        description:
          activity.amountCents !== null
            ? formatMoney(activity.amountCents)
            : "A payment was recorded",
        href: "/expenses",
      };

    default:
      return {
        title: "Household update",
        description: subject || "Your household was updated",
        href: "/dashboard",
      };
  }
}

function formatTime(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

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
          <NotificationsMenu />

          <UserMenu
            userName={userName}
            userEmail={userEmail}
          />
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

function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const [activities, setActivities] = useState<NotificationActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();

    async function loadNotifications() {
      setLoading(true);
      setError(false);

      try {
        const response = await fetch("/api/notifications", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Failed to load notifications");
        }

        const data: unknown = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid notifications response");
        }

        setActivities(data as NotificationActivity[]);
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error(err);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadNotifications();

    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onClick = (event: MouseEvent) => {
      if (
        ref.current &&
        !ref.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex size-10 items-center justify-center rounded-full border border-[#e7ebe4] text-[#607565] transition hover:bg-[#edf2eb]"
      >
        <Bell size={19} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent household activity"
          className="absolute right-4 top-20 z-50 w-[calc(100%-2rem)] max-w-[22rem] overflow-hidden rounded-2xl border border-[#e9ede5] bg-white shadow-xl sm:right-0 sm:top-12 sm:w-[22rem]"
        >
          <div className="flex items-center justify-between border-b border-[#edf0e9] px-5 py-4">
            <div>
              <h3 className="font-bold text-[#2e4734]">
                Notifications
              </h3>
              <p className="text-xs text-[#91a094]">
                Recent household activity
              </p>
            </div>

            <Clock3 size={18} className="text-[#8ca18f]" />
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <p className="p-6 text-center text-sm text-[#829286]">
                Loading notifications...
              </p>
            ) : error ? (
              <p className="p-6 text-center text-sm text-[#b5473a]">
                Unable to load notifications.
                Please close and try again.
              </p>
            ) : activities.length === 0 ? (
              <div className="flex flex-col items-center gap-3 p-8 text-center">
                <CheckCircle2
                  size={30}
                  className="text-[#86aa8d]"
                />
                <p className="text-sm text-[#829286]">
                  No recent activity yet.
                </p>
              </div>
            ) : (
              activities.map((activity, index) => {
                const info = notificationInfo(activity);

                return (
                  <Link
                    key={`${activity.kind}-${activity.itemId}-${activity.occurredAt}-${index}`}
                    href={info.href}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-3 border-b border-[#f0f2ec] px-5 py-4 transition hover:bg-[#f8faf6]"
                  >
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf1e7] text-[#64886a]">
                      {activity.kind.includes("expense") ||
                      activity.kind.includes("payment") ? (
                        <ReceiptText size={17} />
                      ) : (
                        <Bell size={17} />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[#344b39]">
                        {info.title}
                      </span>

                      <span className="mt-1 block break-words text-xs text-[#718474]">
                        {info.description}
                      </span>

                      <span className="mt-2 block text-xs text-[#a0aca2]">
                        {formatTime(activity.occurredAt)}
                      </span>
                    </span>
                  </Link>
                );
              })
            )}
          </div>

          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="block border-t border-[#edf0e9] px-5 py-3 text-center text-sm font-semibold text-[#64886a] hover:bg-[#f8faf6]"
          >
            View Dashboard
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu({
  userName,
  userEmail,
}: {
  userName: string;
  userEmail: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onClick = (event: MouseEvent) => {
      if (
        ref.current &&
        !ref.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial =
    userName.trim().charAt(0).toUpperCase() || "U";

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

        <ChevronDown
          size={15}
          className="hidden text-[#91a494] sm:block"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-40 w-64 overflow-hidden rounded-2xl border border-[#e9ede5] bg-white shadow-lg"
        >
          <div className="border-b border-[#f0f2ec] px-4 py-3">
            <p className="truncate text-sm font-semibold text-[#2e4734]">
              {userName}
            </p>
            <p className="truncate text-xs text-[#8a9489]">
              {userEmail}
            </p>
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
