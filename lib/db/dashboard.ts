// Server-only reads for the dashboard (owner: database, Shuyu).
// Both run as the logged-in user, so RLS limits them to their household.
//
//   const [summary, activity] = await Promise.all([getDashboardSummary(), getRecentActivity(8)]);

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

/** All "today / this week / this month" math uses this zone (the team is at UIUC). */
export const APP_TIME_ZONE = "America/Chicago";

export type DashboardSummary = {
  /** YYYY-MM-DD in APP_TIME_ZONE */
  today: string;
  household: { id: string; name: string };
  memberCount: number;
  chores: {
    pending: number;
    /** pending with due_date in [today, today + 6] */
    dueThisWeek: number;
    /** pending with due_date before today */
    overdue: number;
    /** pending and assigned to me */
    mine: number;
    unassigned: number;
    /** completed in the last 7 days */
    completedThisWeek: number;
  };
  shopping: { total: number; needed: number };
  expenses: {
    /** > 0: housemates owe me; < 0: I owe */
    myNetCents: number;
    thisMonthCents: number;
    lastMonthCents: number;
    openDisputes: number;
  };
};

export type ActivityKind =
  | "member_joined"
  | "chore_added"
  | "chore_completed"
  | "item_added"
  | "item_purchased"
  | "expense_added"
  | "payment_recorded";

export type Activity = {
  kind: ActivityKind;
  /** who did it; null if their account was deleted */
  actorId: string | null;
  /** chore title / item name / expense description; null for member_joined and payments */
  subject: string | null;
  /** expense amount or payment amount */
  amountCents: number | null;
  /** chore assignee, expense payer, or payment receiver */
  otherUserId: string | null;
  /** id of the chore / item / expense / settlement / member */
  itemId: string;
  occurredAt: string;
};

/** Every number on the dashboard cards, in one database call. Throws on error. */
export const getDashboardSummary = cache(
  async (): Promise<DashboardSummary> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_dashboard_summary", {
      p_tz: APP_TIME_ZONE,
    });
    if (error) throw error;
    return data as unknown as DashboardSummary;
  },
);

/** Newest first, at most 50. Throws on error. */
export const getRecentActivity = cache(
  async (limit = 10): Promise<Activity[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_recent_activity", {
      p_limit: limit,
    });
    if (error) throw error;
    return (data ?? []).map((r) => ({
      kind: r.kind as ActivityKind,
      actorId: r.actor_id,
      subject: r.subject,
      amountCents: r.amount_cents,
      otherUserId: r.other_user_id,
      itemId: r.item_id,
      occurredAt: r.occurred_at,
    }));
  },
);
