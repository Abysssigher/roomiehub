import { redirect } from "next/navigation";

import { ExpensesView } from "@/features/expenses/expenses-view";
import { suggestTransfers } from "@/features/expenses/money";
import {
  getBalances,
  getExpenses,
  getSettlements,
} from "@/features/expenses/queries";
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";

export default async function ExpensesPage() {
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
