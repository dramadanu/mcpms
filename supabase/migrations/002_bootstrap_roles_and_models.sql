-- =====================================================================
-- Jalankan SETELAH user dibuat di Supabase: Authentication -> Users -> Add user
-- Ganti email & nama sesuai kondisi Anda. Jalankan bagian yang diperlukan saja.
-- =====================================================================

-- 1) ADMIN pertama (mengelola semua master data)
insert into user_roles (user_id, role_name)
select id, 'admin' from profiles where email = 'admin@perusahaan.com';

-- 2) PROCESS ENGINEER (boleh buat changeover & material, approve sebagai PE)
insert into user_roles (user_id, role_name)
select id, 'process_engineer' from profiles where email = 'pe@perusahaan.com';

-- 3) GROUP LEADER untuk group tertentu (PIC + reviewer di group itu)
insert into user_roles (user_id, role_name, group_id)
select p.id, 'group_leader', g.id from profiles p, responsibility_groups g
 where p.email = 'gl2@perusahaan.com' and g.group_code = 'GL2';

-- 4) ANGGOTA / PIC biasa untuk group tertentu (QC, SC, ECB, dll.)
insert into user_roles (user_id, role_name, group_id)
select p.id, 'member', g.id from profiles p, responsibility_groups g
 where p.email = 'qc1@perusahaan.com' and g.group_code = 'QC';

-- 5) MODEL AC (isi sesuai data asli; contoh di bawah hanya format)
-- insert into models (model_name, model_code) values ('NAMA MODEL ASLI', 'KODE-MODEL');

-- 6) (Opsional) batasi model per line. Jika tidak diisi, semua model muncul di semua line.
-- insert into line_models select l.id, m.id from production_lines l, models m
--  where l.line_code = 'WINDOW' and m.model_code in ('KODE-MODEL');

-- 7) Aktif/nonaktifkan line untuk pilot
-- update production_lines set is_active = true where line_code = 'WINDOW';

-- Tambah group baru kapan saja (tanpa ubah kode aplikasi):
-- insert into responsibility_groups (group_name, group_code) values ('Group Leader 4', 'GL4');
