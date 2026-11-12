import { NextResponse } from "next/server";

import { dbError } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";

// POST /api/households/leave → leave your household.
// The last member leaving deletes the household and all of its data.
export async function POST() {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const { error } = await auth.supabase.rpc("leave_household");
  if (error) return dbError(error);

  return new NextResponse(null, { status: 204 });
}
