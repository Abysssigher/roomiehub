import { NextResponse } from "next/server";

import { apiError, readJson } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { parseExpenseInput } from "@/features/expenses/input";
import {
  EXPENSE_SELECT,
  getExpenses,
  toExpense,
  type ExpenseRow,
} from "@/features/expenses/queries";

// GET /api/expenses → newest 100 expenses with their shares
export async function GET() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(await getExpenses());
  } catch (error) {
    return expenseDbError(error as { message?: string });
  }
}

// POST /api/expenses  { description, amountCents, paidBy, participantIds }
// → 201 Expense (split equally by the database)
export async function POST(request: Request) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const input = parseExpenseInput(await readJson(request));
  if (typeof input === "string") return apiError(400, input);

  const { data: created, error } = await auth.supabase
    .rpc("create_expense", {
      p_description: input.description,
      p_amount_cents: input.amountCents,
      p_paid_by: input.paidBy,
      p_participant_ids: input.participantIds,
    })
    .single<{ id: string }>();
  if (error || !created) return expenseDbError(error);

  const { data, error: readError } = await auth.supabase
    .from("expenses")
    .select(EXPENSE_SELECT)
    .eq("id", created.id)
    .single<ExpenseRow>();
  if (readError || !data) return expenseDbError(readError);

  return NextResponse.json(toExpense(data), { status: 201 });
}
