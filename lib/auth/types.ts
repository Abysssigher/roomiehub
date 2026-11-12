export type HouseholdRole = "owner" | "member";

export type Household = {
  id: string;
  name: string;
  inviteCode: string;
};

export type HouseholdMember = {
  id: string; // = auth user id = profiles.id
  displayName: string;
  email: string;
  role: HouseholdRole;
  joinedAt: string;
};

export type CurrentUser = {
  id: string;
  email: string;
  displayName: string;
  /** null until the user creates or joins a household */
  householdId: string | null;
  household: (Household & { role: HouseholdRole }) | null;
};
