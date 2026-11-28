# Work Flow

A mobile-first web app (PWA) for an oil and gas facility. One maintenance request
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

   No keys are stored in this repository.
3. **Run locally.**

   ```bash
   npm install
   npm run dev
   ```

## Demo data

The source is `data/Work_Flow_Requests.xlsx`. `supabase/seed.sql` is generated
from it and is committed, so the Excel file is only needed when the data changes:

```bash
npm run seed
```

Then run `supabase/seed.sql` again in the Supabase SQL Editor.
