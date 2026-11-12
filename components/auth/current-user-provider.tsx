"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { CurrentUser, HouseholdMember } from "@/lib/auth/types";

type Value = {
  user: CurrentUser & { householdId: string; household: NonNullable<CurrentUser["household"]> };
  members: HouseholdMember[];
};

const CurrentUserContext = createContext<Value | null>(null);

export function CurrentUserProvider({
  value,
  children,
}: {
  value: Value;
  children: ReactNode;
}) {
  return (
    <CurrentUserContext.Provider value={value}>{children}</CurrentUserContext.Provider>
  );
}

function useValue() {
  const value = useContext(CurrentUserContext);
  if (!value) {
    throw new Error("useCurrentUser must be used inside app/(app) pages.");
  }
  return value;
}

/**
 * Client components under app/(app)/ can read the logged-in user:
 *   const user = useCurrentUser();   // user.id, user.displayName, user.householdId …
 */
export function useCurrentUser() {
  return useValue().user;
}

/**
 * Housemates, for "assign to" / "paid by" / "split between" pickers:
 *   const members = useHouseholdMembers();  // [{ id, displayName, email, role }]
 */
export function useHouseholdMembers() {
  return useValue().members;
}
