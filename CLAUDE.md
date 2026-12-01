# Work Flow — project brief for Claude Code

Read this file fully before writing any code. It is the agreed scope. Do not add
features that are not listed here. If something is unclear, ask before building.

## 1. What we are building

Work Flow is a responsive web app (phone, tablet and desktop, installable as a PWA) for an oil and gas facility. One maintenance
request has one number that Operations, Maintenance and Store all follow, from the
moment a fault is noticed until the equipment is back in service.

It is a hackathon project. The data is demo data, not real plant data.

Problems it solves:

- "What happened to that pump?" is answered by phone calls. Each department holds
  part of the answer.
- "The part has arrived" is unclear: at the Store, or at the site?
- Nobody knows who has the next step.
- Spare parts are hard-reserved "just in case", so the job that really needs the
  part cannot get it.

## 2. Hard rules

1. Exactly FOUR features (section 4). Never present a fifth. Filters, search, colours,
   role pages, sign-in, the Excel export and the reset button are NOT features and are
   never called features.
2. English only: every label, button, message and all AI output. Left-to-right.
   Use field terms: work order, standby, change over, spare part, tag number.
3. Responsive: phone, tablet and desktop. One layout system, centred content up to about
   1200px, a top menu on every size (a menu button below 768px), cards on a phone and
   tables for long lists from 1024px, large tap targets (44px), ONE primary action button
   per screen. Must work in Safari on iPhone and iPad, Chrome on Android, and Chrome,
   Safari and Edge on a laptop. No horizontal scroll at any width.
4. Three roles, one demo user each: Operator, Engineer, Store Keeper. Treat it as a normal
   working day. Do not mention shifts or shift handover anywhere.
5. No secrets in the repository. Keys are read from environment variables only.
   `ANTHROPIC_API_KEY` is server-side only and never gets a `NEXT_PUBLIC_` prefix.
6. Every phase must work on the deployed link before the next phase starts.
7. The README must state that the data is demo data and that the project was built
   with Claude Code and the Claude API.

## 3. Roles and permissions

| Role     | Department  | Can do                                                                 |
|----------|-------------|------------------------------------------------------------------------|
| Operator | Operations  | Raise a request, cancel it (with reason), confirm back in service      |
| Engineer | Maintenance | Accept, inspect, request a spare part, confirm part received at site, start repair, record repair complete |
| Store Keeper | Store    | Reserve stock, mark not in stock, order from supplier with expected date, supplier delivery received, mark as sent |

- Site sign-in: `/login` with Supabase Auth, email and password. One shared account that
  the owner creates in the Supabase dashboard; the password is never written in the repo,
  a file or a message, and sign-ups stay disabled. Without a session nothing opens: every
  page and the AI route redirect or refuse, and the database answers only the
  `authenticated` role (the public anon key alone reads nothing).
- Role sign-in: after the site sign-in, one screen with three role buttons. No passwords.
  Each role has one quiet colour (section 10) and is always shown by name too.
- Everyone can read every request. Each role only sees the action button for its own step.
- A request with no spare part never appears in the Store Keeper's list.
- Enforce permissions in the database/server as well as in the UI.

## 4. The four features

1. **Request tracking** — a unique request number, moving between the three
   departments, always showing status, priority and who has the next step. The list a
   person is looking at can be exported to Excel (part of request tracking, see
   section 8).
2. **Spare part management** — a part can be reserved ONLY against a real request
   (this is the answer to hard reservations). Supplier order with expected date,
   visible to Engineer and Operator. Part tracked: store, on the way, at site.
3. **Equipment priority and history** — every equipment has three units. Priority is
   calculated from how many units are left. Every tag has a history of its jobs.
4. **AI advisor** — per-role recommendations calculated from the history, with the
   request numbers used as evidence.

## 5. Request life cycle

Status values (exact text): `Pending`, `In Progress`, `Waiting Spare Part`, `Done`, `Cancelled`.

Without a spare part:
raise (Operator) > accept (Engineer) > inspect (Engineer) > start repair (Engineer)
> repair complete (Engineer) > confirm back in service (Operator) = Done

With a spare part:
raise > accept and inspect > request part (Engineer) > reserve OR not in stock > order
with expected date > supplier delivery received (Store Keeper) > mark as sent
(Store Keeper) > received at site (Engineer) > start repair (Engineer)
> repair complete (Engineer) > confirm (Operator) = Done

Action buttons added to the steps above:
- Engineer "Start repair": Status In Progress, Remarks REPAIR IN PROGRESS.
- Store Keeper "Supplier delivery received": Part Status READY AT STORE, in store +1,
  reserved +1, Action By stays STORE.

| Step reached                     | Status              | Action By   | Part Status           | Remarks                                         |
|----------------------------------|---------------------|-------------|-----------------------|-------------------------------------------------|
| New request                      | Pending             | MAINTENANCE |                       | NEW REQUEST - WAITING MAINTENANCE               |
| Accepted                         | Pending             | MAINTENANCE |                       | RECEIVED BY MAINTENANCE - INSPECTION PENDING    |
| Inspected, no part needed        | Pending             | MAINTENANCE |                       | INSPECTED - JOB SCHEDULED WITH MAINTENANCE      |
| Part requested                   | Waiting Spare Part  | STORE       | STORE CHECKING        | PART REQUESTED - STORE CHECKING STOCK           |
| Not in stock                     | Waiting Spare Part  | STORE       | NOT IN STOCK          | PART NOT IN STOCK - STORE TO ORDER              |
| Ordered                          | Waiting Spare Part  | STORE       | ORDERED FROM SUPPLIER | PART ORDERED FROM SUPPLIER - EXPECTED dd-Mon    |
| Supplier delivery received       | Waiting Spare Part  | STORE       | READY AT STORE        | PART READY AT STORE - WAITING DELIVERY          |
| Reserved                         | Waiting Spare Part  | STORE       | READY AT STORE        | PART READY AT STORE - WAITING DELIVERY          |
| Sent                             | Waiting Spare Part  | MAINTENANCE | ON THE WAY            | PART ON THE WAY TO SITE                         |
| Received at site                 | In Progress         | MAINTENANCE | RECEIVED AT SITE      | PART RECEIVED AT SITE - READY TO START          |
| Repair started                   | In Progress         | MAINTENANCE |                       | REPAIR IN PROGRESS                              |
| Repair complete                  | In Progress         | OPERATIONS  | INSTALLED (if a part) | REPAIR COMPLETED - WAITING OPERATION CONFIRMATION |
| Confirmed                        | Done                |             |                       | WORK COMPLETED AND SYSTEM NORMAL                |

Stock effects: reserve = reserved +1. Mark as sent = in store -1 and reserved -1.
Supplier delivery received = in store +1 and reserved +1. Available = in store - reserved.
Reserve is only possible when available > 0.

## 6. Priority rule (feature 3)

Each equipment (for example Export Crude Pump) has three units. Each main unit has a
Running Status: `RUNNING`, `STANDBY` or `OUT OF SERVICE`.

```
units_left = units of that equipment that are RUNNING or STANDBY
if equipment_stopped == YES and request is open and units_left <= 1 -> CRITICAL
else if equipment_stopped == YES                                     -> HIGH
else if work_type == CORRECTIVE                                      -> MEDIUM
else                                                                 -> LOW
```

- CRITICAL: no standby left. Fix first.
- HIGH: the third unit is down. Fix it to get the spare back before the next fault.
- When a request with Equipment Stopped = YES is raised, set that unit to OUT OF SERVICE.
  When the Operator confirms back in service, set it back to STANDBY.
- Priority is always calculated, never typed.

## 7. Data

Source file: `data/Work_Flow_Requests.xlsx` (the owner adds it to the repo).

| Sheet       | Use                                                                    |
|-------------|------------------------------------------------------------------------|
| Requests    | 243 requests, 28-Nov-2025 to 27-Nov-2026 (exactly 12 months), 65% Done |
| Equipment   | 30 main units (10 equipment x 3) and their accessories, one row per tag |
| Spare Parts | 22 parts: in store, reserved, on order, minimum stock                  |
| Schema      | Every request column: database field, type, allowed values, defaults   |
| Summary     | Formulas only. Do not import. The app calculates these itself.         |

- Follow the Schema sheet exactly for field names, types and allowed values.
- Priority and Available are formulas in the sheet: calculate them in the app.
- Next service is calculated as last service + service interval. The typed "Next
  Service" column of the Equipment sheet is not used (it does not always follow that
  rule). A unit with no last service has had no service in the 12 months of history.
- Request numbers look like `SR-0405` (SR- and four digits, zero padded). The next new
  number is one above the highest existing number. `SR-0042` is the live demo request and
  sits outside the sequence:
  ignore it when finding the highest number and never reuse it.
- New request defaults: Status Pending, Action By MAINTENANCE, Request Date and
  Last Update today, part fields empty, Remarks "NEW REQUEST - WAITING MAINTENANCE".
- Add an `events` table (request_no, at, role, action, note) and write one row for
  every action. Seed one "raised" event per existing request.
- Dates are shown as dd-Mon-yyyy (26-Nov-2026). All dates and times are Kuwait time
  (Asia/Kuwait), not UTC.
- Provide a seed script and a "Reset demo" control that restores the seed data. The
  control is on the role screen (after the login), asks for a confirmation, and calls `reset_demo()`.

Demo story that must stay true: Export Crude Pump P-204 has four
"PUMP MECHANICAL SEAL LEAK" requests in 12 months (SR-0101, SR-0138, SR-0209, SR-0042), service
every 6 months, spare part S-17. SR-0042 is open: equipment stopped, part READY AT STORE,
Action By STORE, priority HIGH.

## 8. Pages (top menu per role)

| Page          | Content                                                              | Operator | Engineer | Store Keeper |
|---------------|----------------------------------------------------------------------|----------|----------|---------|
| Login         | `/login`: email and password (the shared account), first page    | yes      | yes      | yes     |
| Role screen   | Three role buttons, after the login; "Reset demo data" under them     | yes      | yes      | yes     |
| My work       | Count tiles (tap to filter), search box, request cards, filter by status and priority, **Export to Excel** | yes | yes | yes |
| New request   | Tag, what was seen, work type, equipment stopped                     | yes      | no       | no      |
| Request page  | Status, priority, next step, part status, the request route (a roadmap built from the events: Raised, Accepted, Inspected, Spare part, Repair, Done), history, one action button | yes      | yes      | with part only |
| Equipment     | Units with running status, standby cover, priority, search and filter; open a unit for its timeline (a 12-month strip and every request by month), repeat faults and service dates | yes | yes | no |
| Stock         | In store, reserved, available, on order, minimum; open a part to see the requests holding it and waiting for it; **Export to Excel** | no | view only | yes |
| AI advisor    | Recommendations for this role                                        | yes      | yes      | yes     |

Header on every signed-in page: white, full width, sticky, a thin bottom border and, under
it, a 3px line in the role colour. Left: a small mark and "Work Flow" in navy, then the
menu (muted text, navy on hover; the active item is navy, semibold, with a 2px navy
underline and no filled box). Right: one role button (the role colour dot, the role name
and a small chevron) that opens "Switch role" and "Sign out". Below 768px a menu button
opens the links, then Switch role and Sign out.

Export to Excel (My work and Stock, all roles that can open the page): a secondary
(outlined) button in the toolbar. It exports exactly what is on screen: the selected tile,
Status, Priority and search, and says "Exported 50 requests". It is a real `.xlsx` of two
sheets. My work: sheet `Requests`, file `WorkFlow_Requests_YYYY-MM-DD.xlsx`. Stock: sheet
`Spare Parts`, file `WorkFlow_Spare_Parts_YYYY-MM-DD.xlsx`. Both have a second sheet `Summary`.
- Layout: row 1 the title ("Work Flow - Requests"), row 2 what was exported ("Exported
  01-Dec-2026 12:56 · Engineer · filters: ..."), row 3 empty, header on row 4 (navy, white
  bold, centred, frozen with the titles, filters on), data from row 5. Arial 10, thin light
  borders, light zebra rows, text left, numbers and dates centred, only Work Description wraps.
  Dates are real dates (`dd-mmm-yyyy`, Kuwait). Landscape, one page wide, header row repeats,
  footer "Page X of Y".
- Colour by service type (Equipment Type and Tag No cells): Crude #F3E2CC / #6B4318, Gas
  #FFF3BF / #6B5600, Water #D9EAF9 / #1F4E79, Chemical #E8DDF5 / #4B2E83, Utility #E6E9ED /
  #3D4852, Well #DCEEDD / #2F5D34 (fill / text). Requests: Status and Priority use the chip
  colours of the app (bold), Equipment Stopped "Yes" is bold red, Part Wait over 48 hours is
  bold; sorted by Equipment Type, then Priority (Critical first), then Request Date newest
  first (the screen has no sort of its own). Spare Parts: "Used on" and Equipment Type
  columns (the type of the first equipment in Used on), "Below minimum" light red with bold
  dark red text, "OK" light green, Available 0 in bold red.
- `Summary` sheet: formulas (COUNTIFS, COUNTIF, SUM) on the data sheet, not typed numbers, and
  a legend of the type and status colours. Requests: Equipment Type x Status and Priority,
  with totals. Spare Parts: parts and parts below minimum per Equipment Type, and the totals
  of In store, Reserved and Available.
- The page sends only the numbers it shows and a text of its filters; `/api/export` reads the
  rows on the server under the signed-in session (the Store Keeper's list still holds only
  requests with a spare part) and builds the file.

Count tiles on My work:
- Operator: equipment out of service, waiting my confirmation, my open requests.
- Engineer: with me now, waiting spare part, part at site ready to start.
- Store Keeper: to check, ready to send, on supplier order.

## 9. AI advisor (feature 4)

Principle: the code calculates the numbers, Claude explains and recommends, and every
recommendation lists the request numbers it used. The AI recommends; the person decides.

- One server route calls the Claude API. Look up the current model id in
  https://docs.claude.com — do not guess it. Looked up on 2026-11-28 in the Models
  overview: Claude Opus 5.5, API id `claude-opus-5-5`. The optional `ANTHROPIC_MODEL`
  variable can name another model without a new deploy.
- The unit page has an Analyse button (Operator and Engineer) that gives advice about
  that unit only. Advice is saved per role (and per unit) in `ai_answers`.
- Send only the rows needed plus the calculated numbers. Ask for JSON back.
- Save each answer in the database and show the saved answer first; a button refreshes it.
- If data is not enough for a recommendation, the AI must say so instead of guessing.

Numbers the code calculates per tag / part: times the same job repeated on the same
tag, days between repeats, part wait hours, last and next service and the service
interval, units left, in store vs minimum stock, times requested.

| Role     | Recommendations                                                                 |
|----------|---------------------------------------------------------------------------------|
| Operator | Equipment with no standby; equipment that keeps failing; expected return; change-over caution |
| Engineer | Maintenance plan and service interval (for example 6 months to 4); part failing early; likely cause to check |
| Store Keeper  | Order now and how many; parts below minimum; parts whose shortage caused the longest waits; review part quality |

JSON shape:

```json
{"recommendations": [{"title": "", "priority": "CRITICAL|HIGH|MEDIUM|LOW",
  "action": "", "reason": "", "evidence": ["SR-0101"], "confidence": "high|medium|low"}]}
```

## 10. Design

| Token   | Hex     | Use                                    |
|---------|---------|----------------------------------------|
| Navy    | #1F3864 | Titles, the app name and mark, the active menu item, selected tiles |
| Teal    | #0E7C86 | The one action button per screen       |
| Page    | #F4F6F8 | Background                             |
| Card    | #FFFFFF | Cards                                  |
| Text    | #1B2430 | Main text                              |
| Muted   | #5B6875 | Secondary text                         |
| Border  | #DDE3EA | Lines                                  |
| Operator colour     | #3B5B7A | Role dot, 3px header line, role-screen icon |
| Engineer colour     | #8A6A1F | Role dot, 3px header line, role-screen icon |
| Store Keeper colour | #7A3E5C | Role dot, 3px header line, role-screen icon |

Status chips (background / text): Done #D5E8D4 / #2E7D32, Pending #BDD7EE / #1F4E9A,
In Progress #FCE4B6 / #9A4A0E, Waiting Spare Part #E4D7F5 / #6A3FA0,
Cancelled #F8CBD0 / #A00000.

Priority chips: CRITICAL #C00000 / #FFFFFF, HIGH #F8CBAD / #9C2B00,
MEDIUM #FFF2CC / #5C4400, LOW #E2EFDA / #254016.

Rules: teal only for the action button; red only for alerts. Each role has its quiet
colour above, used only as a small dot, the 3px line under the header and the icon on the
role screen: never on buttons, chips or page backgrounds, and the role is always shown by
name as well. App name in the header: "Work Flow".

## 11. Tech

- Next.js (App Router, TypeScript), Tailwind CSS, PWA manifest
- Supabase (Postgres, realtime, Auth) for data and the sign-in
- Vercel for hosting, auto-deploy from the main branch
- Environment variables: `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Provide `supabase/schema.sql` and a seed script the owner can run.

## 12. Build order

Commit and push at the end of each phase. Tell the owner what to test on the phone.

1. Foundation: project, deploy, database tables, seed data, sign-in with three roles.
   Done when the link opens on a phone and shows the three roles.
2. Requests: My work with count tiles and filters, request page.
   Done when SR-0042 shows the same information from every role.
3. Actions: one action button per step, permissions, stock effects, priority, events.
   Done when the Store Keeper presses "Mark as sent" on one phone and the Operator sees
   it change on another.
4. AI advisor and equipment page.
   Done when P-204 gives different advice per role and names SR-0101, SR-0138, SR-0209, SR-0042.
5. Only if time is left, in this order: Reset demo, New request, Stock page.
6. README, final checks. No new features.

## 13. Demo scenario (must work end to end)

1. Operator opens SR-0042: Export Crude Pump P-204 stopped, part ready at the Store.
2. Store Keeper presses "Mark as sent".
3. Operator sees "PART ON THE WAY TO SITE"; next step is with the Engineer.
4. Engineer opens P-204 and runs the AI analysis: seal leak repeated four times,
   with the request numbers.
5. Store Keeper opens the AI advisor: stock advice for S-17.
