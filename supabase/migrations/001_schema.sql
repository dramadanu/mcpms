-- =====================================================================
-- MCPMS - Schema, business rules, RLS, storage policies
-- Jalankan di Supabase: SQL Editor -> New query -> paste -> Run
-- =====================================================================

-- ---------- 1. TABEL MASTER ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.responsibility_groups (
  id uuid primary key default gen_random_uuid(),
  group_name text not null unique,
  group_code text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_name text not null check (role_name in ('admin','process_engineer','group_leader','team_leader','member')),
  group_id uuid references public.responsibility_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role_name, group_id)
);

create table public.production_lines (
  id uuid primary key default gen_random_uuid(),
  line_name text not null unique,
  line_code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.models (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  model_code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Model apa saja yang boleh jalan di line tertentu (tambahan dari spec)
create table public.line_models (
  production_line_id uuid not null references public.production_lines(id) on delete cascade,
  model_id uuid not null references public.models(id) on delete cascade,
  primary key (production_line_id, model_id)
);

-- ---------- 2. TABEL TRANSAKSI ----------
create table public.changeovers (
  id uuid primary key default gen_random_uuid(),
  production_line_id uuid not null references public.production_lines(id),
  model_id uuid not null references public.models(id),
  current_model_id uuid references public.models(id),
  planned_production_quantity numeric(12,3),
  planned_start_at timestamptz,
  preparation_deadline timestamptz,
  status text not null default 'PREPARING'
    check (status in ('PREPARING','ATTENTION_REQUIRED','PENDING_APPROVAL','COMPLETED')),
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.changeovers (production_line_id, created_at desc);

create table public.changeover_materials (
  id uuid primary key default gen_random_uuid(),
  changeover_id uuid not null references public.changeovers(id) on delete cascade,
  material_name text not null check (length(trim(material_name)) > 0),
  planning_quantity numeric(12,3) not null check (planning_quantity >= 0),
  unit text not null check (length(trim(unit)) > 0),
  responsibility_group_id uuid not null references public.responsibility_groups(id),
  photo_required boolean not null default true,
  sort_order int not null default 0,
  created_by uuid default auth.uid() references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.changeover_materials (changeover_id, responsibility_group_id);

-- id dibuat di client (UUID) supaya sinkronisasi offline idempotent
create table public.material_checks (
  id uuid primary key default gen_random_uuid(),
  changeover_material_id uuid not null unique references public.changeover_materials(id) on delete cascade,
  actual_quantity numeric(12,3) check (actual_quantity >= 0),
  material_status text not null default 'NOT_CHECKED'
    check (material_status in ('NOT_CHECKED','INCOMPLETE','SHORTAGE','OVER_QUANTITY','CHECKED','REJECTED')),
  remarks text,
  checked_by uuid references public.profiles(id),
  checked_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.material_evidence (
  id uuid primary key default gen_random_uuid(),
  material_check_id uuid not null references public.material_checks(id) on delete cascade,
  storage_path text not null unique,
  original_file_name text,
  mime_type text not null check (mime_type like 'image/%'),
  file_size int check (file_size <= 10485760),
  uploaded_by uuid default auth.uid() references public.profiles(id),
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.material_evidence (material_check_id);

create table public.group_checksheet_submissions (
  id uuid primary key default gen_random_uuid(),
  changeover_id uuid not null references public.changeovers(id) on delete cascade,
  responsibility_group_id uuid not null references public.responsibility_groups(id),
  status text not null default 'DRAFT'
    check (status in ('DRAFT','IN_PROGRESS','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')),
  revision int not null default 1,
  submitted_by uuid references public.profiles(id),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (changeover_id, responsibility_group_id)
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.group_checksheet_submissions(id) on delete cascade,
  revision int not null,
  approver_id uuid not null default auth.uid() references public.profiles(id),
  approver_role text not null check (approver_role in ('process_engineer','leader')),
  decision text not null check (decision in ('APPROVED','REJECTED')),
  comments text,
  decided_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (submission_id, revision, approver_id),
  check (decision <> 'REJECTED' or length(trim(coalesce(comments,''))) > 0)
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  old_value jsonb,
  new_value jsonb,
  description text,
  created_at timestamptz not null default now()
);
create index on public.activity_logs (entity_type, entity_id, created_at desc);

-- ---------- 3. FUNGSI BANTU (dipakai RLS) ----------
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.is_active)
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (select 1 from user_roles where user_id = auth.uid() and role_name = r)
$$;

create or replace function public.is_admin() returns boolean language sql stable as $$ select public.has_role('admin') $$;
create or replace function public.is_pe() returns boolean language sql stable as $$ select public.has_role('process_engineer') $$;
create or replace function public.can_manage() returns boolean language sql stable as $$ select public.is_admin() or public.is_pe() $$;

create or replace function public.in_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (select 1 from user_roles where user_id = auth.uid() and group_id = g)
$$;

-- Reviewer: Process Engineer, atau Group/Team Leader pada group tsb
create or replace function public.can_review(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and (
    exists (select 1 from user_roles where user_id = auth.uid() and role_name = 'process_engineer')
    or exists (select 1 from user_roles where user_id = auth.uid() and group_id = g and role_name in ('group_leader','team_leader'))
  )
$$;

create or replace function public.material_group(mid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select responsibility_group_id from changeover_materials where id = mid
$$;

create or replace function public.check_group(cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select cm.responsibility_group_id from material_checks mc join changeover_materials cm on cm.id = mc.changeover_material_id where mc.id = cid
$$;

create or replace function public.sub_locked(p_changeover uuid, p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_checksheet_submissions
    where changeover_id = p_changeover and responsibility_group_id = p_group
      and status in ('SUBMITTED','UNDER_REVIEW','APPROVED'))
$$;

create or replace function public.internal_on() returns boolean language sql stable as $$
  select coalesce(current_setting('mcpms.internal', true), 'off') = 'on'
$$;

-- ---------- 4. RUMUS STATUS MATERIAL (sumber kebenaran ada di database) ----------
create or replace function public.calc_material_status(plan numeric, actual numeric, photo_required boolean, photos int)
returns text language sql immutable as $$
  select case
    when actual is null then 'NOT_CHECKED'
    when actual < plan then 'SHORTAGE'
    when photo_required and photos = 0 then 'INCOMPLETE'
    when actual > plan then 'OVER_QUANTITY'
    else 'CHECKED'
  end
$$;

-- ---------- 5. STATUS CHANGEOVER ----------
create or replace function public.refresh_changeover_status(p_changeover uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_total int; v_short int; v_pending int;
  v_groups int; v_approved int; v_submitted int; v_rejected int;
  v_new text; v_prev text;
begin
  select count(*) into v_total from changeover_materials where changeover_id = p_changeover;

  select count(*) into v_short from material_checks mc join changeover_materials cm on cm.id = mc.changeover_material_id
   where cm.changeover_id = p_changeover and mc.material_status = 'SHORTAGE';

  select count(*) into v_pending from changeover_materials cm left join material_checks mc on mc.changeover_material_id = cm.id
   where cm.changeover_id = p_changeover and (mc.id is null or mc.material_status in ('NOT_CHECKED','INCOMPLETE'));

  select count(*), count(*) filter (where s.status = 'APPROVED'),
         count(*) filter (where s.status in ('SUBMITTED','UNDER_REVIEW','APPROVED')),
         count(*) filter (where s.status = 'REJECTED')
    into v_groups, v_approved, v_submitted, v_rejected
    from (select distinct responsibility_group_id g from changeover_materials where changeover_id = p_changeover) x
    left join group_checksheet_submissions s on s.changeover_id = p_changeover and s.responsibility_group_id = x.g;

  v_new := case
    when v_total = 0 then 'PREPARING'
    when v_groups = v_approved and v_short = 0 and v_pending = 0 then 'COMPLETED'
    when v_short > 0 or v_rejected > 0 then 'ATTENTION_REQUIRED'
    when v_groups = v_submitted then 'PENDING_APPROVAL'
    else 'PREPARING' end;

  v_prev := coalesce(current_setting('mcpms.internal', true), 'off');
  perform set_config('mcpms.internal', 'on', true);
  update changeovers set status = v_new where id = p_changeover and status is distinct from v_new;
  perform set_config('mcpms.internal', v_prev, true);
end $$;

-- ---------- 6. TRIGGER ----------
create or replace function public.trg_set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger t_upd_profiles before update on profiles for each row execute function trg_set_updated_at();
create trigger t_upd_models before update on models for each row execute function trg_set_updated_at();
create trigger t_upd_changeovers before update on changeovers for each row execute function trg_set_updated_at();
create trigger t_upd_materials before update on changeover_materials for each row execute function trg_set_updated_at();
create trigger t_upd_checks before update on material_checks for each row execute function trg_set_updated_at();
create trigger t_upd_subs before update on group_checksheet_submissions for each row execute function trg_set_updated_at();

-- Profil otomatis saat user dibuat di Supabase Auth
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Status changeover tidak boleh diubah langsung oleh user
create or replace function public.trg_changeover_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.status := 'PREPARING';
  elsif new.status is distinct from old.status and not public.internal_on() then
    raise exception 'Status changeover dihitung otomatis dan tidak boleh diubah langsung';
  end if;
  return new;
end $$;
create trigger t_changeover_guard before insert or update on changeovers for each row execute function trg_changeover_guard();

-- Material (planning): isi updated_by, blokir bila changeover sudah COMPLETED
create or replace function public.trg_materials_bi() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_cid uuid; v_status text;
begin
  v_cid := case when tg_op = 'DELETE' then old.changeover_id else new.changeover_id end;
  select status into v_status from changeovers where id = v_cid;
  if v_status = 'COMPLETED' then raise exception 'Changeover sudah COMPLETED, material tidak bisa diubah'; end if;
  if tg_op <> 'DELETE' then new.updated_by := auth.uid(); return new; end if;
  return old;
end $$;
create trigger t_materials_bi before insert or update or delete on changeover_materials for each row execute function trg_materials_bi();

create or replace function public.trg_materials_ai() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prev text;
begin
  if tg_op = 'DELETE' then
    perform refresh_changeover_status(old.changeover_id);
    return old;
  end if;
  insert into group_checksheet_submissions (changeover_id, responsibility_group_id)
  values (new.changeover_id, new.responsibility_group_id) on conflict do nothing;

  if tg_op = 'INSERT' then
    -- material baru pada group yang sudah submit -> kembali IN_PROGRESS
    update group_checksheet_submissions set status = 'IN_PROGRESS'
     where changeover_id = new.changeover_id and responsibility_group_id = new.responsibility_group_id
       and status in ('SUBMITTED','UNDER_REVIEW','APPROVED');
  else
    -- planning/foto-required berubah -> hitung ulang status check (lewati kunci)
    if new.planning_quantity is distinct from old.planning_quantity or new.photo_required is distinct from old.photo_required then
      v_prev := coalesce(current_setting('mcpms.internal', true), 'off');
      perform set_config('mcpms.internal', 'on', true);
      update material_checks set updated_at = now() where changeover_material_id = new.id;
      perform set_config('mcpms.internal', v_prev, true);
    end if;
  end if;
  perform refresh_changeover_status(new.changeover_id);
  return new;
end $$;
create trigger t_materials_ai after insert or update or delete on changeover_materials for each row execute function trg_materials_ai();

-- Material check: kunci bila sudah submit, hitung status otomatis
create or replace function public.trg_checks_bi() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record; v_photos int;
begin
  select * into m from changeover_materials where id = new.changeover_material_id;
  if not found then raise exception 'Material tidak ditemukan'; end if;
  if not public.internal_on() and public.sub_locked(m.changeover_id, m.responsibility_group_id) then
    raise exception 'Checksheet sudah disubmit/diapprove, tidak bisa diubah';
  end if;
  if tg_op = 'INSERT' or new.actual_quantity is distinct from old.actual_quantity then
    new.checked_by := auth.uid();
    new.checked_at := now();
  end if;
  select count(*) into v_photos from material_evidence where material_check_id = new.id;
  new.material_status := public.calc_material_status(m.planning_quantity, new.actual_quantity, m.photo_required, v_photos);
  return new;
end $$;
create trigger t_checks_bi before insert or update on material_checks for each row execute function trg_checks_bi();

create or replace function public.trg_checks_ai() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from changeover_materials where id = new.changeover_material_id;
  update group_checksheet_submissions set status = 'IN_PROGRESS'
   where changeover_id = m.changeover_id and responsibility_group_id = m.responsibility_group_id and status = 'DRAFT';
  perform refresh_changeover_status(m.changeover_id);
  return new;
end $$;
create trigger t_checks_ai after insert or update on material_checks for each row execute function trg_checks_ai();

-- Evidence: blokir bila terkunci; hitung ulang status check
create or replace function public.trg_evidence_bi() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select cm.* into m from material_checks mc join changeover_materials cm on cm.id = mc.changeover_material_id where mc.id = new.material_check_id;
  if public.sub_locked(m.changeover_id, m.responsibility_group_id) then
    raise exception 'Checksheet sudah disubmit/diapprove, foto tidak bisa ditambah';
  end if;
  return new;
end $$;
create trigger t_evidence_bi before insert on material_evidence for each row execute function trg_evidence_bi();

create or replace function public.trg_evidence_ai() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update material_checks set updated_at = now() where id = coalesce(new.material_check_id, old.material_check_id);
  return null;
end $$;
create trigger t_evidence_ai after insert on material_evidence for each row execute function trg_evidence_ai();

create or replace function public.trg_subs_ai() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform refresh_changeover_status(new.changeover_id);
  return null;
end $$;
create trigger t_subs_ai after insert or update on group_checksheet_submissions for each row execute function trg_subs_ai();

-- Audit log generik
create or replace function public.trg_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.id else new.id end;
  insert into activity_logs (user_id, entity_type, entity_id, action, old_value, new_value, description)
  values (auth.uid(), tg_table_name, v_id, tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          tg_table_name || ' ' || tg_op);
  return null;
end $$;
create trigger t_log_changeovers after insert or update on changeovers for each row execute function trg_log();
create trigger t_log_materials after insert or update or delete on changeover_materials for each row execute function trg_log();
create trigger t_log_checks after insert or update on material_checks for each row execute function trg_log();
create trigger t_log_evidence after insert on material_evidence for each row execute function trg_log();
create trigger t_log_subs after insert or update on group_checksheet_submissions for each row execute function trg_log();
create trigger t_log_approvals after insert on approvals for each row execute function trg_log();

-- ---------- 7. RPC: SUBMIT & REVIEW ----------
create or replace function public.submit_checksheet(p_changeover uuid, p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sub record; v_bad int; v_nophoto int; v_prev text;
begin
  if not public.in_group(p_group) then raise exception 'Anda tidak berwenang untuk group ini'; end if;
  select * into sub from group_checksheet_submissions
   where changeover_id = p_changeover and responsibility_group_id = p_group for update;
  if not found then raise exception 'Checksheet tidak ditemukan'; end if;
  if sub.status not in ('DRAFT','IN_PROGRESS','REJECTED') then raise exception 'Checksheet sudah disubmit (status %)', sub.status; end if;

  select count(*) into v_bad from changeover_materials cm left join material_checks mc on mc.changeover_material_id = cm.id
   where cm.changeover_id = p_changeover and cm.responsibility_group_id = p_group
     and (mc.id is null or mc.material_status in ('NOT_CHECKED','INCOMPLETE'));
  if v_bad > 0 then raise exception 'Masih ada % material yang belum lengkap (qty/foto)', v_bad; end if;

  select count(*) into v_nophoto from changeover_materials cm join material_checks mc on mc.changeover_material_id = cm.id
   where cm.changeover_id = p_changeover and cm.responsibility_group_id = p_group and cm.photo_required
     and not exists (select 1 from material_evidence e where e.material_check_id = mc.id);
  if v_nophoto > 0 then raise exception 'Ada % material tanpa foto bukti', v_nophoto; end if;

  v_prev := coalesce(current_setting('mcpms.internal', true), 'off');
  perform set_config('mcpms.internal', 'on', true);
  update material_checks mc set submitted_at = now() from changeover_materials cm
   where cm.id = mc.changeover_material_id and cm.changeover_id = p_changeover and cm.responsibility_group_id = p_group;
  perform set_config('mcpms.internal', v_prev, true);

  update group_checksheet_submissions
     set status = 'SUBMITTED', submitted_by = auth.uid(), submitted_at = now(),
         revision = case when sub.status = 'REJECTED' then revision + 1 else revision end
   where id = sub.id;
end $$;

create or replace function public.review_checksheet(p_submission uuid, p_decision text, p_comments text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sub record; v_role text; v_bad int; v_pe boolean; v_leader boolean; v_new text;
begin
  select * into sub from group_checksheet_submissions where id = p_submission for update;
  if not found then raise exception 'Checksheet tidak ditemukan'; end if;
  if not public.can_review(sub.responsibility_group_id) then raise exception 'Anda tidak berwenang me-review group ini'; end if;
  if sub.status not in ('SUBMITTED','UNDER_REVIEW') then raise exception 'Checksheet tidak dalam status review (status %)', sub.status; end if;
  if sub.submitted_by = auth.uid() then raise exception 'Anda tidak boleh me-review checksheet yang Anda submit sendiri'; end if;
  if p_decision not in ('APPROVED','REJECTED') then raise exception 'Keputusan tidak valid'; end if;
  if p_decision = 'REJECTED' and length(trim(coalesce(p_comments, ''))) = 0 then raise exception 'Alasan penolakan wajib diisi'; end if;

  if p_decision = 'APPROVED' then
    select count(*) into v_bad from changeover_materials cm left join material_checks mc on mc.changeover_material_id = cm.id
     where cm.changeover_id = sub.changeover_id and cm.responsibility_group_id = sub.responsibility_group_id
       and (mc.id is null or mc.material_status in ('SHORTAGE','NOT_CHECKED','INCOMPLETE'));
    if v_bad > 0 then raise exception 'Tidak bisa approve: ada % material shortage/belum lengkap', v_bad; end if;
  end if;

  v_role := case when public.is_pe() then 'process_engineer' else 'leader' end;
  begin
    insert into approvals (submission_id, revision, approver_id, approver_role, decision, comments)
    values (sub.id, sub.revision, auth.uid(), v_role, p_decision, p_comments);
  exception when unique_violation then
    raise exception 'Anda sudah memberi keputusan untuk revisi ini';
  end;

  if p_decision = 'REJECTED' then v_new := 'REJECTED';
  else
    select bool_or(approver_role = 'process_engineer'), bool_or(approver_role = 'leader') into v_pe, v_leader
      from approvals where submission_id = sub.id and revision = sub.revision and decision = 'APPROVED';
    v_new := case when coalesce(v_pe, false) and coalesce(v_leader, false) then 'APPROVED' else 'UNDER_REVIEW' end;
  end if;
  update group_checksheet_submissions set status = v_new where id = sub.id;
end $$;

revoke execute on function public.submit_checksheet(uuid, uuid) from public, anon;
revoke execute on function public.review_checksheet(uuid, text, text) from public, anon;
grant execute on function public.submit_checksheet(uuid, uuid) to authenticated;
grant execute on function public.review_checksheet(uuid, text, text) to authenticated;

-- ---------- 8. ROW LEVEL SECURITY ----------
alter table profiles enable row level security;
alter table responsibility_groups enable row level security;
alter table user_roles enable row level security;
alter table production_lines enable row level security;
alter table models enable row level security;
alter table line_models enable row level security;
alter table changeovers enable row level security;
alter table changeover_materials enable row level security;
alter table material_checks enable row level security;
alter table material_evidence enable row level security;
alter table group_checksheet_submissions enable row level security;
alter table approvals enable row level security;
alter table activity_logs enable row level security;

-- Baca: semua user aktif. Tulis: lihat per tabel.
create policy profiles_read on profiles for select to authenticated using (public.is_active_user());
create policy profiles_admin on profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy roles_read on user_roles for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy roles_admin on user_roles for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy groups_read on responsibility_groups for select to authenticated using (public.is_active_user());
create policy groups_admin on responsibility_groups for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy lines_read on production_lines for select to authenticated using (public.is_active_user());
create policy lines_admin on production_lines for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy models_read on models for select to authenticated using (public.is_active_user());
create policy models_admin on models for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy linemodels_read on line_models for select to authenticated using (public.is_active_user());
create policy linemodels_admin on line_models for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy co_read on changeovers for select to authenticated using (public.is_active_user());
create policy co_insert on changeovers for insert to authenticated with check (public.can_manage());
create policy co_update on changeovers for update to authenticated using (public.can_manage()) with check (public.can_manage());

create policy mat_read on changeover_materials for select to authenticated using (public.is_active_user());
create policy mat_insert on changeover_materials for insert to authenticated with check (public.can_manage());
create policy mat_update on changeover_materials for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy mat_delete on changeover_materials for delete to authenticated using (public.can_manage());

create policy chk_read on material_checks for select to authenticated using (public.is_active_user());
create policy chk_insert on material_checks for insert to authenticated with check (public.in_group(public.material_group(changeover_material_id)));
create policy chk_update on material_checks for update to authenticated
  using (public.in_group(public.material_group(changeover_material_id)))
  with check (public.in_group(public.material_group(changeover_material_id)));

create policy ev_read on material_evidence for select to authenticated using (public.is_active_user());
create policy ev_insert on material_evidence for insert to authenticated with check (public.in_group(public.check_group(material_check_id)));

-- Submission & approval hanya lewat trigger/RPC (tidak ada policy tulis)
create policy sub_read on group_checksheet_submissions for select to authenticated using (public.is_active_user());
create policy appr_read on approvals for select to authenticated using (public.is_active_user());
create policy log_read on activity_logs for select to authenticated using (public.is_active_user());

-- ---------- 9. STORAGE (bucket privat untuk foto bukti) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mcpms-evidence', 'mcpms-evidence', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'mcpms-evidence' and public.is_active_user());
create policy evidence_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'mcpms-evidence'
    and (storage.foldername(name))[1] = 'changeovers'
    and public.in_group(((storage.foldername(name))[3])::uuid));

-- ---------- 10. SEED (master data) ----------
insert into production_lines (line_name, line_code, is_active) values
  ('Outdoor','OUTDOOR', false), ('Window','WINDOW', true), ('Dehumidifier','DEHUM', false);   -- pilot: ubah is_active sesuai line pilot Anda

insert into responsibility_groups (group_name, group_code) values
  ('QC','QC'), ('Team Leader','TL'), ('Process Engineer','PE'),
  ('Group Leader 1','GL1'), ('Group Leader 2','GL2'), ('Group Leader 3','GL3'),
  ('Supply Chain','SC'), ('ECB','ECB');
