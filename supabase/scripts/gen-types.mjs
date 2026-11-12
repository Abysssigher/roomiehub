// npm run db:types — regenerate types/database.ts from supabase/migrations/.
//
// Runs every migration in PGlite (same harness as npm run test:db), reads the
// resulting schema, and writes TypeScript in the same shape as
// `supabase gen types typescript`, so `createClient<Database>()` gets typed
// tables, relationships and RPCs. No Docker or Supabase login needed.
//
//   npm run db:types           write types/database.ts
//   npm run db:types -- --check  exit 1 if the file is out of date (for CI)

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { setup } from "../tests/harness.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "types", "database.ts");

const { db } = await setup();
const q = async (sql) => (await db.query(sql)).rows;

const SCALARS = {
  uuid: "string", text: "string", varchar: "string", bpchar: "string", date: "string",
  timestamptz: "string", timestamp: "string", time: "string", interval: "string",
  int2: "number", int4: "number", int8: "number", float4: "number", float8: "number", numeric: "number",
  bool: "boolean", json: "Json", jsonb: "Json", void: "undefined",
};
const tsType = (udt) =>
  udt.startsWith("_") ? `${tsType(udt.slice(1))}[]` : SCALARS[udt] ?? "unknown";
const key = (name) => (/^[a-z_][a-z0-9_]*$/i.test(name) ? name : JSON.stringify(name));

// ---- tables -----------------------------------------------------------------
const columns = await q(`
  select table_name, column_name, udt_name, is_nullable = 'YES' as nullable,
         column_default is not null or is_identity = 'YES' as has_default
  from information_schema.columns
  where table_schema = 'public'
    and table_name in (select table_name from information_schema.tables
                       where table_schema = 'public' and table_type = 'BASE TABLE')
  order by table_name, ordinal_position`);

const fks = await q(`
  select con.conname as name, src.relname as table_name, ref.relname as ref_table,
         array(select a.attname from unnest(con.conkey) with ordinality k(n, i)
               join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n order by k.i)::text[] as cols,
         array(select a.attname from unnest(con.confkey) with ordinality k(n, i)
               join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n order by k.i)::text[] as ref_cols,
         exists (select 1 from pg_constraint u
                 where u.conrelid = con.conrelid and u.contype in ('p', 'u')
                   and (select array_agg(x order by x) from unnest(u.conkey) x)
                     = (select array_agg(x order by x) from unnest(con.conkey) x)) as one_to_one
  from pg_constraint con
  join pg_class src on src.oid = con.conrelid
  join pg_class ref on ref.oid = con.confrelid
  join pg_namespace n on n.oid = src.relnamespace
  join pg_namespace rn on rn.oid = ref.relnamespace
  where con.contype = 'f' and n.nspname = 'public' and rn.nspname = 'public'
  order by src.relname, con.conname`);

// CHECK (col IN ('a', 'b')) → "a" | "b" instead of string
const checks = await q(`
  select rel.relname as table_name, pg_get_constraintdef(con.oid) as def
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace n on n.oid = rel.relnamespace
  where con.contype = 'c' and n.nspname = 'public'`);
const literalUnions = {};
for (const { table_name, def } of checks) {
  const m = /^CHECK \(\(?\(?(\w+)\)?(?:::text)? = ANY \(\(?ARRAY\[(.+)\]\)?(?:::text\[\])?\)\)\)?$/.exec(def);
  if (!m) continue;
  const values = [...m[2].matchAll(/'([^']*)'/g)].map((v) => JSON.stringify(v[1]));
  if (values.length) literalUnions[`${table_name}.${m[1]}`] = values.join(" | ");
}

const tables = {};
for (const c of columns) (tables[c.table_name] ??= []).push(c);

const tableBlocks = Object.entries(tables).map(([name, cols]) => {
  for (const c of cols) c.ts = literalUnions[`${name}.${c.column_name}`] ?? tsType(c.udt_name);
  const row = cols.map((c) => `          ${key(c.column_name)}: ${c.ts}${c.nullable ? " | null" : ""}`);
  const insert = cols.map(
    (c) => `          ${key(c.column_name)}${c.nullable || c.has_default ? "?" : ""}: ${c.ts}${c.nullable ? " | null" : ""}`,
  );
  const update = cols.map((c) => `          ${key(c.column_name)}?: ${c.ts}${c.nullable ? " | null" : ""}`);
  const rels = fks
    .filter((f) => f.table_name === name)
    .map(
      (f) => `          {
            foreignKeyName: ${JSON.stringify(f.name)}
            columns: ${JSON.stringify(f.cols)}
            isOneToOne: ${f.one_to_one}
            referencedRelation: ${JSON.stringify(f.ref_table)}
            referencedColumns: ${JSON.stringify(f.ref_cols)}
          },`,
    );
  return `      ${key(name)}: {
        Row: {
${row.join("\n")}
        }
        Insert: {
${insert.join("\n")}
        }
        Update: {
${update.join("\n")}
        }
        Relationships: [
${rels.join("\n")}
        ]
      }`;
});

// ---- functions callable by logged-in users -------------------------------------
const fns = await q(`
  select p.proname as name, p.proretset as returns_set, p.pronargdefaults as n_defaults,
         rt.typname as ret_type, rt.typrelid <> 0 as ret_composite, rc.relname as ret_table,
         coalesce(p.proargnames, '{}') as arg_names,
         coalesce(p.proargmodes::text[], '{}') as arg_modes,
         array(select t.typname from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality a(oid, i)
               join pg_type t on t.oid = a.oid order by a.i)::text[] as arg_types
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  join pg_type rt on rt.oid = p.prorettype
  left join pg_class rc on rc.oid = rt.typrelid
  where n.nspname = 'public' and p.prokind = 'f'
    and has_function_privilege('authenticated', p.oid, 'EXECUTE')
  order by p.proname`);

const fnBlocks = fns.map((f) => {
  const ins = [];
  const outs = [];
  f.arg_types.forEach((type, i) => {
    const mode = f.arg_modes[i] ?? "i";
    const entry = { name: f.arg_names[i], type };
    if (mode === "t" || mode === "o") outs.push(entry);
    else ins.push(entry);
  });
  // the last n_defaults input args are optional
  const args = ins.map((a, i) => `          ${key(a.name)}${i >= ins.length - f.n_defaults ? "?" : ""}: ${tsType(a.type)}`);

  let returns;
  if (outs.length) {
    returns = `{\n${outs.map((o) => `            ${key(o.name)}: ${tsType(o.type)}`).join("\n")}\n          }[]`;
  } else if (f.ret_composite) {
    returns = `Database["public"]["Tables"][${JSON.stringify(f.ret_table)}]["Row"]${f.returns_set ? "[]" : ""}`;
  } else {
    returns = `${tsType(f.ret_type)}${f.returns_set ? "[]" : ""}`;
  }

  return `      ${key(f.name)}: {
        Args: ${args.length ? `{\n${args.join("\n")}\n        }` : "never"}
        Returns: ${returns}
      }`;
});

const output = `// GENERATED by \`npm run db:types\` from supabase/migrations/ — do not edit by hand.
// Re-run after every migration change and commit the result.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
${tableBlocks.join("\n")}
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
${fnBlocks.join("\n")}
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

/** A row as read from the table: \`Tables<"chores">\` */
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
/** What you may send on insert: \`TablesInsert<"chores">\` */
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
/** What you may send on update: \`TablesUpdate<"chores">\` */
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
/** RPC arguments / result: \`FunctionArgs<"create_expense">\`, \`FunctionReturns<"get_recent_activity">\` */
export type FunctionArgs<T extends keyof PublicSchema["Functions"]> = PublicSchema["Functions"][T]["Args"]
export type FunctionReturns<T extends keyof PublicSchema["Functions"]> = PublicSchema["Functions"][T]["Returns"]
`;

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {}
  if (current !== output) {
    console.error("types/database.ts is out of date — run `npm run db:types` and commit it.");
    process.exit(1);
  }
  console.log("types/database.ts is up to date.");
} else {
  writeFileSync(OUT, output);
  console.log(`Wrote ${OUT} (${Object.keys(tables).length} tables, ${fns.length} functions)`);
}
