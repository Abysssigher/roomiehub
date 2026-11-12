import { NextResponse } from "next/server";

import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { suggestTransfers } from "@/features/expenses/money";
import { getBalances } from "@/features/expenses/queries";

// GET /api/expenses/balances → { balances: MemberBalance[], suggestions: SuggestedTransfer[] }
export async function GET() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  try {
    const balances = await getBalances();
    return NextResponse.json({
      balances,
      suggestions: suggestTransfers(balances),
    });
  } catch (error) {
    return expenseDbError(error as { message?: string });
  }
}
