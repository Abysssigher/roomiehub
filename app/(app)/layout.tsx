import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { CurrentUserProvider } from "@/components/auth/current-user-provider";
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <AuthedAppShell>{children}</AuthedAppShell>
    </Suspense>
  );
}

// Every page under app/(app)/ is guaranteed a logged-in user WITH a household.
async function AuthedAppShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (!user.householdId || !user.household) redirect("/onboarding");

  const members = await getHouseholdMembers();

  return (
    <CurrentUserProvider
      value={{
        user: { ...user, householdId: user.householdId, household: user.household },
        members,
      }}
    >
      <div className="flex min-h-screen bg-[#f8f9f5]">
        <AppSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            householdName={user.household.name}
            userName={user.displayName}
            userEmail={user.email}
          />

          <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-8 md:px-10 md:py-10">
            {children}
          </main>
        </div>
      </div>
    </CurrentUserProvider>
  );
}

function AppShellFallback() {
  return (
    <div className="flex min-h-screen bg-[#f8f9f5]">
      <div className="hidden w-64 shrink-0 border-r border-[#e7e9e1] bg-white md:block" />
      <div className="flex-1">
        <div className="h-20 border-b border-[#e9ede5] bg-white" />
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 md:px-10 md:py-10">
          <div className="h-40 animate-pulse rounded-3xl bg-[#eef3ea]" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
        </div>
      </div>
    </div>
  );
}
