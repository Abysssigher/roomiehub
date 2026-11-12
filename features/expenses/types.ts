// Shapes returned by app/api/expenses/* and features/expenses/queries.ts.
// All money is integer cents (USD). IDs are UUID strings.

export type ExpenseShare = {
  userId: string;
  shareCents: number;
  /** Set when this person flagged their share as wrong. Doesn't change balances. */
  disputedAt: string | null;
};

export type Expense = {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  createdBy: string;
  createdAt: string;
  shares: ExpenseShare[];
};

export type Settlement = {
  id: string;
  fromUser: string;
  toUser: string;
  amountCents: number;
  createdBy: string;
  createdAt: string;
};

/** Positive netCents → the household owes this person; negative → they owe. */
export type MemberBalance = {
  userId: string;
  paidCents: number;
  owedCents: number;
  sentCents: number;
  receivedCents: number;
  netCents: number;
};

/** "from pays to amountCents" — the fewest payments that settle everyone up. */
export type SuggestedTransfer = {
  fromUser: string;
  toUser: string;
  amountCents: number;
};

/** Body of POST /api/expenses and PATCH /api/expenses/:id */
export type ExpenseInput = {
  description: string;
  amountCents: number;
  paidBy: string;
  participantIds: string[];
};
