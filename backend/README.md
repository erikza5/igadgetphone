# Django API iGadget Phone

Django REST API adalah backend aplikasi web React. Runtime aplikasi menyimpan data di PostgreSQL; konfigurasi MySQL hanya dipakai opsional oleh perintah migrasi satu kali.

## Menjalankan lokal

1. Siapkan Python yang didukung Django 6.1 dan PostgreSQL.
2. Buat virtual environment di folder ini dan pasang `requirements.txt`.
3. Salin `.env.example` ke `.env`, lalu isi `DJANGO_SECRET_KEY` dan kredensial PostgreSQL.
4. Jalankan `node scripts/setup_vapid.mjs` untuk membuat kunci push privat di `.push-keys/` dan mengisi kunci publik ke `.env`. Ubah `VAPID_SUBJECT` menjadi alamat kontak admin yang valid.
5. Jalankan `python manage.py migrate`, lalu `python manage.py runserver 127.0.0.1:8000`.
6. Cek `GET /api/v2/health/`.
7. Buat admin pertama melalui `python manage.py create_admin --name "Nama Admin" --username admin --email admin@example.com`; password diminta secara interaktif.

Push notification dikirim setelah akun mengaktifkannya dari menu lonceng di perangkat tersebut. Untuk menerima notifikasi di HP, situs harus tersedia melalui HTTPS dan pengguna harus mengizinkan notifikasi. iPhone perlu membuka situs sebagai web app dari Layar Utama. `localhost` hanya menjadi secure context pada perangkat yang sama; alamat localhost komputer tidak dapat dipakai HP untuk mengaktifkan push.

## Endpoint

- Auth dan profil: CSRF, login/registrasi, sesi, logout, ubah profil.
- Verifikasi: OTP WhatsApp dan e-KYC dengan pencocokan wajah di browser; keputusan skor rendah masuk tinjauan admin.
- Catalog: unit, promo, stok dan harga rental.
- Booking: opsi wilayah, buat/list, pembatalan, pengembalian, status admin.
- Admin: CRUD unit/promo, tarif pengiriman, review e-KYC, dan ringkasan laporan.
- Payment: status QRIS dan webhook Midtrans yang memeriksa signature serta jumlah transaksi.

Login memverifikasi hash bcrypt lama dan menggantinya ke hasher Django setelah berhasil. File e-KYC disimpan di `backend/private_media/kyc/`; gunakan HTTPS dan batasi akses ke folder itu.

## Impor data lama (opsional)

Isi `LEGACY_MYSQL_HOST`, `LEGACY_MYSQL_PORT`, `LEGACY_MYSQL_USER`, `LEGACY_MYSQL_PASSWORD`, dan `LEGACY_MYSQL_DATABASE`. Jalankan `python manage.py import_legacy_catalog --dry-run`, rekonsiliasi jumlah record, lalu jalankan tanpa flag untuk mengimpor akun, unit, promo, tarif kirim, booking, dan media e-KYC lokal yang ditemukan. Import upsert menurut ID lama, menulis PostgreSQL, serta tidak mengubah database sumber. Jangan mengulang setelah target menerima perubahan tanpa rekonsiliasi.

Midtrans nonaktif secara default (`MIDTRANS_ENABLED=false`). Konfigurasikan gateway, server key, HTTPS, dan URL webhook sebelum mengaktifkannya.
