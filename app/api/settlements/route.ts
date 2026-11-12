import { NextResponse } from "next/server";

import { apiError, readJson } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { parseSettlementInput } from "@/features/expenses/input";
import {
  getSettlements,
  toSettlement,
  type SettlementRow,
} from "@/features/expenses/queries";

// GET /api/settlements → newest 100 recorded payments
export async function GET() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(await getSettlements());
  } catch (error) {
    return expenseDbError(error as { message?: string });
  }
}

// POST /api/settlements  { fromUser, toUser, amountCents } → 201 Settlement
// You must be fromUser or toUser.
export async function POST(request: Request) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const input = parseSettlementInput(await readJson(request));
  if (typeof input === "string") return apiError(400, input);

  const { data, error } = await auth.supabase
    .rpc("record_settlement", {
      p_from_user: input.fromUser,
      p_to_user: input.toUser,
      p_amount_cents: input.amountCents,
    })
    .single<SettlementRow>();
  if (error || !data) return expenseDbError(error);

  return NextResponse.json(toSettlement(data), { status: 201 });
}
