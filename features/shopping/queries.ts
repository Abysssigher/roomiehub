import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type ShoppingItem = Tables<"shopping_items">;

/** RLS scopes both reads to the signed-in user's household. */
export const getShoppingItems = cache(async (): Promise<ShoppingItem[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("shopping_items").select("*")
    .order("purchased", { ascending: true })
    .order("category", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
});

/** Dashboard preview: only items that still need to be bought. */
export const getNeededItems = cache(async (limit = 5): Promise<ShoppingItem[]> => {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Limit must be a positive integer.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("shopping_items").select("*")
    .eq("purchased", false)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
});
