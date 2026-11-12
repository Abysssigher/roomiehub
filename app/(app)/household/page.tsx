import { redirect } from "next/navigation";

import { HouseholdSettings } from "@/components/household/household-settings";
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";

export default async function HouseholdPage() {
  const user = await getCurrentUser();
  if (!user?.household) redirect("/onboarding");

  const members = await getHouseholdMembers();

  return (
    <HouseholdSettings
      household={user.household}
      members={members}
      me={{ id: user.id, displayName: user.displayName }}
    />
  );
}
