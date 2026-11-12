import { NextResponse } from "next/server";

import { apiError, readJson } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { UUID, parseExpenseInput } from "@/features/expenses/input";
import {
  EXPENSE_SELECT,
  toExpense,
  type ExpenseRow,
} from "@/features/expenses/queries";

type Params = { params: Promise<{ id: string }> };

// PATCH /api/expenses/:id  { description, amountCents, paidBy, participantIds }
// → Expense (re-split). Creator or payer only.
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, "That expense doesn't exist.");

  const input = parseExpenseInput(await readJson(request));
  if (typeof input === "string") return apiError(400, input);

  const { error } = await auth.supabase.rpc("update_expense", {
    p_expense_id: id,
    p_description: input.description,
    p_amount_cents: input.amountCents,
    p_paid_by: input.paidBy,
    p_participant_ids: input.participantIds,
  });
  if (error) return expenseDbError(error);

  const { data, error: readError } = await auth.supabase
    .from("expenses")
    .select(EXPENSE_SELECT)
    .eq("id", id)
    .single<ExpenseRow>();
  if (readError || !data) return expenseDbError(readError);

  return NextResponse.json(toExpense(data));
}

// DELETE /api/expenses/:id → 204. Creator or payer only (RLS); otherwise 404.
export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, "That expense doesn't exist.");

  const { data, error } = await auth.supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return expenseDbError(error);
  if (!data?.length) {
    return apiError(
      404,
      "That expense doesn't exist, or only the person who added or paid it can delete it.",
    );
  }

  return new NextResponse(null, { status: 204 });
}
