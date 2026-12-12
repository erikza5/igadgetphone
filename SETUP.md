# Menjalankan iGadget Phone tanpa PHP

Website sekarang memakai React/Vite untuk seluruh halaman dan Django REST API untuk seluruh proses. PHP sudah dikeluarkan dari entry point dan tidak dibutuhkan saat aplikasi berjalan. PostgreSQL menjadi database target.

## Setup otomatis di Windows

Pastikan Node.js, Python 3.12+, dan PostgreSQL 17+ terpasang. Dari PowerShell di folder proyek, jalankan:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup.ps1
```

Script membuat virtual environment Python, file `.env` lokal dengan secret acak, memasang dependency Django dan React, membangun frontend, membuat role/database PostgreSQL `igadget`, membuat migrasi awal, lalu menerapkannya. Instalasi PostgreSQL unattended memakai password awal superuser `postgres`; ganti password admin PostgreSQL setelah setup lokal selesai. Untuk melewati penyiapan database sementara, gunakan `-SkipDatabase`; migrasi dan Django admin tidak akan dijalankan.

Setelah setup selesai, jalankan `.\scripts\start-local.ps1` untuk membuka backend dan Vite di proses latar. Buat akun admin web dengan `backend\.venv\Scripts\python.exe backend\manage.py create_admin` dari terminal proyek bila diperlukan.

Konfigurasi pembayaran dan OTP tetap nonaktif sampai kredensial gateway diisi pada `backend/.env`. Jangan membagikan file `.env`.

## Backend Django

1. Siapkan Python yang didukung Django 6.1 dan PostgreSQL.
2. Dari `backend/`, buat virtual environment, aktifkan, lalu pasang `requirements.txt`.
3. Salin `.env.example` menjadi `.env`; isi secret Django, PostgreSQL, gateway WhatsApp, dan Midtrans sesuai lingkungan. `MIDTRANS_ENABLED` tetap `false` sampai webhook dan cutover disiapkan.
4. Jalankan `python manage.py makemigrations accounts catalog bookings`, kemudian `python manage.py migrate`.
5. Jalankan `python manage.py runserver 127.0.0.1:8000` untuk development. Health check ada di `/api/v2/health/`.
6. Jika belum mengimpor admin lama, buat admin target dengan `python manage.py create_admin --name "Nama Admin" --username admin --email admin@example.com`; password diminta secara interaktif dan harus minimal 12 karakter.

Opsional, untuk mengambil data dari database lama MySQL: konfigurasi `LEGACY_MYSQL_*`, lalu jalankan `python manage.py import_legacy_catalog --dry-run`. Cocokkan jumlah record dan media lokal terlebih dahulu, baru jalankan tanpa `--dry-run`. Perintah ini hanya membaca MySQL dan menulis PostgreSQL. Jangan jalankan ulang setelah data target mulai berubah tanpa rekonsiliasi.

## Frontend React

1. Siapkan Node.js dan npm.
2. Dari `frontend/`, jalankan `npm install`.
3. Untuk development, salin `.env.example` ke `.env`, lalu jalankan `npm run dev`.
4. Untuk build statis XAMPP, jalankan `npm run build`. Vite menghasilkan `assets/react/app.js` dan `assets/react/style.css`; web root `index.html` memuat file tersebut.
5. Buka `http://localhost/Igadget_next/`. Route halaman dipilih melalui query `?view=login`, `register`, `booking`, `bookings`, `qris`, `account`, `whatsapp`, `kyc`, `help`, atau `admin`.

## XAMPP / Apache tanpa PHP

Frontend adalah file statis. Untuk meneruskan `/api/v2/` ke Django di port 8000, aktifkan modul Apache `mod_rewrite`, `mod_proxy`, dan `mod_proxy_http`; `.htaccess` sudah menyiapkan proxy untuk lokal. Pastikan `AllowOverride All` aktif pada direktori project. Di hosting produksi, arahkan route `/api/v2/` pada gateway/load balancer ke layanan Django dan set `VITE_API_BASE_URL` di `.env.production` sebelum build.

Media e-KYC disimpan di `backend/private_media/kyc/` dan dilayani lewat endpoint yang memerlukan sesi admin. Foto unit/profil berada di `assets/uploads/`. Jangan publikasikan direktori media privat.

## Fitur dan tahap berikutnya

React/Django sudah menangani katalog, akun dan profil, OTP WhatsApp, e-KYC, booking, pembayaran QRIS/Midtrans, dashboard admin booking/katalog/promo/pelanggan/tarif/laporan. Redis opsional dipakai untuk cache dan pembatas OTP. Cassandra, MQTT, object storage/CDN, worker C++, serta gateway/load balancer terkelola masih tahap arsitektur berikutnya. Detailnya ada di [ARCHITECTURE.md](ARCHITECTURE.md).
