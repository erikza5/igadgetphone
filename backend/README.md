# iGadget API (Node.js)

Backend runtime aplikasi adalah Node.js 22+, Express, dan PostgreSQL melalui `pg`. Semua endpoint React tetap berada di `/api/v2/`; data memakai tabel PostgreSQL yang sudah dibuat dan diisi sebelumnya.

## Menjalankan lokal

1. Pasang Node.js 22 atau lebih baru.
2. Jalankan `npm install` di folder ini.
3. Salin `.env.example` menjadi `.env`. Tempel connection string PostgreSQL Prisma ke `DATABASE_URL`, kemudian ganti `SESSION_SECRET` dengan nilai acak minimal 32 karakter.
4. Jalankan `npm run dev`. Server API berjalan di port 8000 dan memeriksa koneksi database saat startup.
5. Dari folder proyek, jalankan `npm run dev` di `frontend/` atau gunakan `scripts/start-local.ps1` untuk membuka API dan frontend.

Tabel data pengguna, unit, promo, booking, dan notifikasi tetap memakai skema PostgreSQL yang sudah ada. Node membuat tabel `app_media` untuk foto profil, foto unit, serta dokumen KTP/selfie agar unggahan tidak bergantung pada filesystem sementara hosting.

## Endpoint

Auth/session, CSRF, profil, OTP WhatsApp, e-KYC, notifikasi web-push, katalog, administrasi unit/promo/pengiriman/pelanggan/laporan, booking/pengembalian, dan Midtrans QRIS/webhook tersedia pada route `/api/v2/` yang dipakai frontend.

Login menerima hash bcrypt lama dan hash PBKDF2 Django yang sudah tersimpan. Registrasi baru menggunakan bcrypt. Session disimpan pada cookie HTTP-only yang ditandatangani, dan mutasi API memeriksa token CSRF.

## Konfigurasi opsional

- WhatsApp: `WA_GATEWAY_URL`, `WA_GATEWAY_TOKEN`, dan `WA_ADMIN_NUMBER` (nomor admin format internasional, misalnya `6281234567890`). Booking baru dikirim ke WhatsApp admin melalui gateway yang sama dengan OTP.
- Web Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY_PATH`, `VAPID_SUBJECT`.
- Midtrans: `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`, dan `MIDTRANS_ENABLED`.
- CORS: `CORS_ORIGINS` berisi daftar origin frontend dipisahkan koma.

Jangan commit `backend/.env`, private key VAPID, atau data pengguna. Endpoint admin/media KTP dan selfie membutuhkan sesi akun admin.

## Catatan migrasi

Sumber Django lama masih tersimpan sebagai referensi migrasi, tetapi tidak dipakai untuk menjalankan website. Jangan jalankan `manage.py` untuk backend aktif.
