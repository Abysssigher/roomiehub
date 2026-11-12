import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { OnboardingForms } from "@/components/household/onboarding-forms";
import { LogoutButton } from "@/components/logout-button";
import { getCurrentUser } from "@/lib/auth/current-user";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-[#f8f9f5]" />}>
      <Onboarding />
    </Suspense>
  );
}

async function Onboarding() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (user.householdId) redirect("/dashboard");

  return (
    <AuthShell
      wide
      title={`Hi ${user.displayName}, let's set up your home`}
      subtitle="Start a new household, or join your roommates with the invite code they shared."
      footer={
        <>
          Signed in as {user.email} ·{" "}
          <LogoutButton className="font-semibold text-[#477451] underline-offset-4 hover:underline">
            Log out
          </LogoutButton>
        </>
      }
    >
      <OnboardingForms />
    </AuthShell>
  );
}
