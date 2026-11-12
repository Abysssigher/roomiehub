import { Suspense } from "react";
import { redirect } from "next/navigation";

import { ExpensesView } from "@/features/expenses/expenses-view";
import { suggestTransfers } from "@/features/expenses/money";
import {
  getBalances,
  getExpenses,
  getSettlements,
} from "@/features/expenses/queries";
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";

// Everything here reads the session, so it streams in behind <Suspense>
// (cacheComponents flags request-time reads outside a boundary).
export default function ExpensesPage() {
  return (
    <Suspense fallback={<ExpensesSkeleton />}>
      <ExpensesData />
    </Suspense>
  );
}

async function ExpensesData() {
  const [user, members, expenses, settlements, balances] = await Promise.all([
    getCurrentUser(),
    getHouseholdMembers(),
    getExpenses(),
    getSettlements(),
    getBalances(),
  ]);
  if (!user) redirect("/auth/login");

  return (
    <ExpensesView
      meId={user.id}
      members={members}
      expenses={expenses}
      settlements={settlements}
      balances={balances}
      suggestions={suggestTransfers(balances)}
    />
  );
}

function ExpensesSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading expenses">
      <div className="space-y-3">
        <div className="h-9 w-48 animate-pulse rounded-xl bg-[#eef3ea]" />
        <div className="h-5 w-80 max-w-full animate-pulse rounded-lg bg-[#f1f4ee]" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="h-52 animate-pulse rounded-2xl bg-[#eef3ea]" />
        <div className="h-52 animate-pulse rounded-2xl bg-white xl:col-span-2" />
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}
