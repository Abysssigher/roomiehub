// Completion tracking, leaver cleanup, dashboard summary, activity feed
// (20261112040000_dashboard_activity.sql)
import { uuids } from "./harness.mjs";

export default async function run(setup) {
  const t = await setup();
  const [A, B, C, D] = await Promise.all(["alice", "bob", "cat", "dan"].map((n) => t.user(n)));
  const h = await t.household(A, B, C);
  await t.household(D);

  // --- chore completion is tracked by the database, not the client
  const chore = (await t.as(A, `insert into public.chores (title, assigned_to, due_date) values ('Trash', $1, current_date) returning *`, [B])).rows[0];
  t.ok(chore.completed_at === null && chore.completed_by === null, "new chore has no completion info");
  const done = (await t.as(B, `update public.chores set status = 'completed' where id = $1 returning *`, [chore.id])).rows[0];
  t.ok(done.completed_by === B && done.completed_at !== null, "completing sets completed_by = me and completed_at");
  const renamed = (await t.as(A, `update public.chores set title = 'Trash out' where id = $1 returning *`, [chore.id])).rows[0];
  t.ok(renamed.completed_by === B, "editing a completed chore keeps who completed it");
  const reopened = (await t.as(A, `update public.chores set status = 'pending' where id = $1 returning *`, [chore.id])).rows[0];
  t.ok(reopened.completed_by === null && reopened.completed_at === null, "re-opening clears completion");
  await t.rejects(A, `update public.chores set completed_by = $1 where id = $2`, [C, chore.id], "permission denied", "can't set completed_by directly");
  const forged = (await t.as(A, `insert into public.chores (title, status, completed_by) values ('x', 'completed', $1) returning completed_by`, [C])).rows[0];
  t.ok(forged.completed_by === A, "forged completed_by on insert is overwritten with the real user");

  // --- shopping purchase tracking
  const item = (await t.as(A, `insert into public.shopping_items (name) values ('Milk') returning *`)).rows[0];
  const bought = (await t.as(C, `update public.shopping_items set purchased = true where id = $1 returning *`, [item.id])).rows[0];
  t.ok(bought.purchased_by === C && bought.purchased_at !== null, "purchasing sets purchased_by / purchased_at");
  await t.rejects(A, `update public.shopping_items set purchased_by = $1`, [A], "permission denied", "can't set purchased_by directly");
  const unbought = (await t.as(A, `update public.shopping_items set purchased = false where id = $1 returning *`, [item.id])).rows[0];
  t.ok(unbought.purchased_by === null, "un-purchasing clears it");

  // --- leaving unassigns pending chores only
  const p1 = (await t.as(A, `insert into public.chores (title, assigned_to) values ('Dishes', $1) returning id`, [C])).rows[0].id;
  const p2 = (await t.as(A, `insert into public.chores (title, assigned_to) values ('Laundry', $1) returning id`, [C])).rows[0].id;
  await t.as(C, `update public.chores set status = 'completed' where id = $1`, [p2]);
  await t.as(C, `select public.leave_household()`);
  const after = Object.fromEntries((await t.as(A, `select id, assigned_to from public.chores where id in ($1, $2)`, [p1, p2])).rows.map((r) => [r.id, r.assigned_to]));
  t.ok(after[p1] === null, "leaver's pending chore becomes unassigned");
  t.ok(after[p2] === C, "leaver's completed chore keeps them as history");

  // --- dashboard summary
  await t.as(A, `insert into public.chores (title, assigned_to, due_date) values ('Overdue', $1, current_date - 3)`, [A]);
  await t.as(A, `insert into public.chores (title, due_date) values ('Next month', current_date + 40)`);
  await t.as(A, `insert into public.shopping_items (name) values ('Eggs')`);
  await t.as(A, `select public.create_expense('Rent', 3000, $1, $2)`, [A, uuids(A, B)]);
  const s = (await t.as(A, `select public.get_dashboard_summary('America/Chicago') as s`)).rows[0]?.s;
  t.ok(s?.household?.id === h.id, "summary: household");
  t.ok(s?.memberCount === 2, `summary: memberCount ${s?.memberCount}`);
  // pending: Trash out (due today, B), Dishes (unassigned), Overdue (A, past), Next month
  t.ok(s?.chores.pending === 4, `summary: pending chores ${s?.chores.pending}`);
  t.ok(s?.chores.overdue === 1 && s?.chores.mine === 1 && s?.chores.unassigned === 2, `summary: overdue/mine/unassigned ${JSON.stringify(s?.chores)}`);
  t.ok(s?.chores.completedThisWeek === 2, `summary: completed this week ${s?.chores.completedThisWeek}`);
  t.ok(s?.shopping.total === 2 && s?.shopping.needed === 2, `summary: shopping ${JSON.stringify(s?.shopping)}`);
  t.ok(s?.expenses.myNetCents === 1500 && s?.expenses.thisMonthCents === 3000, `summary: expenses ${JSON.stringify(s?.expenses)}`);
  await t.rejects(D, `select public.get_dashboard_summary('Not/AZone')`, [], "time zone", "invalid time zone is rejected");
  const sd = (await t.as(D, `select public.get_dashboard_summary() as s`)).rows[0]?.s;
  t.ok(sd?.chores.pending === 0 && sd?.expenses.thisMonthCents === 0, "other household's summary is empty");
  await t.rejects(C, `select public.get_dashboard_summary()`, [], "NOT_IN_HOUSEHOLD", "no household → NOT_IN_HOUSEHOLD");
  await t.rejects(null, `select public.get_dashboard_summary()`, [], "permission denied", "anon can't call it");

  // --- activity feed
  const feed = (await t.as(B, `select * from public.get_recent_activity(50)`)).rows;
  const kinds = new Set(feed.map((r) => r.kind));
  for (const k of ["member_joined", "chore_added", "chore_completed", "item_added", "expense_added"]) {
    t.ok(kinds.has(k), `activity has ${k}`);
  }
  t.ok(feed.every((r, i) => i === 0 || r.occurred_at <= feed[i - 1].occurred_at), "activity is newest first");
  t.ok(feed.find((r) => r.kind === "chore_completed" && r.subject === "Laundry")?.actor_id === C, "activity keeps former member's actions");
  t.ok((await t.as(B, `select * from public.get_recent_activity(3)`)).rows.length === 3, "p_limit respected");
  t.ok((await t.as(B, `select * from public.get_recent_activity(100000)`)).rows.length <= 50, "p_limit capped at 50");
  t.ok((await t.as(D, `select * from public.get_recent_activity()`)).rows.every((r) => r.actor_id === D), "other household only sees its own activity");

  // --- household deletion still cascades cleanly with the new trigger
  await t.as(B, `select public.leave_household()`);
  await t.as(A, `select public.leave_household()`);
  const left = await t.db.query(`select count(*)::int as n from public.chores where household_id = $1`, [h.id]);
  t.ok(left.rows[0].n === 0, "last member leaving still deletes everything");

  return t.done();
}
