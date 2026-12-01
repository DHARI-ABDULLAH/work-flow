# Work Flow

A responsive web app (phone, tablet and desktop, installable as a PWA) for an oil and gas facility. One maintenance request
has one number that Operations, Maintenance and Store all follow, from the moment
a fault is noticed until the equipment is back in service.

**The data is demo data, not real plant data.** This is a hackathon project.

Built with [Claude Code](https://claude.com/claude-code) and the Claude API.

## Tech

- Next.js (App Router, TypeScript), Tailwind CSS, PWA manifest
- Supabase (Postgres, realtime, Auth)
- Vercel, auto-deploy from the `main` branch

## Setup

1. **Database.** In the Supabase dashboard open the SQL Editor and run, in this order:
   1. `supabase/schema.sql` (tables, row level security, realtime)
   2. `supabase/seed.sql` (demo data)

   Run both again whenever `supabase/schema.sql` changes. This also puts the demo
   data back to its starting state. If only `supabase/seed.sql` changed, run just that.

   The **Reset demo data** link on the role screen does the same reset from the app
   (after a confirmation). It needs `supabase/seed.sql` to have been run once.
2. **Environment variables.** Set these in Vercel (Project > Settings > Environment
   Variables) and, for local work, in `.env.local` (copy `.env.example`):

   | Name                            | Where it is used                         |
   |---------------------------------|------------------------------------------|
   | `NEXT_PUBLIC_SUPABASE_URL`      | Browser and server                       |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser and server                       |
   | `ANTHROPIC_API_KEY`             | Server only. Never add `NEXT_PUBLIC_`.   |
   | `ANTHROPIC_MODEL` (optional)    | Server only. Default `claude-opus-5-5`.  |

   No keys are stored in this repository.
3. **Run locally.**

   ```bash
   npm install
   npm run dev
   ```

## Sign-in

The site is private: only people who are given the password can use it.

- `/login` is the first page. It signs in with **Supabase Auth, email and password**.
  There is **one shared account**, made by the owner in the Supabase dashboard. There is
  no sign-up page and no password reset link.
- After the login the person chooses a role (Operator, Engineer, Store Keeper) and uses the
  site as before. The role button on the right of the header (the role's colour dot, its
  name and a chevron) opens a menu: **Switch role** goes back to the role screen; **Sign
  out** ends the login. On a phone both are in the menu button.
- Every page and the AI route need a session (`proxy.ts` and a check on the server). The AI
  route refuses a request without one, so nobody can spend the API key without signing in.
- The data is protected too, not only the pages: row level security lets only the
  `authenticated` database role read, and only that role can run `perform_action`,
  `raise_request`, `save_ai_answer` and `reset_demo`. The public anon key alone returns
  nothing.

**Set it up once** (Supabase dashboard):

1. Run `supabase/schema.sql`, then `supabase/seed.sql` in the SQL Editor (in that order).
2. **Authentication > Users > Add user > Create new user.** Enter the email and a password
   of your choice and tick **Auto Confirm User**. Give that email and password to the
   people who may use the site. Do not put them in the repository.
3. **Authentication > Sign In / Providers**: keep **Email** on, and turn **Allow new users
   to sign up** (also written "Enable sign ups") **off**. **Sign-ups must stay disabled**:
   with them on, anyone who finds the site could create their own account and get in.
4. Make sure Vercel has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
   `ANTHROPIC_API_KEY` for every environment you use (Production, and Preview if you test
   a branch). No new variable is needed for the sign-in.

To change the password, open the user in the dashboard and set a new one.

## Header and role colours

The header is white and sticky, with a thin border and, under it, a 3px line in the colour
of the signed-in role: Operator `#3B5B7A`, Engineer `#8A6A1F`, Store Keeper `#7A3E5C`. The
same colour is the dot on the role button and the icon of the role on the role screen. It
is never used on buttons, chips or backgrounds, and the role is always written by name too.
The colours are the `--color-role-*` tokens in `app/globals.css`.

## Export to Excel

**My work** and **Stock** have an **Export to Excel** button (part of request tracking, not
a separate feature). It exports exactly the list on screen: the selected tile, Status,
Priority and search, and the button says how many rows it exported ("Exported 50 requests").
Each file has two sheets.

- My work: `WorkFlow_Requests_YYYY-MM-DD.xlsx`, sheets `Requests` and `Summary`.
- Stock: `WorkFlow_Spare_Parts_YYYY-MM-DD.xlsx`, sheets `Spare Parts` and `Summary`.
- Layout: title on row 1, "Exported 01-Dec-2026 12:56 · Engineer · filters: ..." on row 2,
  the navy header on row 4 (frozen, filters on), data from row 5. Arial 10, light borders and
  zebra rows, real dates `dd-mmm-yyyy` (Kuwait time) and real numbers. Landscape, one page
  wide, the header repeats on every printed page, footer "Page X of Y".
- Colour by service type: Crude, Gas, Water, Chemical, Utility and Well each have a colour on
  the Equipment Type and Tag No cells. Status and Priority use the colours of the app, a
  stopped equipment is bold red, and a part wait over 48 hours is bold. The requests are
  sorted by Equipment Type, then Priority, then newest first.
- Spare Parts adds **Used on** and **Equipment Type** (the type of the first equipment in
  Used on). "Below minimum" is red, "OK" green, and Available 0 is bold red.
- `Summary` is made of formulas on the data sheet (COUNTIFS and SUM), so it follows the
  numbers if rows are edited, and it has a legend of the colours.
- It needs the sign-in. The page sends only the request numbers (or part codes) it shows, and
  a text of its filters, to `/api/export`, which reads the rows on the server under the
  signed-in session and builds the file with `exceljs`. Nothing secret is in the browser, and
  without a session it answers 401.

## Request numbers

Request numbers are `SR-` and four digits: `SR-0042`, `SR-0101`, the next new one
`SR-0405`. The search finds a request by `42`, `042`, `0042`, `SR-0042` or `SR0042`, in any case.

## Pages

The layout is responsive: a top menu on every size (a menu button below 768px), content
centred up to about 1200px, cards on a phone and tables from 1024px.

| Page          | What it shows                                                                          |
|---------------|----------------------------------------------------------------------------------------|
| Login         | `/login`, the first page: email and password. Nothing else opens without it.            |
| Role screen   | After the login: the app name and three role cards. **Reset demo data** sits under them. |
| My work       | Count tiles, search, Status and Priority filters, **Export to Excel**; requests as cards, or a table from 1024px. |
| New request   | Operator only: tag, what was seen, work type, equipment stopped.                       |
| Request page  | Status, priority, next step and the one action button; the **request route** (a roadmap of the request built from its events); history; spare part and details. |
| Equipment     | Equipment cards with units, running status and standby cover; each shows its latest requests. |
| Unit page     | Status and service, repeat faults, AI advice, and the **timeline**: a 12-month strip and every request on the unit by month. |
| Stock         | Spare parts as cards, or a table from 1024px, with **Export to Excel**; a part page lists the requests that hold or wait for it. |
| AI advisor    | Recommendations for the signed-in role, with the request numbers they are based on.    |

## Demo data

The source is `data/Work_Flow_Requests.xlsx`. `supabase/seed.sql` is generated
from it and is committed, so the Excel file is only needed when the data changes:

```bash
npm run seed
```

Then run `supabase/seed.sql` again in the Supabase SQL Editor.

## AI advisor

The advisor gives each role its own recommendations, and the unit page has an
**Analyse** button for one unit. The code calculates every number (repeats per
tag, days between repeats, service dates, units left, stock against minimum,
suggested order quantity, expected return); Claude explains and recommends and
cites the request numbers it used. One server route, `app/api/advisor/route.ts`,
calls the Claude API with `ANTHROPIC_API_KEY`, which never reaches the browser.
Each answer is saved in the `ai_answers` table and shown first; **Refresh** asks
for a new one. The model is `claude-opus-5-5` (Claude Opus 5.5).

Run `supabase/schema.sql` and then `supabase/seed.sql` again after pulling a
version that adds the advisor: it adds the `save_ai_answer()` function.
