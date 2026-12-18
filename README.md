# MCPMS

Lihat panduan lengkap di jawaban chat. Ringkas:
1. `npm install`
2. Salin `.env.example` -> `.env.local`, isi URL & anon key Supabase
3. Jalankan `supabase/migrations/001_schema.sql` lalu `002_bootstrap_roles_and_models.sql` di Supabase SQL Editor
4. `npm run dev`  |  `npm run build` (output `dist`) untuk Cloudflare Pages
