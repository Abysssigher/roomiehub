// Server-only, per-request cached chores reads. RLS scopes results to the
// signed-in user's household; never accept a household id from the browser.
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type Chore = Database["public"]["Tables"]["chores"]["Row"];

/** Pending first, nearest due date first; undated chores at the end. */
export const getChores = cache(async (): Promise<Chore[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chores")
    .select("*")
    .order("status", { ascending: false })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
});

/** Server Component helper for Member 1's upcoming-chores widget. */
export const getUpcomingChores = cache(async (limit = 3): Promise<Chore[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chores")
    .select("*")
    .eq("status", "pending")
    .not("due_date", "is", null)
    .order("due_date", { ascending: true })
    .limit(Math.min(Math.max(limit, 1), 50));
  if (error) throw error;
  return data ?? [];
});
