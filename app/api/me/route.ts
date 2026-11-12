import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/guards";

// GET /api/me → the logged-in user (householdId is null until they join one)
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json(auth.user);
}
