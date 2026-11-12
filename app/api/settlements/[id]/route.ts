import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";
import { expenseDbError } from "@/features/expenses/errors";
import { UUID } from "@/features/expenses/input";

// DELETE /api/settlements/:id → 204. Either person in the payment (RLS); otherwise 404.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, "That payment doesn't exist.");

  const { data, error } = await auth.supabase
    .from("settlements")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return expenseDbError(error);
  if (!data?.length) {
    return apiError(
      404,
      "That payment doesn't exist, or only the two people in it can undo it.",
    );
  }

  return new NextResponse(null, { status: 204 });
}
