# Work Flow

A responsive web app (phone, tablet and desktop, installable as a PWA) for an oil and gas facility. One maintenance request
has one number that Operations, Maintenance and Store all follow, from the moment
a fault is noticed until the equipment is back in service.

**The data is demo data, not real plant data.** This is a hackathon project.

Built with [Claude Code](https://claude.com/claude-code) and the Claude API.

## Tech

- Next.js (App Router, TypeScript), Tailwind CSS, PWA manifest
- Supabase (Postgres, realtime)
- Vercel, auto-deploy from the `main` branch

## Setup

1. **Database.** In the Supabase dashboard open the SQL Editor and run, in this order:
   1. `supabase/schema.sql` (tables, row level security, realtime)
   2. `supabase/seed.sql` (demo data)

   Run both again whenever `supabase/schema.sql` changes. This also puts the demo
   data back to its starting state. If only `supabase/seed.sql` changed, run just that.

   The **Reset demo data** link on the sign-in screen does the same reset from the app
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

## Pages

The layout is responsive: a top menu on every size (a menu button below 768px), content
centred up to about 1200px, cards on a phone and tables from 1024px.

| Page          | What it shows                                                                          |
|---------------|----------------------------------------------------------------------------------------|
| Sign in       | The app name and three role cards. **Reset demo data** sits under them.                 |
| My work       | Count tiles, search, Status and Priority filters; requests as cards, or a table from 1024px. |
| New request   | Operator only: tag, what was seen, work type, equipment stopped.                       |
| Request page  | Status, priority, next step and the one action button; the **request route** (a roadmap of the request built from its events); history; spare part and details. |
| Equipment     | Equipment cards with units, running status and standby cover; each shows its latest requests. |
| Unit page     | Status and service, repeat faults, AI advice, and the **timeline**: a 12-month strip and every request on the unit by month. |
| Stock         | Spare parts as cards, or a table from 1024px; a part page lists the requests that hold or wait for it. |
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
