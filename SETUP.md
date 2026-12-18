# Menjalankan iGadget Phone

Website memakai React/Vite dan backend Node.js/Express. Database aplikasi adalah PostgreSQL yang diakses langsung melalui library `pg`. Prisma Postgres dapat digunakan sebagai penyedia PostgreSQL, tetapi aplikasi tidak menggunakan Prisma ORM.

## Setup pertama di Windows

Pasang Node.js versi 22 atau lebih baru. Buka PowerShell pada folder proyek, lalu jalankan:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup.ps1
```

Setup memasang dependency backend dan frontend, membuat `backend/.env` jika belum ada, lalu membangun frontend. Buka `backend/.env` dan isi `DATABASE_URL` dengan connection string PostgreSQL (misalnya dari Prisma Postgres). Gunakan pooled connection string jika penyedia database merekomendasikannya. Ganti `SESSION_SECRET` dengan string acak rahasia minimal 32 karakter. Jangan bagikan atau commit file `.env`.

Jalankan kedua server dengan:

```powershell
.\scripts\start-local.ps1
```

Frontend tersedia di `http://127.0.0.1:5173`; API Node.js berjalan di `http://127.0.0.1:8000`. Jika port 8000 sudah digunakan proses lain, hentikan proses tersebut atau bebaskan port sebelum menjalankan skrip.

## Deploy ke Render

Repository menyediakan `render.yaml` untuk membangun frontend, memasang dependency Node, dan menjalankan backend dengan `npm start`. Atur `DATABASE_URL` dan environment produksi lain melalui pengaturan service Render; file `.env` lokal tidak otomatis digunakan saat deploy. Prisma Postgres hanyalah salah satu pilihan penyedia database PostgreSQL.

Backend Node menyajikan frontend hasil build. Unggahan media baru disimpan di PostgreSQL agar tidak bergantung pada filesystem sementara hosting. Tabel domain selain `app_media` harus sudah tersedia di database sebelum aplikasi digunakan.

Kredensial WhatsApp gateway, VAPID, dan Midtrans opsional; atur hanya melalui environment backend. Jangan aktifkan Midtrans produksi sebelum URL webhook HTTPS disiapkan.

## XAMPP/Apache

XAMPP dapat menyajikan halaman statis. `.htaccess` meneruskan `/api/v2/` ke Node pada port 8000. Aktifkan `mod_rewrite`, `mod_proxy`, dan `mod_proxy_http`, dan pastikan `AllowOverride All` aktif.

## Kode Django lama

Kode Django masih ada di `backend/apps/` dan `backend/config/` sebagai referensi migrasi, tetapi bukan bagian dari runtime. Backend aktif adalah Node.js di `backend/src/`; jangan jalankan `manage.py` atau proses Python untuk menyalakan API.
