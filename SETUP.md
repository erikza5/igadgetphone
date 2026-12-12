# Menjalankan iGadget Phone

Website memakai React/Vite dan backend Node.js/Express. Database aplikasi adalah PostgreSQL Prisma; backend lama Django tidak lagi diperlukan saat runtime.

## Setup pertama di Windows

Pasang Node.js versi 22 atau lebih baru. Buka PowerShell pada folder proyek, lalu jalankan:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup.ps1
```

Setup memasang dependency backend dan frontend, membuat `backend/.env` jika belum ada, lalu membangun frontend. Buka `backend/.env` dan tempel connection string PostgreSQL Prisma sebagai `DATABASE_URL`. Ganti `SESSION_SECRET` dengan string acak rahasia minimal 32 karakter. Jangan bagikan atau commit file `.env`.

Jalankan kedua server dengan:

```powershell
.\scripts\start-local.ps1
```

Frontend tersedia di `http://127.0.0.1:5173`; API Node.js berjalan di `http://127.0.0.1:8000`. Jika server Django lama masih memakai port 8000, hentikan dulu dengan `Ctrl+C`, kemudian jalankan ulang skrip.

## Prisma Compute

Backend Node lokal ini belum siap deploy hanya dengan menghubungkan GitHub. Prisma Compute memerlukan deklarasi Prisma Composer (`service.ts`, `module.ts`, dan `prisma.config.ts`), port dari `service.port()`, serta konfigurasi dan database yang diberikan melalui dependency/input Composer. Compute menjalankan bundle service dengan Bun. Tambahkan adapter Composer sebelum deploy; connection string `.env` lokal tidak otomatis dipindahkan ke hosting. Lihat [panduan mem-port aplikasi yang sudah ada](https://www.prisma.io/docs/composer/porting-an-app).

Frontend hasil build disajikan oleh backend Node melalui root aplikasi. Unggahan media baru disimpan di PostgreSQL agar tidak hilang saat filesystem hosting diganti.

Kredensial WhatsApp gateway, VAPID, dan Midtrans opsional; atur hanya melalui environment backend. Jangan aktifkan Midtrans produksi sebelum URL webhook HTTPS disiapkan.

## XAMPP/Apache

XAMPP dapat menyajikan halaman statis. `.htaccess` meneruskan `/api/v2/` ke Node pada port 8000. Aktifkan `mod_rewrite`, `mod_proxy`, dan `mod_proxy_http`, dan pastikan `AllowOverride All` aktif.

## Django lama

Kode Django masih ada di `backend/apps/` dan `backend/config/` sebagai referensi migrasi. Website aktif tidak menggunakannya; jangan jalankan `manage.py` atau proses Python untuk menyalakan API.
