import { apiError, dbError } from "@/lib/api/http";

// Codes raised by the expense RPCs (see supabase/migrations/*_expenses.sql).
// Anything else (NOT_AUTHENTICATED, NOT_IN_HOUSEHOLD, …) falls through to dbError.
const EXPENSE_ERRORS: Record<string, [number, string]> = {
  INVALID_DESCRIPTION: [
    400,
    "Please enter a description between 1 and 100 characters.",
  ],
  INVALID_AMOUNT: [
    400,
    "Please enter an amount between $0.01 and $100,000.00.",
  ],
  INVALID_PAYER: [400, "The payer must be someone in your household."],
  INVALID_PARTICIPANTS: [400, "Pick at least one housemate to split with."],
  INVALID_SETTLEMENT: [
    400,
    "A payment must be between you and another housemate.",
  ],
  EXPENSE_NOT_FOUND: [404, "That expense doesn't exist."],
  NOT_ALLOWED: [
    403,
    "Only the person who added or paid this expense can change it.",
  ],
  EXPENSE_LOCKED: [
    409,
    "This expense involves someone who has left the household, so it can't be edited. You can still delete it.",
  ],
};

export function expenseDbError(error: { message?: string } | null | undefined) {
  const message = error?.message ?? "";
  for (const [code, [status, text]] of Object.entries(EXPENSE_ERRORS)) {
    if (message.includes(code)) return apiError(status, text);
  }
  return dbError(error);
}
