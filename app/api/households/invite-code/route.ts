import { NextResponse } from "next/server";

import { dbError } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";

// POST /api/households/invite-code → new invite code (owner only).
// The old code stops working immediately.
export async function POST() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase.rpc("regenerate_invite_code");
  if (error || typeof data !== "string") return dbError(error);

  return NextResponse.json({ inviteCode: data });
}
