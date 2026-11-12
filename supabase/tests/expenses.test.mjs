// Expenses, splits, disputes & settlements (20261112010000_expenses.sql)
import { uuids } from "./harness.mjs";

export default async function run(setup) {
  const t = await setup();
  const [A, B, C, D] = await Promise.all(["alice", "bob", "cat", "dan"].map((n) => t.user(n)));
  const h1 = await t.household(A, B, C);
  await t.household(D);

  const bal = async (uid) =>
    Object.fromEntries(
      (await t.as(uid, `select user_id, net_cents from public.get_household_balances()`)).rows.map((r) => [
        r.user_id,
        Number(r.net_cents),
      ]),
    );

  // --- create + equal split
  const e1 = await t.as(A, `select * from public.create_expense('Groceries', 1000, $1, $2)`, [A, uuids(C, B, A, A)]);
  t.ok(!e1.error, `A creates $10 expense split A,B,C ${e1.error ?? ""}`);
  const expenseId = e1.rows[0].id;
  const shares = (
    await t.as(A, `select user_id, share_cents from public.expense_shares where expense_id = $1 order by user_id`, [expenseId])
  ).rows;
  t.ok(
    JSON.stringify(shares.map((s) => s.share_cents)) === "[334,333,333]",
    `1000/3 → ${shares.map((s) => s.share_cents)}; extra cent goes to the lowest user_id`,
  );

  let b = await bal(A);
  t.ok(b[A] === 1000 - shares.find((s) => s.user_id === A).share_cents, `A's net = paid − own share (${b[A]})`);
  t.ok(Object.values(b).reduce((x, y) => x + y, 0) === 0, "balances sum to 0");

  // --- isolation between households
  t.ok((await t.as(D, `select * from public.expenses`)).rows.length === 0, "other household sees no expenses");
  t.ok((await t.as(D, `select * from public.expense_shares`)).rows.length === 0, "other household sees no shares");
  t.ok(Object.keys(await bal(D)).join() === D, "other household's balances only contain itself");
  await t.rejects(D, `select public.create_expense('x', 100, $1, $2)`, [A, uuids(A)], "INVALID_PAYER", "can't use an outsider as payer");
  await t.rejects(D, `select public.create_expense('x', 100, $1, $2)`, [D, uuids(D, A)], "INVALID_PARTICIPANTS", "can't split with an outsider");
  await t.rejects(D, `select public.update_expense($1, 'x', 100, $2, $3)`, [expenseId, D, uuids(D)], "EXPENSE_NOT_FOUND", "can't update another household's expense");
  await t.rejects(D, `select public.set_share_dispute($1, true)`, [expenseId], "EXPENSE_NOT_FOUND", "can't dispute another household's expense");

  // --- validation
  await t.rejects(A, `select public.create_expense('  ', 100, $1, $2)`, [A, uuids(A)], "INVALID_DESCRIPTION", "blank description");
  await t.rejects(A, `select public.create_expense('x', 0, $1, $2)`, [A, uuids(A)], "INVALID_AMOUNT", "zero amount");
  await t.rejects(A, `select public.create_expense('x', 100, $1, '{}')`, [A], "INVALID_PARTICIPANTS", "no participants");
  await t.rejects(null, `select public.create_expense('x', 100, $1, $2)`, [A, uuids(A)], "permission denied", "anon can't call RPCs");

  // --- direct writes are blocked; only RPCs write
  await t.rejects(A, `insert into public.expenses (description, amount_cents, paid_by) values ('x', 1, $1)`, [A], "permission denied", "direct INSERT into expenses");
  await t.rejects(A, `update public.expense_shares set share_cents = 0`, [], "permission denied", "direct UPDATE of shares");
  await t.rejects(A, `truncate public.expenses cascade`, [], "permission denied", "TRUNCATE (ignores RLS)");
  await t.rejects(A, `select public.write_expense_shares($1, $2, 1, $3)`, [expenseId, h1.id, uuids(A)], "permission denied", "internal function not callable");

  // --- disputes: visible flag only, cleared on edit
  await t.rejects(D, `select public.set_share_dispute($1, true)`, [expenseId], "EXPENSE_NOT_FOUND", "non-participant can't dispute");
  const before = await bal(A);
  t.ok(!(await t.as(B, `select public.set_share_dispute($1, true)`, [expenseId])).error, "B disputes their share");
  const flagged = (await t.as(C, `select user_id from public.expense_shares where disputed_at is not null`)).rows;
  t.ok(flagged.length === 1 && flagged[0].user_id === B, "everyone in the household sees B's dispute");
  t.ok(JSON.stringify(await bal(A)) === JSON.stringify(before), "a dispute doesn't change balances");
  await t.rejects(B, `update public.expense_shares set disputed_at = null`, [], "permission denied", "can't clear disputes directly");

  // --- update / delete permissions
  await t.rejects(B, `select public.update_expense($1, 'x', 100, $2, $3)`, [expenseId, B, uuids(B)], "NOT_ALLOWED", "participant (not creator/payer) can't edit");
  t.ok((await t.as(B, `delete from public.expenses where id = $1 returning id`, [expenseId])).rows.length === 0, "participant can't delete");
  const upd = await t.as(A, `select * from public.update_expense($1, 'Groceries + snacks', 1001, $2, $3)`, [expenseId, B, uuids(A, B)]);
  t.ok(!upd.error && upd.rows[0].paid_by === B, `creator edits: $10.01 paid by B split A,B ${upd.error ?? ""}`);
  t.ok((await t.as(A, `select * from public.expense_shares where disputed_at is not null`)).rows.length === 0, "editing clears disputes");
  b = await bal(A);
  const aShare = (await t.as(A, `select share_cents from public.expense_shares where expense_id = $1 and user_id = $2`, [expenseId, A])).rows[0].share_cents;
  t.ok(b[A] === -aShare && b[B] === aShare && b[C] === 0, `balances after edit ${JSON.stringify(Object.values(b))}`);

  // --- settlements
  const s1 = await t.as(A, `select * from public.record_settlement($1, $2, $3)`, [A, B, aShare]);
  t.ok(!s1.error, `A records paying B ${s1.error ?? ""}`);
  b = await bal(C);
  t.ok(Object.values(b).every((v) => v === 0), "everyone settled");
  await t.rejects(C, `select public.record_settlement($1, $2, 100)`, [A, B], "INVALID_SETTLEMENT", "third party can't record A→B");
  await t.rejects(A, `select public.record_settlement($1, $2, 100)`, [A, A], "INVALID_SETTLEMENT", "can't pay yourself");
  await t.rejects(A, `select public.record_settlement($1, $2, 100)`, [A, D], "INVALID_SETTLEMENT", "can't pay someone with no history here");
  t.ok((await t.as(C, `delete from public.settlements where id = $1 returning id`, [s1.rows[0].id])).rows.length === 0, "third party can't undo a payment");
  // a debtor can't erase a debt for good: the receiver can undo a payment the debtor recorded
  const fake = (await t.as(B, `select * from public.record_settlement($1, $2, 500)`, [B, A])).rows[0];
  t.ok((await t.as(A, `delete from public.settlements where id = $1 returning id`, [fake.id])).rows.length === 1, "receiver can undo a payment the other side recorded");
  t.ok((await t.as(A, `delete from public.settlements where id = $1 returning id`, [s1.rows[0].id])).rows.length === 1, "recorder can undo own payment");

  // --- members who leave
  await t.as(B, `select public.leave_household()`);
  b = await bal(A);
  t.ok(b[B] === aShare && Object.values(b).reduce((x, y) => x + y, 0) === 0, "former member keeps their balance");
  await t.rejects(A, `select public.create_expense('x', 100, $1, $2)`, [A, uuids(A, B)], "INVALID_PARTICIPANTS", "can't split with a former member");
  await t.rejects(A, `select public.update_expense($1, 'x', 1001, $2, $3)`, [expenseId, A, uuids(A)], "EXPENSE_LOCKED", "expense involving a former member can't be edited");
  t.ok(!(await t.as(A, `select public.record_settlement($1, $2, $3)`, [A, B, aShare])).error, "can still settle with a former member");

  // --- delete cascades
  t.ok((await t.as(A, `delete from public.expenses where id = $1 returning id`, [expenseId])).rows.length === 1, "creator deletes expense");
  t.ok((await t.as(A, `select * from public.expense_shares where expense_id = $1`, [expenseId])).rows.length === 0, "shares deleted with it");

  // --- rounding: shares always add up
  let sumOk = true;
  for (const amt of [1, 2, 3, 7, 100, 9999999]) {
    const r = await t.as(A, `select id from public.create_expense('r', $1, $2, $3)`, [amt, A, uuids(A, C)]);
    const s = await t.as(A, `select sum(share_cents)::int as s from public.expense_shares where expense_id = $1`, [r.rows[0].id]);
    if (s.rows[0].s !== amt) sumOk = false;
  }
  t.ok(sumOk, "shares sum to the amount for 1¢ … $99,999.99");

  return t.done();
}
