-- =====================================================================
-- Update 3: review/approve. Yang men-submit boleh ikut approve (tim kecil),
-- COMPLETED tetap butuh 1 persetujuan PE + 1 persetujuan Leader.
-- =====================================================================
create or replace function public.review_checksheet(p_submission uuid, p_decision text, p_comments text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sub record; v_role text; v_bad int; v_pe boolean; v_leader boolean; v_new text;
begin
  select * into sub from group_checksheet_submissions where id = p_submission for update;
  if not found then raise exception 'Checksheet tidak ditemukan'; end if;
  if not public.can_review(sub.responsibility_group_id) then raise exception 'Hanya Process Engineer / Leader yang boleh approve'; end if;
  if sub.status not in ('SUBMITTED','UNDER_REVIEW') then raise exception 'Checksheet belum disubmit atau sudah final (status %)', sub.status; end if;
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
