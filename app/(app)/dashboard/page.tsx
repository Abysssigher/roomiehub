
import Link from "next/link";

import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock3,
  Plus,
  ShoppingBasket,
  Sparkles,
  Users,
  Wallet,
  ListTodo,
  TrendingUp,
  ReceiptText,
} from "lucide-react";

// Temporary mock data.
// Other team members will connect live Supabase data later.

const chores = [
  {
    title: "Take out the trash",
    assignee: "Alex",
    due: "Today",
    done: false,
  },
  {
    title: "Clean the kitchen",
    assignee: "Sam",
    due: "Tomorrow",
    done: false,
  },
  {
    title: "Water the plants",
    assignee: "You",
    due: "Friday",
    done: true,
  },
];

const shopping = [
  {
    name: "Milk",
    category: "Groceries",
    purchased: false,
  },
  {
    name: "Eggs",
    category: "Groceries",
    purchased: false,
  },
  {
    name: "Dish soap",
    category: "Supplies",
    purchased: true,
  },
];

const activities = [
  {
    text: "Alex added a new chore",
    time: "2 hours ago",
  },
  {
    text: "Sam updated the shopping list",
    time: "Yesterday",
  },
  {
    text: "A shared expense was recorded",
    time: "2 days ago",
  },
];

const cards = [
  {
    label: "Pending Chores",
    value: "4",
    detail: "2 due this week",
    icon: ListTodo,
    bg: "bg-[#eaf1e7]",
    fg: "text-[#56805e]",
  },
  {
    label: "Shopping Items",
    value: "7",
    detail: "3 still needed",
    icon: ShoppingBasket,
    bg: "bg-[#fff0df]",
    fg: "text-[#c38a4e]",
  },
  {
    label: "My Balance",
    value: "-$25.00",
    detail: "You owe the household",
    icon: Wallet,
    bg: "bg-[#f2eafa]",
    fg: "text-[#9670b1]",
  },
  {
    label: "Housemates",
    value: "4",
    detail: "Sharing this home",
    icon: Users,
    bg: "bg-[#e8f1fa]",
    fg: "text-[#668db4]",
  },
];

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

export default function DashboardPage() {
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
          ({
            label,
            value,
            detail,
            icon: Icon,
            bg,
            fg,
          }) => (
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

      {/* Chores and Shopping */}
      <section className="grid gap-6 xl:grid-cols-2">

        {/* Upcoming Chores */}
        <div className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm">
          <SectionTitle
            title="Upcoming Chores"
            href="/chores"
          />

          <div className="space-y-3">
            {chores.map((chore) => (
              <div
                key={chore.title}
                className="flex items-center gap-3 rounded-xl bg-[#f8faf6] p-4"
              >
                {chore.done ? (
                  <CheckCircle2
                    size={21}
                    className="shrink-0 text-[#6c9b73]"
                  />
                ) : (
                  <Circle
                    size={21}
                    className="shrink-0 text-[#b2bfb1]"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold ${
                      chore.done
                        ? "text-[#9ba79c] line-through"
                        : "text-[#334739]"
                    }`}
                  >
                    {chore.title}
                  </p>

                  <p className="mt-1 text-xs text-[#93a096]">
                    Assigned to {chore.assignee}
                  </p>
                </div>

                <span className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-medium text-[#7c8e80]">
                  {chore.due}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Shopping List */}
        <div className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm">
          <SectionTitle
            title="Shopping List"
            href="/shopping"
          />

          <div className="space-y-3">
            {shopping.map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-3 rounded-xl bg-[#f8faf6] p-4"
              >
                {item.purchased ? (
                  <CheckCircle2
                    size={21}
                    className="shrink-0 text-[#6c9b73]"
                  />
                ) : (
                  <Circle
                    size={21}
                    className="shrink-0 text-[#b2bfb1]"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold ${
                      item.purchased
                        ? "text-[#9ba79c] line-through"
                        : "text-[#334739]"
                    }`}
                  >
                    {item.name}
                  </p>

                  <p className="mt-1 text-xs text-[#93a096]">
                    {item.category}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    item.purchased
                      ? "bg-[#e9f2e6] text-[#658b6a]"
                      : "bg-[#fff0dc] text-[#b6874d]"
                  }`}
                >
                  {item.purchased
                    ? "Purchased"
                    : "Needed"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Activity and Expense Overview */}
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

          <div className="space-y-5">
            {activities.map((activity) => (
              <div
                key={activity.text}
                className="flex items-start gap-3"
              >
                <div className="mt-1 size-2 shrink-0 rounded-full bg-[#8db497]" />

                <div className="flex-1">
                  <p className="text-sm font-medium text-[#405446]">
                    {activity.text}
                  </p>

                  <p className="mt-1 text-xs text-[#98a49a]">
                    {activity.time}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Expense Overview */}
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
            without the awkward conversations.
          </p>

          <div className="mt-6 rounded-xl bg-white/70 p-4">
            <p className="text-xs font-medium text-[#829786]">
              This month&apos;s shared spending
            </p>

            <div className="mt-2 flex items-center gap-2">
              <p className="text-2xl font-bold text-[#35563d]">
                $248.50
              </p>

              <TrendingUp
                size={19}
                className="text-[#6b9a74]"
              />
            </div>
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

      {/* Friendly Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6ebe3] pt-6">
        <div className="flex items-center gap-2 text-xs text-[#9ba79c]">
          <CalendarDays size={15} />
          Made for a happier shared home.
        </div>

        <p className="text-xs text-[#9ba79c]">
          Preview mode — sample household data
        </p>
      </div>
    </div>
  );
}
