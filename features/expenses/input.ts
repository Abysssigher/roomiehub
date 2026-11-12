import type { ExpenseInput } from "@/features/expenses/types";

export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isCents = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10_000_000;

/**
 * Shape-check a request body. Returns an error message or the input.
 * Membership rules (payer / participants in your household) are enforced by
 * the database RPC, not here.
 */
export function parseExpenseInput(
  body: Record<string, unknown> | null,
): ExpenseInput | string {
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  if (description.length < 1 || description.length > 100) {
    return "Please enter a description between 1 and 100 characters.";
  }
  if (!isCents(body?.amountCents)) {
    return "Please enter an amount between $0.01 and $100,000.00.";
  }
  if (typeof body?.paidBy !== "string" || !UUID.test(body.paidBy)) {
    return "Choose who paid.";
  }
  const ids = body?.participantIds;
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 50 ||
    !ids.every((id) => typeof id === "string" && UUID.test(id))
  ) {
    return "Pick at least one housemate to split with.";
  }
  return {
    description,
    amountCents: body.amountCents,
    paidBy: body.paidBy,
    participantIds: ids as string[],
  };
}

export function parseSettlementInput(body: Record<string, unknown> | null) {
  if (
    typeof body?.fromUser !== "string" ||
    !UUID.test(body.fromUser) ||
    typeof body?.toUser !== "string" ||
    !UUID.test(body.toUser)
  ) {
    return "Choose who paid whom.";
  }
  if (!isCents(body?.amountCents)) {
    return "Please enter an amount between $0.01 and $100,000.00.";
  }
  return {
    fromUser: body.fromUser,
    toUser: body.toUser,
    amountCents: body.amountCents,
  };
}
