
import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  ListTodo,
  Plus,
  ReceiptText,
  ShoppingBasket,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import {
  getDashboardSummary,
  getRecentActivity,
  type Activity,
} from "@/lib/db/dashboard";

// Convert cents to US dollars.
function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

// Format the activity timestamp using Chicago time.
function activityTime(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  }).format(date);
}

// Convert activity types into readable descriptions.
function activityDescription(activity: Activity) {
  const subject = activity.subject;

  switch (activity.kind) {
    case "member_joined":
      return "A housemate joined the household";

    case "chore_added":
      return subject
        ? `Chore added: ${subject}`
        : "A chore was added";

    case "chore_completed":
      return subject
        ? `Chore completed: ${subject}`
        : "A chore was completed";

    case "item_added":
      return subject
        ? `Shopping item added: ${subject}`
        : "A shopping item was added";

    case "item_purchased":
      return subject
        ? `Purchased: ${subject}`
        : "A shopping item was purchased";

    case "expense_added":
      return subject
        ? `Expense added: ${subject}${
            activity.amountCents !== null
              ? ` (${money(activity.amountCents)})`
              : ""
          }`
        : "A shared expense was added";

    case "payment_recorded":
      return activity.amountCents !== null
        ? `Payment recorded: ${money(activity.amountCents)}`
        : "A payment was recorded";

    default:
      return "Household activity updated";
  }
}

// Reusable section heading.
function SectionTitle({
  title,
  href,
}: {
  title: string;
  href: string;
}) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold text-[#2e4033]">
        {title}
      </h2>

      <Link
        href={href}
        className="flex items-center gap-1 text-sm font-semibold text-[#64886a] hover:text-[#355b3e]"
      >
        View all
        <ArrowRight size={15} />
      </Link>
    </div>
  );
}

// Page entry point.
// Suspense allows dynamic Supabase data to stream separately.
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}

// Loading skeleton displayed while fetching dashboard data.
function DashboardLoading() {
  return (
    <div
      className="space-y-8 animate-pulse"
      role="status"
      aria-label="Loading dashboard"
    >
      <div className="h-64 rounded-3xl bg-[#e8f0e3]" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-40 rounded-2xl border border-[#edf0e9] bg-white"
          />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-64 rounded-2xl bg-white" />
        <div className="h-64 rounded-2xl bg-white" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="h-56 rounded-2xl bg-white xl:col-span-2" />
        <div className="h-56 rounded-2xl bg-[#eaf0e5]" />
      </div>

      <span className="sr-only">Loading dashboard data...</span>
    </div>
  );
}

// Server Component that fetches real Supabase data.
async function DashboardContent() {
  const [summary, recentActivity] = await Promise.all([
    getDashboardSummary(),
    getRecentActivity(8),
  ]);

  const balance = summary.expenses.myNetCents;

  // Build cards from live Supabase data.
  const cards = [
    {
      label: "Pending Chores",
      value: String(summary.chores.pending),
      detail: `${summary.chores.dueThisWeek} due this week`,
      icon: ListTodo,
      bg: "bg-[#eaf1e7]",
      fg: "text-[#56805e]",
    },
    {
      label: "Shopping Items",
      value: String(summary.shopping.total),
      detail: `${summary.shopping.needed} still needed`,
      icon: ShoppingBasket,
      bg: "bg-[#fff0df]",
      fg: "text-[#c38a4e]",
    },
    {
      label: "My Balance",
      value: money(balance),
      detail:
        balance > 0
          ? "Housemates owe you"
          : balance < 0
            ? "You owe housemates"
            : "All settled up",
      icon: Wallet,
      bg: "bg-[#f2eafa]",
      fg: "text-[#9670b1]",
    },
    {
      label: "Housemates",
      value: String(summary.memberCount),
      detail: "Members sharing this home",
      icon: Users,
      bg: "bg-[#e8f1fa]",
      fg: "text-[#668db4]",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-[#e8f0e3] p-7 md:p-10">
        <div className="relative z-10 max-w-xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-xs font-semibold text-[#58765d]">
            <Sparkles size={15} />
            A little more organized, every day
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[#2f4936] md:text-4xl">
            Welcome home! 🌿
          </h1>

          <p className="mt-3 text-lg font-semibold text-[#45684b]">
            {summary.household.name}
          </p>

          <p className="mt-4 max-w-lg leading-7 text-[#607465]">
            A happy home starts with teamwork. Stay on top of
            chores, shopping, and shared expenses — all in one
            cozy place.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/chores"
              className="inline-flex items-center gap-2 rounded-xl bg-[#477451] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#365e40]"
            >
              <Plus size={17} />
              Manage Chores
            </Link>

            <Link
              href="/shopping"
              className="inline-flex items-center gap-2 rounded-xl border border-[#d1dfcf] bg-white px-5 py-3 text-sm font-semibold text-[#45684b] transition hover:bg-[#f8fbf6]"
            >
              Shopping List
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -right-16 size-72 rounded-full bg-[#d1e3ca]/70"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 top-10 size-28 rounded-full bg-[#f5f9f0]/70"
        />
      </section>

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(
          ({ label, value, detail, icon: Icon, bg, fg }) => (
            <div
              key={label}
              className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div
                className={`mb-5 inline-flex size-12 items-center justify-center rounded-2xl ${bg} ${fg}`}
              >
                <Icon size={23} />
              </div>

              <p className="text-sm font-medium text-[#859087]">
                {label}
              </p>

              <p className="mt-2 text-3xl font-bold tracking-tight text-[#2c3e31]">
                {value}
              </p>

              <p className="mt-2 text-xs text-[#91a094]">
                {detail}
              </p>
            </div>
          )
        )}
      </section>

      {/* Chores and Shopping Overview */}
      <section className="grid gap-6 xl:grid-cols-2">
        {/* Chores Overview */}
        <div className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm">
          <SectionTitle
            title="Chores Overview"
            href="/chores"
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#f8faf6] p-4">
              <p className="text-xs text-[#7c8e80]">
                Due this week
              </p>
              <p className="mt-2 text-2xl font-bold text-[#334739]">
                {summary.chores.dueThisWeek}
              </p>
            </div>

            <div className="rounded-xl bg-[#f8faf6] p-4">
              <p className="text-xs text-[#7c8e80]">
                Assigned to me
              </p>
              <p className="mt-2 text-2xl font-bold text-[#334739]">
                {summary.chores.mine}
              </p>
            </div>

            <div className="rounded-xl bg-[#f8faf6] p-4">
              <p className="text-xs text-[#7c8e80]">
                Overdue
              </p>
              <p className="mt-2 text-2xl font-bold text-[#334739]">
                {summary.chores.overdue}
              </p>
            </div>

            <div className="rounded-xl bg-[#f8faf6] p-4">
              <p className="text-xs text-[#7c8e80]">
                Completed in last 7 days
              </p>
              <p className="mt-2 text-2xl font-bold text-[#334739]">
                {summary.chores.completedThisWeek}
              </p>
            </div>
          </div>
        </div>

        {/* Shopping Overview */}
        <div className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm">
          <SectionTitle
            title="Shopping Overview"
            href="/shopping"
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-[#f8faf6] p-4">
              <span className="text-sm font-semibold text-[#334739]">
                Items on your list
              </span>

              <span className="text-lg font-bold text-[#334739]">
                {summary.shopping.total}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-[#fff8ee] p-4">
              <span className="text-sm font-semibold text-[#8d6d41]">
                Still needed
              </span>

              <span className="text-lg font-bold text-[#8d6d41]">
                {summary.shopping.needed}
              </span>
            </div>

            <Link
              href="/shopping"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#64886a] hover:text-[#355b3e]"
            >
              Open shopping list
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* Activity and Expenses */}
      <section className="grid gap-6 xl:grid-cols-3">
        {/* Recent Activity */}
        <div className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm xl:col-span-2">
          <div className="mb-5 flex items-center gap-2">
            <Clock3
              size={20}
              className="text-[#6c9673]"
            />

            <h2 className="text-lg font-bold text-[#2e4033]">
              Recent Activity
            </h2>
          </div>

          {recentActivity.length === 0 ? (
            <p className="rounded-xl bg-[#f8faf6] p-4 text-sm text-[#7c8e80]">
              No recent activity yet. Your household updates
              will appear here.
            </p>
          ) : (
            <div className="space-y-5">
              {recentActivity.map((activity) => (
                <div
                  key={`${activity.kind}-${activity.itemId}-${activity.occurredAt}`}
                  className="flex items-start gap-3"
                >
                  <div className="mt-1.5 size-2 shrink-0 rounded-full bg-[#8db497]" />

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#405446]">
                      {activityDescription(activity)}
                    </p>

                    <p className="mt-1 text-xs text-[#98a49a]">
                      {activityTime(activity.occurredAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Shared Expenses */}
        <div className="rounded-2xl bg-[#eaf0e5] p-6">
          <div className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-white/70 text-[#64856a]">
            <ReceiptText size={24} />
          </div>

          <h2 className="text-xl font-bold text-[#304b37]">
            Shared Expenses
          </h2>

          <p className="mt-3 text-sm leading-7 text-[#718674]">
            Keep shared spending transparent and fair.
            Track what everyone paid and settle balances
            together.
          </p>

          <div className="mt-6 rounded-xl bg-white/70 p-4">
            <p className="text-xs font-medium text-[#829786]">
              This month&apos;s shared spending
            </p>

            <p className="mt-2 text-2xl font-bold text-[#35563d]">
              {money(summary.expenses.thisMonthCents)}
            </p>
          </div>

          <Link
            href="/expenses"
            className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#4b7654]"
          >
            Review Expenses
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6ebe3] pt-6">
        <div className="flex items-center gap-2 text-xs text-[#9ba79c]">
          <CalendarDays size={15} />
          Made for a happier shared home.
        </div>

        <p className="text-xs text-[#9ba79c]">
          Live household data
        </p>
      </div>
    </div>
  );
}
