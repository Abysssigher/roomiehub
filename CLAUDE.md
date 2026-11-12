# RoomieHub

CS409 team project: five people, one repo, one Supabase project. Before changing anything, load the `roomiehub` skill (`.claude/skills/roomiehub/SKILL.md`); for anything touching data also read `.claude/skills/roomiehub/database.md`. The skill covers who owns which files, the database/RLS rules, the API pattern, design tokens, and how to flag changes to shared files.

Non-negotiables: never push to `main`; never disable RLS; never use or commit the service-role key or `.env.local`; schema changes only as new files in `supabase/migrations/`; npm only.

Check before finishing: `npx tsc --noEmit && npm run lint && npm run test:db && npm run db:types -- --check && npm run build`.
