// Pure helpers, safe to import from client and server code.

import type {
  MemberBalance,
  SuggestedTransfer,
} from "@/features/expenses/types";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** 1234 → "$12.34", -500 → "-$5.00" */
export function formatCents(cents: number) {
  return usd.format(cents / 100);
}

/** "12", "12.3", "12.34", "$1,234.50" → cents; anything else → null. */
export function parseDollars(input: string): number | null {
  const clean = input.trim().replace(/^\$/, "").replace(/,/g, "");
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const cents =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

/**
 * Preview of how the database will split an amount (create_expense RPC):
 * equal shares, leftover cents one each in ascending user id order.
 * The database is the source of truth; this is only for showing the user.
 */
export function splitEvenly(amountCents: number, userIds: string[]) {
  const ids = [...new Set(userIds)].sort();
  if (ids.length === 0) return new Map<string, number>();
  const base = Math.floor(amountCents / ids.length);
  const extra = amountCents % ids.length;
  return new Map(ids.map((id, i) => [id, base + (i < extra ? 1 : 0)]));
}

/**
 * Greedy "who pays whom": repeatedly match the biggest debtor with the
 * biggest creditor. Settles everyone in at most n − 1 payments.
 */
export function suggestTransfers(
  balances: MemberBalance[],
): SuggestedTransfer[] {
  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ id: b.userId, left: -b.netCents }))
    .sort((a, b) => b.left - a.left);
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ id: b.userId, left: b.netCents }))
    .sort((a, b) => b.left - a.left);

  const transfers: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amountCents = Math.min(debtors[i].left, creditors[j].left);
    transfers.push({
      fromUser: debtors[i].id,
      toUser: creditors[j].id,
      amountCents,
    });
    debtors[i].left -= amountCents;
    creditors[j].left -= amountCents;
    if (debtors[i].left === 0) i++;
    if (creditors[j].left === 0) j++;
  }
  return transfers;
}
