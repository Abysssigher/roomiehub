import { NextResponse } from "next/server";

import { apiError, dbError, readJson } from "@/lib/api/http";
import { requireUser } from "@/lib/auth/guards";

// POST /api/households/join  { inviteCode } → join a household
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await readJson<{ inviteCode?: unknown }>(request);
  const inviteCode =
    typeof body?.inviteCode === "string" ? body.inviteCode.trim() : "";

  if (!inviteCode) {
    return apiError(400, "Please enter an invite code.");
  }

  const { data, error } = await auth.supabase
    .rpc("join_household", { p_invite_code: inviteCode })
    .single<{ id: string; name: string }>();

  if (error || !data) return dbError(error);

  return NextResponse.json({ id: data.id, name: data.name });
}
