import { NextResponse } from "next/server";

import { apiError, dbError, readJson } from "@/lib/api/http";
import { requireUser } from "@/lib/auth/guards";

// POST /api/households  { name } → create a household; you become its owner
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await readJson<{ name?: unknown }>(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (name.length < 1 || name.length > 60) {
    return apiError(400, "Please enter a name between 1 and 60 characters.");
  }

  const { data, error } = await auth.supabase
    .rpc("create_household", { p_name: name })
    .single<{ id: string; name: string; invite_code: string }>();

  if (error || !data) return dbError(error);

  return NextResponse.json(
    { id: data.id, name: data.name, inviteCode: data.invite_code },
    { status: 201 },
  );
}
