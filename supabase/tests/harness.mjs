// Test harness for RLS + RPCs, no Docker or Supabase project needed.
//
// Spins up PGlite (real Postgres compiled to WASM), fakes the parts of
// Supabase the migrations rely on (auth.users, auth.uid(), the anon /
// authenticated roles and their default grants), then runs every file in
// supabase/migrations/ in order — twice, to prove they're re-runnable.
//
//   const t = await setup();
//   const alice = await t.user("alice");
//   const { rows, error } = await t.as(alice, "select * from public.chores");
//   t.ok(rows.length === 0, "nothing yet");
//   t.done();

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export async function setup() {
  const db = new PGlite();

  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb default '{}'
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated;
    -- Supabase grants everything on new tables by default; migrations must revoke.
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);

  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const pass of [1, 2]) {
    for (const f of files) {
      try {
        await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
      } catch (e) {
        throw new Error(`${f} failed on run ${pass}: ${e.message}`);
      }
    }
  }

  let failures = 0;

  return {
    db,

    /** Create a Supabase user (a profile is created by the trigger). Returns its id. */
    async user(name) {
      const id = randomUUID();
      await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${name}@test.com`]);
      return id;
    },

    /** Run SQL as a logged-in user (or as anon when uid is null). Never throws. */
    async as(uid, sql, params = []) {
      await db.exec(`reset role`);
      await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? ""]);
      await db.exec(uid ? `set role authenticated` : `set role anon`);
      try {
        return { rows: (await db.query(sql, params)).rows };
      } catch (e) {
        return { rows: [], error: e.message };
      } finally {
        await db.exec(`reset role`);
      }
    },

    /** Same as `as`, but the call must fail with an error containing `code`. */
    async rejects(uid, sql, params, code, msg) {
      const r = await this.as(uid, sql, params);
      this.ok(r.error?.includes(code), `${msg} → ${r.error ?? "no error"}`);
    },

    /** Create a household owned by `owner` and have `others` join it. Returns the household. */
    async household(owner, ...others) {
      const h = (await this.as(owner, `select * from public.create_household('Home')`)).rows[0];
      for (const uid of others) await this.as(uid, `select public.join_household($1)`, [h.invite_code]);
      return h;
    },

    ok(cond, msg) {
      console.log(`${cond ? "  PASS" : "  FAIL"}  ${msg}`);
      if (!cond) failures++;
    },

    /** Returns the number of failed checks. */
    done() {
      return failures;
    },
  };
}

/** Postgres array literal for a uuid[] parameter. */
export const uuids = (...ids) => `{${ids.join(",")}}`;
