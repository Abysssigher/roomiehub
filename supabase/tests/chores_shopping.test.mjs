// Chores & shopping list (20261112020000_chores_shopping.sql)

export default async function run(setup) {
  const t = await setup();
  const [A, B, D] = await Promise.all(["alice", "bob", "dan"].map((n) => t.user(n)));
  const h1 = await t.household(A, B);
  const h2 = await t.household(D);

  // --- chores
  const c = await t.as(A, `insert into public.chores (title, assigned_to, due_date) values ('Trash', $1, '2026-11-20') returning *`, [B]);
  t.ok(!c.error && c.rows[0].household_id === h1.id && c.rows[0].created_by === A, `insert fills household_id + created_by ${c.error ?? ""}`);
  t.ok(c.rows[0]?.status === "pending", "status defaults to pending");
  const choreId = c.rows[0].id;

  t.ok((await t.as(B, `select * from public.chores`)).rows.length === 1, "housemate sees the chore");
  t.ok((await t.as(D, `select * from public.chores`)).rows.length === 0, "other household doesn't");
  t.ok((await t.as(D, `update public.chores set status = 'completed' where id = $1 returning id`, [choreId])).rows.length === 0, "other household can't update");
  t.ok((await t.as(D, `delete from public.chores where id = $1 returning id`, [choreId])).rows.length === 0, "other household can't delete");

  await t.rejects(A, `insert into public.chores (title, assigned_to) values ('x', $1)`, [D], "row-level security", "can't assign to an outsider");
  await t.rejects(A, `insert into public.chores (title, household_id) values ('x', $1)`, [h2.id], "row-level security", "can't insert into another household");
  await t.rejects(A, `insert into public.chores (title, created_by) values ('x', $1)`, [B], "row-level security", "can't fake created_by");
  await t.rejects(A, `insert into public.chores (title, status) values ('x', 'done')`, [], "check constraint", "status must be pending/completed");
  await t.rejects(A, `insert into public.chores (title) values ('   ')`, [], "check constraint", "blank title");
  await t.rejects(A, `update public.chores set household_id = $1`, [h2.id], "permission denied", "can't move a chore to another household");
  await t.rejects(A, `update public.chores set created_by = $1`, [B], "permission denied", "can't change created_by");
  await t.rejects(A, `update public.chores set assigned_to = $1 where id = $2`, [D, choreId], "row-level security", "can't reassign to an outsider");
  t.ok((await t.as(B, `update public.chores set status = 'completed' where id = $1 returning status`, [choreId])).rows[0]?.status === "completed", "housemate marks it completed");
  await t.rejects(A, `truncate public.chores`, [], "permission denied", "TRUNCATE blocked");
  t.ok((await t.as(B, `delete from public.chores where id = $1 returning id`, [choreId])).rows.length === 1, "housemate deletes it");

  // --- shopping
  const s = await t.as(B, `insert into public.shopping_items (name, quantity, category) values ('Milk', 2, 'Groceries') returning *`);
  t.ok(!s.error && s.rows[0].household_id === h1.id && s.rows[0].purchased === false, `insert shopping item ${s.error ?? ""}`);
  const itemId = s.rows[0].id;
  t.ok((await t.as(D, `select * from public.shopping_items`)).rows.length === 0, "other household can't see items");
  await t.rejects(B, `insert into public.shopping_items (name, quantity) values ('x', 0)`, [], "check constraint", "quantity must be ≥ 1");
  await t.rejects(B, `insert into public.shopping_items (name, household_id) values ('x', $1)`, [h2.id], "row-level security", "can't insert into another household");
  t.ok((await t.as(A, `update public.shopping_items set purchased = true where id = $1 returning purchased`, [itemId])).rows[0]?.purchased === true, "housemate marks purchased");
  t.ok((await t.as(D, `delete from public.shopping_items where id = $1 returning id`, [itemId])).rows.length === 0, "other household can't delete");

  // --- cascade when the household disappears
  await t.as(A, `insert into public.chores (title) values ('Dishes')`);
  await t.as(A, `select public.leave_household()`);
  await t.as(B, `select public.leave_household()`);
  const left = await t.db.query(`select (select count(*) from public.chores)::int c, (select count(*) from public.shopping_items)::int s`);
  t.ok(left.rows[0].c === 0 && left.rows[0].s === 0, "last member leaving deletes the household's chores and items");

  return t.done();
}
