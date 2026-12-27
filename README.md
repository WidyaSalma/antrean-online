# Antrean Online (React + Supabase)

## Setup
1. Buat project di supabase.com.
2. SQL Editor: jalankan seluruh isi `supabase.sql`.
3. Authentication > Users > Add user (email + password, centang auto confirm).
4. Daftarkan sebagai pemilik di SQL Editor:
   `insert into pemilik select id from auth.users where email = 'emailkamu@contoh.com';`
5. Salin `.env.example` jadi `.env`, isi Project URL dan anon/publishable key (jangan service_role).
6. `npm install` lalu `npm run dev` (butuh Node 18+).

Pelanggan: `http://localhost:5173/` — Pemilik: `http://localhost:5173/#admin`

## Checklist tes
- Ambil nomor di dua browser berbeda: nomor harus 1 dan 2.
- Admin: nomor baru muncul tanpa refresh.
- Panggil berikutnya: halaman pelanggan berubah dalam ±5 detik.
- Lewati: pelanggan bisa ambil nomor baru.

## Batasan
Belum ada anti-spam (siapa pun bisa ambil banyak nomor) dan baru untuk satu toko.
