import { NextResponse } from "next/server";

import { apiError, dbError, readJson } from "@/lib/api/http";
import { getHouseholdMembers } from "@/lib/auth/current-user";
import { requireHousehold } from "@/lib/auth/guards";

// GET /api/households/me → your household + member list
export async function GET() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { household } = auth.user;
  const members = await getHouseholdMembers();

  return NextResponse.json({
    id: household.id,
    name: household.name,
    inviteCode: household.inviteCode,
    myRole: household.role,
    members,
  });
}

// PATCH /api/households/me  { name } → rename (owner only)
export async function PATCH(request: Request) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  if (auth.user.household.role !== "owner") {
    return apiError(403, "Only the household owner can do that.");
  }

  const body = await readJson<{ name?: unknown }>(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (name.length < 1 || name.length > 60) {
    return apiError(400, "Please enter a name between 1 and 60 characters.");
  }

  const { error } = await auth.supabase
    .from("households")
    .update({ name })
    .eq("id", auth.user.householdId);

  if (error) return dbError(error);

  return NextResponse.json({ name });
}
