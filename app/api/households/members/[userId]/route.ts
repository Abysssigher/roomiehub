import { NextResponse } from "next/server";

import { apiError, dbError } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// DELETE /api/households/members/:userId → remove a member (owner only)
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { userId } = await params;
  if (!UUID.test(userId)) {
    return apiError(404, "That person isn't in your household.");
  }

  const { error } = await auth.supabase.rpc("remove_household_member", {
    p_user_id: userId,
  });
  if (error) return dbError(error);

  return new NextResponse(null, { status: 204 });
}
