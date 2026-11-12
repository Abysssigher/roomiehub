// Server-only reads for Expenses. Import from Server Components and Route
// Handlers, never from a "use client" file. RLS limits every query to the
// logged-in user's household, so none of these take a household id.
//
// Dashboard: use getMyBalanceCents() and getMonthlySpendingCents() —
// please don't recompute balances yourself.

import { cache } from "react";

import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import type {
  Expense,
  MemberBalance,
  Settlement,
} from "@/features/expenses/types";

export type ExpenseRow = {
  id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  created_by: string;
  created_at: string;
  expense_shares: {
    user_id: string;
    share_cents: number;
    disputed_at: string | null;
  }[];
};

export type SettlementRow = {
  id: string;
  from_user: string;
  to_user: string;
  amount_cents: number;
  created_by: string;
  created_at: string;
};

type BalanceRow = {
  user_id: string;
  paid_cents: number;
  owed_cents: number;
  sent_cents: number;
  received_cents: number;
  net_cents: number;
};

export const EXPENSE_SELECT =
  "id, description, amount_cents, paid_by, created_by, created_at, expense_shares(user_id, share_cents, disputed_at)";

export function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    description: row.description,
    amountCents: row.amount_cents,
    paidBy: row.paid_by,
    createdBy: row.created_by,
    createdAt: row.created_at,
    shares: row.expense_shares
      .map((s) => ({
        userId: s.user_id,
        shareCents: s.share_cents,
        disputedAt: s.disputed_at,
      }))
      .sort((a, b) => (a.userId < b.userId ? -1 : 1)),
  };
}

export function toSettlement(row: SettlementRow): Settlement {
  return {
    id: row.id,
    fromUser: row.from_user,
    toUser: row.to_user,
    amountCents: row.amount_cents,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

/** Newest first. Throws on database errors. */
export const getExpenses = cache(async (limit = 100): Promise<Expense[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select(EXPENSE_SELECT)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ExpenseRow[]>();
  if (error) throw error;
  return (data ?? []).map(toExpense);
});

/** Newest first. Throws on database errors. */
export const getSettlements = cache(
  async (limit = 100): Promise<Settlement[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("settlements")
      .select("id, from_user, to_user, amount_cents, created_by, created_at")
      .order("created_at", { ascending: false })
      .limit(limit)
      .returns<SettlementRow[]>();
    if (error) throw error;
    return (data ?? []).map(toSettlement);
  },
);

/** Everyone's balance in the household (includes former members with history). */
export const getBalances = cache(async (): Promise<MemberBalance[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_household_balances");
  if (error) throw error;
  // bigint columns may arrive as strings
  return ((data ?? []) as BalanceRow[]).map((r) => ({
    userId: r.user_id,
    paidCents: Number(r.paid_cents),
    owedCents: Number(r.owed_cents),
    sentCents: Number(r.sent_cents),
    receivedCents: Number(r.received_cents),
    netCents: Number(r.net_cents),
  }));
});

/** The logged-in user's net balance: > 0 they're owed, < 0 they owe. */
export async function getMyBalanceCents(): Promise<number> {
  const user = await getCurrentUser();
  if (!user) return 0;
  const balances = await getBalances();
  return balances.find((b) => b.userId === user.id)?.netCents ?? 0;
}

/** Total of all household expenses created this calendar month (UTC). */
export async function getMonthlySpendingCents(): Promise<number> {
  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("amount_cents")
    .gte("created_at", monthStart.toISOString())
    .returns<{ amount_cents: number }[]>();
  if (error) throw error;
  return (data ?? []).reduce((sum, r) => sum + r.amount_cents, 0);
}
