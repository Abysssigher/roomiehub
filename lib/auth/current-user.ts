// Server-only helpers. Import these from Server Components and Route Handlers,
// never from a "use client" file.

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type {
  CurrentUser,
  HouseholdMember,
  HouseholdRole,
} from "@/lib/auth/types";

type MembershipRow = {
  role: HouseholdRole;
  households: { id: string; name: string; invite_code: string } | null;
};

type MemberRow = {
  user_id: string;
  role: HouseholdRole;
  joined_at: string;
  profiles: { display_name: string; email: string } | null;
};

/**
 * The logged-in user with their household, or null if not logged in.
 * Cached per request, so calling it from several components is free.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const userId = claims.sub;

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, email")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("household_members")
      .select("role, households(id, name, invite_code)")
      .eq("user_id", userId)
      .maybeSingle<MembershipRow>(),
  ]);

  const household = membership?.households
    ? {
        id: membership.households.id,
        name: membership.households.name,
        inviteCode: membership.households.invite_code,
        role: membership.role,
      }
    : null;

  const email = profile?.email ?? (typeof claims.email === "string" ? claims.email : "");

  return {
    id: userId,
    email,
    displayName: profile?.display_name ?? (email.split("@")[0] || "Roommate"),
    householdId: household?.id ?? null,
    household,
  };
});

/** Members of the current user's household (empty if none). Cached per request. */
export const getHouseholdMembers = cache(async (): Promise<HouseholdMember[]> => {
  const user = await getCurrentUser();
  if (!user?.householdId) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select("user_id, role, joined_at, profiles(display_name, email)")
    .eq("household_id", user.householdId)
    .order("joined_at", { ascending: true })
    .returns<MemberRow[]>();

  if (error || !data) return [];

  return data.map((m) => ({
    id: m.user_id,
    displayName: m.profiles?.display_name ?? "Roommate",
    email: m.profiles?.email ?? "",
    role: m.role,
    joinedAt: m.joined_at,
  }));
});
