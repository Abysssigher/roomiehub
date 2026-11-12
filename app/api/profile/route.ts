import { NextResponse } from "next/server";

import { apiError, dbError, readJson } from "@/lib/api/http";
import { requireUser } from "@/lib/auth/guards";

// PATCH /api/profile  { displayName } → update your own display name
export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await readJson<{ displayName?: unknown }>(request);
  const displayName =
    typeof body?.displayName === "string" ? body.displayName.trim() : "";

  if (displayName.length < 1 || displayName.length > 50) {
    return apiError(400, "Display name must be between 1 and 50 characters.");
  }

  const { error } = await auth.supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", auth.user.id);

  if (error) return dbError(error);

  return NextResponse.json({ displayName });
}
