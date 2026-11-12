// Auth & household basics + the privilege hardening in 20261112030000.

export default async function run(setup) {
  const t = await setup();
  const [A, B, D] = await Promise.all(["alice", "bob", "dan"].map((n) => t.user(n)));

  t.ok((await t.as(A, `select * from public.profiles where id = $1`, [A])).rows.length === 1, "profile auto-created on sign-up");
  const h = await t.household(A, B);
  await t.household(D);

  t.ok((await t.as(B, `select * from public.household_members`)).rows.length === 2, "member list = own household only");
  t.ok((await t.as(D, `select * from public.profiles`)).rows.length === 1, "outsider only sees own profile");
  await t.rejects(B, `select public.join_household($1)`, [h.invite_code], "ALREADY_IN_HOUSEHOLD", "one household per user");

  // the app's two direct writes still work
  t.ok((await t.as(A, `update public.profiles set display_name = 'Al' where id = $1 returning id`, [A])).rows.length === 1, "update own display_name");
  t.ok((await t.as(A, `update public.households set name = 'Casa' where id = $1 returning id`, [h.id])).rows.length === 1, "owner renames household");
  t.ok((await t.as(B, `update public.households set name = 'Mine' where id = $1 returning id`, [h.id])).rows.length === 0, "non-owner can't rename");

  // nothing else
  await t.rejects(A, `update public.profiles set email = 'x@x.com' where id = $1`, [A], "permission denied", "can't change email column");
  await t.rejects(A, `update public.households set invite_code = 'AAAAAAAA'`, [], "permission denied", "can't set invite_code directly");
  await t.rejects(A, `insert into public.profiles (id, email, display_name) values ($1, 'x', 'x')`, [A], "permission denied", "can't insert profiles");
  await t.rejects(A, `delete from public.profiles`, [], "permission denied", "can't delete profiles");
  await t.rejects(A, `truncate public.household_members cascade`, [], "permission denied", "TRUNCATE blocked");
  await t.rejects(null, `select * from public.households`, [], "permission denied", "anon can't read households");

  return t.done();
}
