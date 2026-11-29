-- Work Flow - database schema (demo data only, not real plant data)
--
-- How to run: Supabase dashboard > SQL Editor > paste this whole file > Run.
-- Then run supabase/seed.sql the same way. (Sign-in itself is set up in the
-- dashboard under Authentication: see the README.)
--
-- This file can be run again at any time. It DROPS and recreates the Work Flow
-- tables, so run supabase/seed.sql after it to put the demo data back.

drop function if exists public.perform_action(text, text, text, text, date, text);
drop function if exists public.raise_request(text, text, text, text, text);
drop function if exists public.save_ai_answer(text, text, jsonb);
drop view if exists public.requests_with_priority;
drop table if exists public.ai_answers cascade;
drop table if exists public.events cascade;
drop table if exists public.requests cascade;
drop table if exists public.spare_parts cascade;
drop table if exists public.equipment cascade;
drop function if exists public.today();

-- ---------------------------------------------------------------------------
-- Today's date at the facility. Every date in the app is Kuwait time
-- (Asia/Kuwait), not UTC.
-- ---------------------------------------------------------------------------
create function public.today()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Kuwait')::date
$$;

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
  request_no        text primary key check (request_no ~ '^SR-[0-9]{4}$'),
  request_date      date not null default public.today(),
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
  last_update       date not null default public.today(),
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
-- The step a request has reached. One place decides it: the app reads it to
-- show the right action button, and perform_action() checks it before acting.
-- ---------------------------------------------------------------------------
create function public.request_step(r public.requests)
returns text
language sql
immutable
as $$
  select case
    when r.status = 'Done'      then 'done'
    when r.status = 'Cancelled' then 'cancelled'
    when r.status = 'Waiting Spare Part' then
      case r.part_status
        when 'STORE CHECKING'        then 'part_requested'
        when 'NOT IN STOCK'          then 'not_in_stock'
        when 'ORDERED FROM SUPPLIER' then 'ordered'
        when 'READY AT STORE'        then 'ready_at_store'
        when 'ON THE WAY'            then 'sent'
        else 'unknown'
      end
    when r.status = 'In Progress' then
      case
        when r.action_by = 'OPERATIONS'           then 'repair_complete'
        when r.remarks = 'REPAIR IN PROGRESS'     then 'repairing'
        when r.part_status = 'RECEIVED AT SITE'   then 'received_at_site'
        else 'unknown'
      end
    when r.status = 'Pending' then
      case r.remarks
        when 'NEW REQUEST - WAITING MAINTENANCE'            then 'new'
        when 'RECEIVED BY MAINTENANCE - INSPECTION PENDING' then 'accepted'
        when 'INSPECTED - JOB SCHEDULED WITH MAINTENANCE'   then 'inspected'
        else 'unknown'
      end
    else 'unknown'
  end
$$;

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
  end as priority,
  public.request_step(r) as step
from public.requests r
left join (
  select equipment,
         count(*) filter (where running_status in ('RUNNING', 'STANDBY'))::integer as units_left
  from public.equipment
  where running_status is not null
  group by equipment
) u on u.equipment = r.equipment;

-- ---------------------------------------------------------------------------
-- perform_action: the only way a request, the stock or a unit's running
-- status changes. Every action button calls it. It checks that the role owns
-- the action and that the request is at the right step, applies the stock
-- effects, and writes one event row.
--
--   Engineer      accept, inspect (optionally requesting a spare part),
--                 receive_part, start_repair, complete_repair
--   Store Keeper  reserve, not_in_stock, order, delivery_received, send
--   Operator      confirm, cancel (with a reason, before work has started)
-- ---------------------------------------------------------------------------
create function public.perform_action(
  p_request_no    text,
  p_role          text,
  p_action        text,
  p_note          text default null,
  p_expected_date date default null,
  p_part_no       text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r        public.requests%rowtype;
  part     public.spare_parts%rowtype;
  v_step   text;
  v_owner  text;
  v_event  text;
  v_note   text;
  v_since  timestamptz;
  v_today  date := public.today();
  v_moved  text;
begin
  v_owner := case p_action
    when 'accept'            then 'Engineer'
    when 'inspect'           then 'Engineer'
    when 'receive_part'      then 'Engineer'
    when 'start_repair'      then 'Engineer'
    when 'complete_repair'   then 'Engineer'
    when 'reserve'           then 'Store Keeper'
    when 'not_in_stock'      then 'Store Keeper'
    when 'order'             then 'Store Keeper'
    when 'delivery_received' then 'Store Keeper'
    when 'send'              then 'Store Keeper'
    when 'confirm'           then 'Operator'
    when 'cancel'            then 'Operator'
  end;
  if v_owner is null then
    raise exception 'Unknown action.';
  end if;
  if p_role is distinct from v_owner then
    raise exception 'Only the % can do this step.', v_owner;
  end if;

  select * into r from public.requests where request_no = p_request_no for update;
  if not found then
    raise exception 'Request % was not found.', p_request_no;
  end if;
  v_step  := public.request_step(r);
  v_moved := format('Request %s has already moved to another step. Check the request again.', r.request_no);

  if r.spare_part is not null then
    select * into part from public.spare_parts
      where part_no = split_part(r.spare_part, '  ', 1) for update;
  end if;

  case p_action

  -- Engineer ----------------------------------------------------------------
  when 'accept' then
    if v_step <> 'new' then raise exception '%', v_moved; end if;
    r.remarks := 'RECEIVED BY MAINTENANCE - INSPECTION PENDING';
    v_event := 'accepted';

  when 'inspect' then
    if v_step <> 'accepted' then raise exception '%', v_moved; end if;
    if coalesce(trim(p_part_no), '') = '' then
      r.remarks := 'INSPECTED - JOB SCHEDULED WITH MAINTENANCE';
      v_event := 'inspected';
    else
      select * into part from public.spare_parts where part_no = trim(p_part_no);
      if not found then
        raise exception 'Spare part % was not found.', p_part_no;
      end if;
      -- A part is requested, not reserved: only the Store reserves stock.
      r.spare_part  := part.part_no || '  ' || part.part_name;
      r.status      := 'Waiting Spare Part';
      r.action_by   := 'STORE';
      r.part_status := 'STORE CHECKING';
      r.remarks     := 'PART REQUESTED - STORE CHECKING STOCK';
      v_event := 'part requested';
    end if;

  when 'receive_part' then
    if v_step <> 'sent' then raise exception '%', v_moved; end if;
    r.status      := 'In Progress';
    r.part_status := 'RECEIVED AT SITE';
    r.remarks     := 'PART RECEIVED AT SITE - READY TO START';
    v_event := 'part received at site';

  when 'start_repair' then
    if v_step not in ('inspected', 'received_at_site') then raise exception '%', v_moved; end if;
    r.status  := 'In Progress';
    r.remarks := 'REPAIR IN PROGRESS';
    v_event := 'repair started';

  when 'complete_repair' then
    if v_step <> 'repairing' then raise exception '%', v_moved; end if;
    r.action_by := 'OPERATIONS';
    if r.spare_part is not null then
      r.part_status := 'INSTALLED';
    end if;
    r.remarks := 'REPAIR COMPLETED - WAITING OPERATION CONFIRMATION';
    v_event := 'repair completed';

  -- Store Keeper ------------------------------------------------------------
  when 'reserve' then
    if v_step <> 'part_requested' then raise exception '%', v_moved; end if;
    if part.part_no is null then
      raise exception 'The spare part of % is not in the stock list.', r.request_no;
    end if;
    if part.available <= 0 then
      raise exception '% has no available stock to reserve.', part.part_no;
    end if;
    update public.spare_parts set reserved = reserved + 1 where part_no = part.part_no;
    r.part_status     := 'READY AT STORE';
    r.part_wait_hours := coalesce(r.part_wait_hours, 0);
    r.remarks         := 'PART READY AT STORE - WAITING DELIVERY';
    v_event := 'reserved';

  when 'not_in_stock' then
    if v_step <> 'part_requested' then raise exception '%', v_moved; end if;
    if part.available > 0 then
      raise exception '% is available in the store. Reserve it instead.', part.part_no;
    end if;
    r.part_status := 'NOT IN STOCK';
    r.remarks     := 'PART NOT IN STOCK - STORE TO ORDER';
    v_event := 'not in stock';

  when 'order' then
    if v_step <> 'not_in_stock' then raise exception '%', v_moved; end if;
    if p_expected_date is null then
      raise exception 'Enter the expected date.';
    end if;
    if p_expected_date < v_today then
      raise exception 'The expected date cannot be in the past.';
    end if;
    update public.spare_parts set on_order = on_order + 1 where part_no = part.part_no;
    r.part_status   := 'ORDERED FROM SUPPLIER';
    r.expected_date := p_expected_date;
    r.remarks       := 'PART ORDERED FROM SUPPLIER - EXPECTED ' || to_char(p_expected_date, 'DD-Mon');
    v_event := 'ordered from supplier';

  when 'delivery_received' then
    if v_step <> 'ordered' then raise exception '%', v_moved; end if;
    -- The delivered part goes straight to the request it was ordered for.
    update public.spare_parts
       set in_store = in_store + 1,
           reserved = reserved + 1,
           on_order = greatest(on_order - 1, 0)
     where part_no = part.part_no;
    -- Hours the job waited because the part was not in stock.
    select max(at) into v_since from public.events
      where request_no = r.request_no and action = 'not in stock';
    if v_since is not null then
      r.part_wait_hours := round((extract(epoch from now() - v_since) / 3600)::numeric, 1);
    end if;
    r.part_status   := 'READY AT STORE';
    r.expected_date := null;
    r.remarks       := 'PART READY AT STORE - WAITING DELIVERY';
    v_event := 'supplier delivery received';

  when 'send' then
    if v_step <> 'ready_at_store' then raise exception '%', v_moved; end if;
    if part.part_no is null or part.in_store < 1 or part.reserved < 1 then
      raise exception 'There is no reserved % in the store to send.', split_part(r.spare_part, '  ', 1);
    end if;
    update public.spare_parts
       set in_store = in_store - 1,
           reserved = reserved - 1
     where part_no = part.part_no;
    r.part_status := 'ON THE WAY';
    r.action_by   := 'MAINTENANCE';
    r.remarks     := 'PART ON THE WAY TO SITE';
    v_event := 'sent';

  -- Operator ----------------------------------------------------------------
  when 'confirm' then
    if v_step <> 'repair_complete' then raise exception '%', v_moved; end if;
    r.status    := 'Done';
    r.action_by := null;
    r.done_date := v_today;
    r.remarks   := 'WORK COMPLETED AND SYSTEM NORMAL';
    v_event := 'confirmed back in service';

  when 'cancel' then
    if v_step not in ('new', 'accepted', 'inspected') then
      raise exception 'Request % cannot be cancelled after work has started.', r.request_no;
    end if;
    if coalesce(trim(p_note), '') = '' then
      raise exception 'Enter the reason for cancelling.';
    end if;
    r.status    := 'Cancelled';
    r.action_by := null;
    r.remarks   := 'REQUEST CANCELLED BY OPERATION';
    v_event := 'cancelled';
    v_note  := trim(p_note);

  end case;

  update public.requests
     set status          = r.status,
         action_by       = r.action_by,
         spare_part      = r.spare_part,
         part_status     = r.part_status,
         part_wait_hours = r.part_wait_hours,
         expected_date   = r.expected_date,
         done_date       = r.done_date,
         remarks         = r.remarks,
         last_update     = v_today
   where request_no = r.request_no;

  -- The unit goes back to STANDBY when the request that stopped it is closed,
  -- unless another open request still has the same unit stopped.
  if p_action in ('confirm', 'cancel') and r.equipment_stopped = 'YES' then
    if not exists (
      select 1 from public.requests o
       where o.unit = r.unit
         and o.request_no <> r.request_no
         and o.equipment_stopped = 'YES'
         and o.status not in ('Done', 'Cancelled')
    ) then
      update public.equipment
         set running_status = 'STANDBY'
       where tag_no = r.unit and running_status = 'OUT OF SERVICE';
    end if;
  end if;

  insert into public.events (request_no, role, action, note)
  values (r.request_no, p_role, v_event, coalesce(v_note, r.remarks));
end
$$;

-- ---------------------------------------------------------------------------
-- raise_request: the Operator raises a new request. The database generates
-- the number: SR- and four digits, one above the highest existing number. SR-0042 is the live demo
-- request and sits outside the sequence, so it is ignored and never reused.
-- ---------------------------------------------------------------------------
create function public.raise_request(
  p_role              text,
  p_tag_no            text,
  p_work_description  text,
  p_work_type         text default 'CORRECTIVE',
  p_equipment_stopped text default 'NO'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  tag     public.equipment%rowtype;
  v_seen  text;
  v_next  integer;
  v_no    text;
begin
  if p_role is distinct from 'Operator' then
    raise exception 'Only the Operator can raise a request.';
  end if;

  select * into tag from public.equipment where tag_no = upper(trim(coalesce(p_tag_no, '')));
  if not found then
    raise exception 'Choose a tag from the equipment list.';
  end if;

  -- Short, capital letters: what was seen.
  v_seen := upper(regexp_replace(trim(coalesce(p_work_description, '')), '\s+', ' ', 'g'));
  if v_seen = '' then
    raise exception 'Enter what was seen.';
  end if;
  if length(v_seen) > 120 then
    raise exception 'Keep what was seen under 120 characters.';
  end if;
  if p_work_type is null or p_work_type not in ('CORRECTIVE', 'PREVENTIVE', 'INSPECTION') then
    raise exception 'Choose the work type.';
  end if;
  if p_equipment_stopped is null or p_equipment_stopped not in ('YES', 'NO') then
    raise exception 'Choose whether the equipment is stopped.';
  end if;

  -- One request number at a time, even when two phones save together.
  perform pg_advisory_xact_lock(hashtext('work_flow.request_no'));
  select coalesce(max(substring(request_no from 4)::integer), 0) + 1
    into v_next
    from public.requests
   where request_no <> 'SR-0042';
  if v_next = 42 then
    v_next := 43;
  end if;
  v_no := 'SR-' || lpad(v_next::text, 4, '0');

  insert into public.requests (
    request_no, request_date, work_description, equipment_type, equipment, unit, tag_no,
    work_type, status, action_by, equipment_stopped, last_update, remarks
  ) values (
    v_no, public.today(), v_seen, tag.equipment_type, tag.equipment, tag.unit, tag.tag_no,
    p_work_type, 'Pending', 'MAINTENANCE', p_equipment_stopped, public.today(),
    'NEW REQUEST - WAITING MAINTENANCE'
  );

  -- A stopped unit is out of service until the Operator confirms it is back.
  -- Priority is calculated from the units left, so it updates by itself.
  if p_equipment_stopped = 'YES' then
    update public.equipment set running_status = 'OUT OF SERVICE' where tag_no = tag.unit;
  end if;

  insert into public.events (request_no, role, action, note)
  values (v_no, 'Operator', 'raised', 'NEW REQUEST - WAITING MAINTENANCE');

  return v_no;
end
$$;

-- ---------------------------------------------------------------------------
-- save_ai_answer: the AI advisor keeps each answer here, for a role and, for
-- the unit page, a unit (p_tag_no). The newest answer is shown first. Only the
-- five newest answers of each role and unit are kept.
-- ---------------------------------------------------------------------------
create function public.save_ai_answer(
  p_role   text,
  p_tag_no text,
  p_answer jsonb
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  if p_role is null or p_role not in ('Operator', 'Engineer', 'Store Keeper') then
    raise exception 'Unknown role.';
  end if;
  if p_tag_no is not null
     and not exists (select 1 from public.equipment where tag_no = p_tag_no and tag_no = unit) then
    raise exception 'Unknown unit.';
  end if;
  if jsonb_typeof(p_answer) is distinct from 'object'
     or jsonb_typeof(p_answer -> 'recommendations') is distinct from 'array' then
    raise exception 'The advice is not in the expected shape.';
  end if;
  if jsonb_array_length(p_answer -> 'recommendations') > 12 or pg_column_size(p_answer) > 40000 then
    raise exception 'The advice is too long to save.';
  end if;

  insert into public.ai_answers (role, tag_no, answer)
  values (p_role, p_tag_no, p_answer)
  returning id into v_id;

  delete from public.ai_answers a
   where a.role = p_role
     and a.tag_no is not distinct from p_tag_no
     and a.id not in (
       select k.id from public.ai_answers k
        where k.role = p_role and k.tag_no is not distinct from p_tag_no
        order by k.created_at desc, k.id desc
        limit 5
     );

  return v_id;
end
$$;

-- ---------------------------------------------------------------------------
-- Row level security.
-- The site needs a sign-in (Supabase Auth, email and password, one shared
-- account made by the owner). Everything below is for the "authenticated" role
-- only, so the public anon key alone reads nothing and calls nothing.
-- Nothing is writable directly: the only write paths are raise_request(),
-- perform_action(), save_ai_answer() above and reset_demo() (in seed.sql),
-- which check what they are given before they write.
-- ---------------------------------------------------------------------------
alter table public.equipment   enable row level security;
alter table public.spare_parts enable row level security;
alter table public.requests    enable row level security;
alter table public.events      enable row level security;
alter table public.ai_answers  enable row level security;

create policy "Signed-in users can read equipment"
  on public.equipment for select to authenticated using (true);
create policy "Signed-in users can read spare parts"
  on public.spare_parts for select to authenticated using (true);
create policy "Signed-in users can read requests"
  on public.requests for select to authenticated using (true);
create policy "Signed-in users can read events"
  on public.events for select to authenticated using (true);
create policy "Signed-in users can read saved AI answers"
  on public.ai_answers for select to authenticated using (true);

-- Table grants. The project grants full API access to new tables automatically,
-- so take it all back, then give SELECT to the signed-in role only.
revoke all on public.equipment, public.spare_parts, public.requests,
              public.events, public.ai_answers, public.requests_with_priority
  from public, anon, authenticated;
grant select on public.equipment, public.spare_parts, public.requests,
                public.events, public.ai_answers, public.requests_with_priority
  to authenticated;

-- Function grants. A new function is executable by everyone (and by anon, through
-- the project's default grants) until it is revoked, so revoke first, then grant
-- to the signed-in role only.
revoke all on function public.perform_action(text, text, text, text, date, text)
  from public, anon, authenticated;
grant execute on function public.perform_action(text, text, text, text, date, text) to authenticated;

revoke all on function public.save_ai_answer(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_ai_answer(text, text, jsonb) to authenticated;

revoke all on function public.raise_request(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.raise_request(text, text, text, text, text) to authenticated;

-- The helpers the view uses (the view runs as the person who reads it).
revoke all on function public.today() from public, anon, authenticated;
grant execute on function public.today() to authenticated;
revoke all on function public.request_step(public.requests) from public, anon, authenticated;
grant execute on function public.request_step(public.requests) to authenticated;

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
