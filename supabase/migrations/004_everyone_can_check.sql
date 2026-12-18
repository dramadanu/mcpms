-- =====================================================================
-- Update 2: SEMUA user login bisa checklist (isi jumlah aktual + foto + submit).
-- Hanya PE, Leader, dan Admin yang bisa tambah/ubah material (BOM) & buat changeover.
-- =====================================================================

-- Pengelola daftar material: admin, process_engineer, group_leader, team_leader
create or replace function public.can_manage() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (
    select 1 from user_roles where user_id = auth.uid()
      and role_name in ('admin','process_engineer','group_leader','team_leader'))
$$;

-- Reviewer: Process Engineer atau Leader mana pun (tidak boleh review submit sendiri)
create or replace function public.can_review(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (
    select 1 from user_roles where user_id = auth.uid()
      and role_name in ('process_engineer','group_leader','team_leader'))
$$;

-- Checklist: semua user aktif
drop policy if exists chk_insert on material_checks;
drop policy if exists chk_update on material_checks;
create policy chk_insert on material_checks for insert to authenticated with check (public.is_active_user());
create policy chk_update on material_checks for update to authenticated
  using (public.is_active_user()) with check (public.is_active_user());

drop policy if exists ev_insert on material_evidence;
create policy ev_insert on material_evidence for insert to authenticated with check (public.is_active_user());

drop policy if exists evidence_upload on storage.objects;
create policy evidence_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'mcpms-evidence' and (storage.foldername(name))[1] = 'changeovers' and public.is_active_user());

-- Submit: semua user aktif
create or replace function public.submit_checksheet(p_changeover uuid, p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sub record; v_bad int; v_nophoto int; v_prev text;
begin
  if not public.is_active_user() then raise exception 'Akun tidak aktif'; end if;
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
