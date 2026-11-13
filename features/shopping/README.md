# Shopping integration

Shopping lives at `/shopping`. Reads use the server Supabase client; mutations
use the browser client and refresh the route. Existing RLS scopes access to the
signed-in user's household. No API routes or schema changes are required.

## Dashboard (Member 1)

Import the cached, server-only helper inside a Suspense data component:

```tsx
import { getNeededItems } from "@/features/shopping/queries";

const neededItems = await getNeededItems(5);
// Rows use Tables<"shopping_items">: id, name, quantity, category, purchased, etc.
// Link the preview to /shopping. Errors are thrown for the caller to handle.
```

Use `getDashboardSummary()` from `@/lib/db/dashboard` for the total and needed
counts. `getNeededItems()` returns a limited preview, not the total count.
`getShoppingItems()` returns the full list, needed first and ordered by category.

Supabase Realtime is not enabled. Reload/refresh to see other members' changes.
