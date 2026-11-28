-- Work Flow - database schema (demo data only, not real plant data)
--
-- How to run: Supabase dashboard > SQL Editor > paste this whole file > Run.
-- Then run supabase/seed.sql the same way.
--
-- This file can be run again at any time. It DROPS and recreates the Work Flow
-- tables, so run supabase/seed.sql after it to put the demo data back.

drop view if exists public.requests_with_priority;
drop table if exists public.ai_answers cascade;
drop table if exists public.events cascade;
drop table if exists public.requests cascade;
drop table if exists public.spare_parts cascade;
drop table if exists public.equipment cascade;

-- ---------------------------------------------------------------------------
-- Equipment: one row per tag. Main units have a running status; accessories
-- (valves, gauges, transmitters) point to their main unit.
-- ---------------------------------------------------------------------------
create table public.equipment (
  tag_no               text primary key,
  description          text not null,
  main_equipment       text not null,
  equipment            text not null,   -- one of the 10 equipment names
  unit                 text not null references public.equipment (tag_no),
  equipment_type       text not null
    check (equipment_type in ('CRUDE', 'GAS', 'WATER', 'WELL', 'CHEMICAL', 'UTILITY')),
  running_status       text
    check (running_status in ('RUNNING', 'STANDBY', 'OUT OF SERVICE')),
  service_every_months integer,
  last_service         date,
  next_service         date,
  -- only main units carry a running status
  check ((running_status is not null) = (tag_no = unit))
);

create index equipment_equipment_idx on public.equipment (equipment);
create index equipment_unit_idx on public.equipment (unit);

-- ---------------------------------------------------------------------------
-- Spare parts. Available is always calculated: in store - reserved.
-- ---------------------------------------------------------------------------
create table public.spare_parts (
  part_no       text primary key,
  part_name     text not null,
  used_on       text,
  in_store      integer not null default 0 check (in_store >= 0),
  reserved      integer not null default 0 check (reserved >= 0),
  available     integer generated always as (in_store - reserved) stored,
  on_order      integer not null default 0 check (on_order >= 0),
  minimum_stock integer not null default 0 check (minimum_stock >= 0),
  check (reserved <= in_store)
);

-- ---------------------------------------------------------------------------
-- Requests. Field names, types and allowed values follow the Schema sheet of
-- data/Work_Flow_Requests.xlsx. Priority is not stored: see the view below.
-- ---------------------------------------------------------------------------
create table public.requests (
  request_no        text primary key check (request_no ~ '^R-[0-9]+$'),
  request_date      date not null default current_date,
  work_description  text not null,
  equipment_type    text not null
    check (equipment_type in ('CRUDE', 'GAS', 'WATER', 'WELL', 'CHEMICAL', 'UTILITY')),
  equipment         text not null,
  unit              text not null references public.equipment (tag_no),
  tag_no            text not null references public.equipment (tag_no),
  work_type         text not null default 'CORRECTIVE'
    check (work_type in ('CORRECTIVE', 'PREVENTIVE', 'INSPECTION')),
  status            text not null default 'Pending'
    check (status in ('Pending', 'In Progress', 'Waiting Spare Part', 'Done', 'Cancelled')),
  action_by         text default 'MAINTENANCE'
    check (action_by in ('OPERATIONS', 'MAINTENANCE', 'STORE')),
  equipment_stopped text not null check (equipment_stopped in ('YES', 'NO')),
  spare_part        text,   -- part no, two spaces, part name
  part_status       text
    check (part_status in ('STORE CHECKING', 'READY AT STORE', 'NOT IN STOCK',
                           'ORDERED FROM SUPPLIER', 'ON THE WAY', 'RECEIVED AT SITE',
                           'INSTALLED')),
  part_wait_hours   numeric,
  expected_date     date,   -- supplier order: expected delivery date
  last_update       date not null default current_date,
  done_date         date,
  remarks           text not null default 'NEW REQUEST - WAITING MAINTENANCE',
  -- an open request always has an owner, a closed one has none
  check ((status in ('Done', 'Cancelled')) = (action_by is null)),
  check ((status = 'Done') = (done_date is not null)),
  check (part_status is null or spare_part is not null)
);

create index requests_tag_no_idx on public.requests (tag_no);
create index requests_unit_idx on public.requests (unit);
create index requests_status_idx on public.requests (status);
create index requests_action_by_idx on public.requests (action_by);

-- ---------------------------------------------------------------------------
-- Events: one row for every action taken on a request.
-- ---------------------------------------------------------------------------
create table public.events (
  id         bigint generated always as identity primary key,
  request_no text not null references public.requests (request_no) on delete cascade,
  at         timestamptz not null default now(),
  role       text not null check (role in ('Operator', 'Engineer', 'Store Keeper')),
  action     text not null,
  note       text
);

create index events_request_no_idx on public.events (request_no, at);

-- ---------------------------------------------------------------------------
-- Saved AI advisor answers (used from Phase 4).
-- ---------------------------------------------------------------------------
create table public.ai_answers (
  id         bigint generated always as identity primary key,
  role       text not null check (role in ('Operator', 'Engineer', 'Store Keeper')),
  tag_no     text references public.equipment (tag_no),
  answer     jsonb not null,
  created_at timestamptz not null default now()
);

create index ai_answers_lookup_idx on public.ai_answers (role, tag_no, created_at desc);

-- ---------------------------------------------------------------------------
-- Priority is always calculated, never typed.
--   units_left = units of that equipment that are RUNNING or STANDBY
-- ---------------------------------------------------------------------------
create view public.requests_with_priority
with (security_invoker = true) as
select
  r.*,
  coalesce(u.units_left, 0) as units_left,
  case
    when r.equipment_stopped = 'YES'
         and r.status not in ('Done', 'Cancelled')
         and coalesce(u.units_left, 0) <= 1 then 'CRITICAL'
    when r.equipment_stopped = 'YES'      then 'HIGH'
    when r.work_type = 'CORRECTIVE'       then 'MEDIUM'
    else 'LOW'
  end as priority
from public.requests r
left join (
  select equipment,
         count(*) filter (where running_status in ('RUNNING', 'STANDBY'))::integer as units_left
  from public.equipment
  where running_status is not null
  group by equipment
) u on u.equipment = r.equipment;

-- ---------------------------------------------------------------------------
-- Row level security.
-- The app signs in with role buttons (no passwords), so every visitor is the
-- "anon" database role. Phase 1 only reads: every table is readable and
-- nothing is writable from the browser. Each write (the action buttons) is
-- added in Phase 3 as a database function that checks the role and the step.
-- ---------------------------------------------------------------------------
alter table public.equipment   enable row level security;
alter table public.spare_parts enable row level security;
alter table public.requests    enable row level security;
alter table public.events      enable row level security;
alter table public.ai_answers  enable row level security;

create policy "Everyone can read equipment"
  on public.equipment for select to anon, authenticated using (true);
create policy "Everyone can read spare parts"
  on public.spare_parts for select to anon, authenticated using (true);
create policy "Everyone can read requests"
  on public.requests for select to anon, authenticated using (true);
create policy "Everyone can read events"
  on public.events for select to anon, authenticated using (true);
create policy "Everyone can read saved AI answers"
  on public.ai_answers for select to anon, authenticated using (true);

-- Read-only grants. The project grants full API access to new tables
-- automatically, so take that back and leave only SELECT.
revoke all on public.equipment, public.spare_parts, public.requests,
              public.events, public.ai_answers, public.requests_with_priority
  from anon, authenticated;
grant select on public.equipment, public.spare_parts, public.requests,
                public.events, public.ai_answers, public.requests_with_priority
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: one phone sees the change another phone made.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime
      add table public.requests, public.spare_parts, public.equipment, public.events;
  end if;
end
$$;
