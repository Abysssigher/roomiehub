"use client";

import {
  useCurrentUser,
  useHouseholdMembers,
} from "@/components/auth/current-user-provider";
import { HouseholdSettings } from "@/components/household/household-settings";

// The (app) layout already loaded the user and members (and guarantees a
// household), so this page reads them from context instead of fetching again.
export default function HouseholdPage() {
  const user = useCurrentUser();
  const members = useHouseholdMembers();

  return (
    <HouseholdSettings
      household={user.household}
      members={members}
      me={{ id: user.id, displayName: user.displayName }}
    />
  );
}