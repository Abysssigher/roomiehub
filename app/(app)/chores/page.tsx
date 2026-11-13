import { Suspense } from "react";
import { redirect } from "next/navigation";

import { ChoresView } from "@/features/chores/chores-view";
import { getChores } from "@/features/chores/queries";
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";
import { getDashboardSummary } from "@/lib/db/dashboard";

// Next 16 cacheComponents requires request-time data inside Suspense.
export default function ChoresPage() {
  return (
    <Suspense fallback={<ChoresSkeleton />}>
      <ChoresData />
    </Suspense>
  );
}

async function ChoresData() {
  const [user, members, chores, summary] = await Promise.all([
    getCurrentUser(),
    getHouseholdMembers(),
    getChores(),
    getDashboardSummary(),
  ]);
  if (!user) redirect("/auth/login");
  if (!user.householdId) redirect("/onboarding");

  return (
    <ChoresView
      meId={user.id}
      members={members}
      chores={chores}
      today={summary.today}
    />
  );
}

function ChoresSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading chores">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-[#eef3ea]" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((x) => (
          <div key={x} className="h-28 animate-pulse rounded-2xl bg-white" />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}
