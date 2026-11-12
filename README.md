# RoomieHub 🏠

> CS409 Fall 2026 Final Project — a web app that helps roommates manage chores, shared shopping lists, and expenses together.

## Tech Stack

| Part | Technology |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Next.js API Route Handlers |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth |
| Deployment | Vercel + Supabase |

This project is based on Supabase's official Next.js starter (`with-supabase`), which comes with sign-up/login and cookie-based sessions already set up.

## Team

| Member | Responsibilities |
|---|---|
| Christine Liou | UI/UX, dashboard, navigation, reusable components, responsive design |
| Yuhan Wu | Authentication, household creation & joining, invitation codes, access control |
| Hsin-Yi Lu | Chore management |
| Carleano Chang | Shared shopping list |
| Shuyu Cai | Expense tracking & splitting, database integration |

---

## 🚀 First-Time Setup (do these in order)

### 0. Prerequisites

- [Node.js](https://nodejs.org/) **v20 or later** (check with `node -v`)
- [Git](https://git-scm.com/)
- [VS Code](https://code.visualstudio.com/) recommended

### 1. Accept the invitations

Check your email and accept both invitations:

- **GitHub**: collaborator invite to `Abysssigher/roomiehub`
- **Supabase**: member invite to the `RoomieHub` organization

> After accepting the Supabase invite, you'll see the `roomiehub` project in the [Supabase Dashboard](https://supabase.com/dashboard), where you can browse tables and users and run SQL.

### 2. Clone the repo

`cd` into the folder where you want the project (**avoid OneDrive / iCloud synced folders, and paths with spaces or non-ASCII characters**), then run:

```bash
git clone https://github.com/Abysssigher/roomiehub.git
cd roomiehub
```

### 3. Install dependencies

```bash
npm install
```

Warnings about deprecated packages or install scripts can be ignored.

### 4. Set up environment variables

Copy the example env file:

```bash
# Mac / Linux / Git Bash
cp .env.example .env.local

# Windows cmd
copy .env.example .env.local
```

Open `.env.local` and replace its contents with **the two lines Yuhan sent you privately**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
```

> ⚠️ `.env.local` is **not** committed to GitHub (it's in `.gitignore`). Never paste keys into the group chat or into code.

### 5. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should be sent to the RoomieHub login page.

### 6. Create a test account

1. Click **Create an account** and register. Email confirmation is turned off during development, so **you don't need a real email** (e.g. `yourname-test@test.com`).
2. You'll go straight to **create a household or join one with an invite code** — after that you land on the dashboard ✅

---

## 📁 Project Structure

```
app/
  (app)/               # Logged-in pages with sidebar + header (needs a household)
    dashboard/         # Christine
    household/         # Household settings (Yuhan)
    chores/ shopping/ expenses/   # ← add your feature pages here
  api/
    me/ profile/ households/      # Auth & household API (Yuhan)
    chores/ shopping/ expenses/   # ← add your feature APIs here
  auth/                # Login, sign-up, password reset, OAuth callback
  onboarding/          # Create or join a household
components/
  layout/              # Sidebar, header
  auth/  household/    # Auth & household UI
  ui/                  # shadcn/ui components
lib/
  auth/                # getCurrentUser(), requireHousehold(), types
  api/http.ts          # apiError(), dbError(), readJson()
  supabase/            # Supabase clients (browser / server / proxy)
supabase/migrations/   # SQL for every table — keep yours here too
docs/AUTH_CONTRACT.md  # How to use auth + write RLS for your tables ← read this
proxy.ts               # Session refresh + login redirects
```

---

## 🗄️ Database Notes (important!)

### RLS is enabled on new tables by default

This project has **automatic RLS** turned on: every new table automatically has Row Level Security enabled.

**This means that until a table has RLS policies, every query on it returns an empty array `[]` — with no error.**

If you insert data and can't read it back, or your queries always come back empty, **first check whether the table has a policy**.

**Copy the RLS template in [`docs/AUTH_CONTRACT.md`](docs/AUTH_CONTRACT.md#2-your-tables-copy-this-template)** for every table you create.

### Save your SQL

When you create or alter tables in the Supabase SQL Editor, **also save the SQL to the repo** (e.g. `supabase/migrations/<date>_<description>.sql`) so the schema is tracked and can be rebuilt.

### Key safety

- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is a public key meant for the frontend — safe to use.
- The **secret / service_role key** in the Supabase dashboard bypasses all permissions. **Never put it in frontend code, commit it, or share screenshots of it.**

---

## 🌿 Git Workflow

```bash
# Before starting work, sync the latest main
git checkout main
git pull

# Create your feature branch
git checkout -b feature/chores

# Commit and push your work
git add .
git commit -m "Add chore list page"
git push -u origin feature/chores
```

Then open a **Pull Request** on GitHub to merge into `main`.

- **Don't push directly to `main`**
- Pull the latest `main` before merging to reduce conflicts
- Branch naming: `feature/xxx`, `fix/xxx`

---

## ❓ Troubleshooting

**Page says Supabase environment variables are missing**
→ Check that `.env.local` exists and the variable names are spelled correctly, then **restart** `npm run dev`.

**`Port 3000 is in use`**
→ Another dev server is running. Stop it, or use the alternate port shown.

**"Email not confirmed" when signing in**
→ Let Yuhan know so the Supabase email confirmation setting can be checked.

**Queries always return empty**
→ Most likely RLS — see "Database Notes" above.

**Stopping the dev server**
→ Press `Ctrl + C` in the terminal.

---

## 📚 References

- [Next.js docs](https://nextjs.org/docs)
- [Supabase + Next.js guide](https://supabase.com/docs/guides/auth/quickstarts/nextjs)
- [Supabase RLS docs](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [shadcn/ui components](https://ui.shadcn.com/)
- [Original template README](https://github.com/vercel/next.js/tree/canary/examples/with-supabase)
