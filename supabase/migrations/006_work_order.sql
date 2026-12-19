-- =====================================================================
-- Update 4: Nomor WO pada setiap changeover (model yang akan jalan)
-- =====================================================================
alter table public.changeovers add column if not exists work_order_no text;

-- Wajib diisi untuk changeover BARU; data lama (kosong) tetap aman.
create or replace function public.trg_changeover_guard() returns trigger language plpgsql as $$
begin
  new.work_order_no := nullif(trim(coalesce(new.work_order_no, '')), '');
  if tg_op = 'INSERT' then
    new.status := 'PREPARING';
    if new.work_order_no is null then raise exception 'Nomor WO wajib diisi'; end if;
  else
    if new.status is distinct from old.status and not public.internal_on() then
      raise exception 'Status changeover dihitung otomatis dan tidak boleh diubah langsung';
    end if;
    if new.work_order_no is null and old.work_order_no is not null then
      raise exception 'Nomor WO tidak boleh dikosongkan';
    end if;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
