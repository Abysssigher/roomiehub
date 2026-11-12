// Guards for API Route Handlers.
//
//   export async function GET() {
//     const auth = await requireHousehold();
//     if (!auth.ok) return auth.response;          // 401 or 403 already built
//     const { supabase, user } = auth;
//     const { data, error } = await supabase
//       .from("chores")
//       .select("*")
//       .eq("household_id", user.householdId);
//     ...
//   }

import type { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import { apiError } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { CurrentUser } from "@/lib/auth/types";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/server";

type Fail = { ok: false; response: NextResponse };

type UserContext = {
  ok: true;
  supabase: SupabaseClient<Database>;
  user: CurrentUser;
};

type HouseholdContext = {
  ok: true;
  supabase: SupabaseClient<Database>;
  user: CurrentUser & { householdId: string; household: NonNullable<CurrentUser["household"]> };
};

/** Logged in? Otherwise 401. */
export async function requireUser(): Promise<UserContext | Fail> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, response: apiError(401, "You need to log in first.") };
  }
  return { ok: true, supabase: await createClient(), user };
}

/** Logged in AND in a household? Otherwise 401 / 403. */
export async function requireHousehold(): Promise<HouseholdContext | Fail> {
  const auth = await requireUser();
  if (!auth.ok) return auth;

  const { user } = auth;
  if (!user.householdId || !user.household) {
    return {
      ok: false,
      response: apiError(403, "Create or join a household first."),
    };
  }

  return {
    ok: true,
    supabase: auth.supabase,
    user: { ...user, householdId: user.householdId, household: user.household },
  };
}
