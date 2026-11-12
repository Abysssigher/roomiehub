import { NextResponse } from "next/server";

import { apiError, readJson } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { UUID } from "@/features/expenses/input";

// PUT /api/expenses/:id/dispute  { disputed: boolean } → 204
// Flags (or un-flags) YOUR share of the expense. Balances don't change; the
// payer resolves it by editing (which clears flags) or deleting the expense.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, "That expense doesn't exist.");

  const body = await readJson<{ disputed?: unknown }>(request);
  if (typeof body?.disputed !== "boolean") {
    return apiError(400, "Send { disputed: true } or { disputed: false }.");
  }

  const { error } = await auth.supabase.rpc("set_share_dispute", {
    p_expense_id: id,
    p_disputed: body.disputed,
  });
  if (error) return expenseDbError(error);

  return new NextResponse(null, { status: 204 });
}
