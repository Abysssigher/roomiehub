# Shopping validation — 2026-11-12

Live Supabase checks used two regular authenticated test accounts with the
publishable key. No service-role credentials or RLS changes were used.

- Browser: account A added an item; account B saw it, changed its quantity,
  and marked it purchased; account A saw those changes after signing back in.
- Supabase client: account B deleted the shared item; account A could no longer
  read it.
- Account B temporarily moved to a separate test household. Both accounts
  created test items. Reads, updates, and deletes targeting the other household's
  item returned zero rows in both directions; original quantities stayed intact.
- Test items and the temporary household were cleaned up. Account B rejoined
  the original household, and its membership was verified.
- Browser reload confirmed the original household's list was empty after cleanup.

Earlier checks: TypeScript, feature ESLint, all database tests, generated database
type check, and `npm run build -- --webpack` passed. Full-repository ESLint has an
existing error in the dashboard page. The Tailwind require-import error was fixed
while adding the missing features directory to its content paths. The default
Turbopack build hit an environment process/port permission error.

## Additional UI review

- Empty and whitespace-only names are rejected. Quantities 0, 1000, 1.5, and
  empty input fail browser validity checks. The submit handler also checks bounds.
- A 100-character name, quantity 999, and a 40-character category saved correctly.
  An omitted category renders as Uncategorized. Names are trimmed before saving.
- Category groups sort correctly; needed items appear before purchased items,
  and status counts match the displayed items.
- Cancel editing preserves the saved item. Inline delete confirmation supports
  cancellation without deleting and confirmation with successful removal.
- A stale item deleted in another tab produces the explicit not-available error,
  preserves form input, and recovers by canceling and reloading.
- Fixed missing Tailwind features scanning and implicit grid-column overflow.
  At 390px viewport width, long names and unbroken 40-character categories fit
  without horizontal document overflow. Desktop layout was also inspected.
- All review-created items were removed. No schema, migration, database types,
  Supabase client, or RLS files were changed.

Not covered: simultaneous edits and automatic live updates (Realtime is disabled).
Network failure and session-expiry error paths were reviewed in code but were not
injected in the browser.
