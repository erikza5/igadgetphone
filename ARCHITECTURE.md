# Arsitektur iGadget Phone

Dokumen ini menjelaskan arsitektur aplikasi **iGadget Phone** yang berjalan saat ini (production & local development). Aplikasi menggunakan arsitektur **SPA React + API Monolith Node.js/Express + PostgreSQL** yang disajikan sebagai satu layanan terpadu.

## Gambaran Arsitektur

```mermaid
flowchart TB
    user[Browser / PWA<br/>React 19 + Vite + Service Worker]
    cdn_client[Client-side KYC<br/>face-api.js + Tesseract.js]
    express[Node.js 22+ / Express 5<br/>Static SPA + REST API /api/v2/]
    pg[(PostgreSQL<br/>Data Transaksional & app_media)]
    wa[WhatsApp Gateway<br/>OTP & Notifikasi Admin]
    midtrans[Midtrans API<br/>QRIS Dinamis & Webhook]
    push[Web Push / VAPID<br/>Notifikasi Browser]

    user -->|HTTPS SPA & JSON /api/v2/| express
    user <--> cdn_client
    express -->|pg pool + transaksi| pg
    express -->|kirim OTP & info booking| wa
    express -->|buat transaksi QRIS| midtrans
    midtrans -->|webhook status bayar| express
    express -->|push notification| push
    push --> user
```

## Stack Teknologi

| Lapisan | Teknologi | Peran pada iGadget Phone |
| --- | --- | --- |
| **Frontend (SPA & PWA)** | React 19, Vite 8, `lucide-react`, `motion`, `sw.js` | Antarmuka pelanggan & admin (beranda, katalog, promo, auth, booking, QRIS, e-KYC, akun, pengaturan, dashboard admin). Dibangun ke `assets/react/` (`app.js`, `style.css`, dan chunk per halaman). |
| **Design System & CSS** | `tokens.css`, `style.css`, `legacy.css`, `dark-surfaces.css`, CSS per fitur | Token warna light/dark terpadu, breakpoint responsif terstandar (`480px`, `640px`, `768px`, `1024px`), dan dukungan tema gelap (`data-theme="dark"`). |
| **Client-side e-KYC** | `face-api.js` (weights di `frontend/public/face-api/`) & `Tesseract.js` | Deteksi wajah, landmark, pencocokan wajah selfie vs e-KTP, dan OCR KTP di browser sebelum dikirim ke server. |
| **Backend & Static Host** | Node.js 22+, Express 5, `compression`, `cors`, `multer`, `bcryptjs`, `web-push` | Melayani file statis SPA, aset publik `/assets/`, serta seluruh endpoint REST `/api/v2/`. |
| **Database & Media Store** | PostgreSQL (`pg`) | Sumber kebenaran tunggal untuk akun, unit, stok, promo, tarif wilayah, booking, notifikasi, dan tabel `app_media` (penyimpanan biner foto profil, foto unit, dan dokumen e-KYC agar tidak bergantung pada filesystem ephemeral). |
| **Integrasi Eksternal** | WhatsApp Gateway, Midtrans QRIS, Web Push (VAPID) | Pengiriman OTP & alert booking ke admin via WhatsApp, pembayaran QRIS dinamis + verifikasi webhook Midtrans, serta notifikasi push browser. |

## Struktur Direktori Utama

```text
igadgetphone/
├── index.html                  # Entry HTML SPA (root web)
├── manifest.webmanifest        # Konfigurasi PWA
├── sw.js                       # Service Worker (cache & Web Push)
├── .htaccess                   # Aturan Apache lokal (proxy /api/v2/ -> :8000 & SPA fallback)
├── render.yaml                 # Konfigurasi deploy Render (Node.js runtime)
├── assets/
│   ├── react/                  # Hasil build Vite (app.js, style.css, chunks, manifest)
│   ├── img/ & video/           # Aset statis publik (banner, hero-frames, voucher, poster)
│   └── uploads/                # Direktori upload lokal (akses /assets/uploads/kyc diblokir)
├── frontend/
│   ├── vite.config.js          # Build ke ../assets/react & proxy dev ke 127.0.0.1:8000
│   ├── public/face-api/        # Model & library face-api.js lokal
│   └── src/
│       ├── main.jsx            # Router berbasis query ?view=... + CookieConsent + ErrorBoundary
│       ├── runtime.jsx         # SiteChrome, NotificationCenter, CustomSelect, session provider
│       ├── api.js              # Klien HTTP /api/v2/ + manajemen CSRF token
│       ├── icons.jsx           # Adapter ikon vektor Lucide React
│       ├── i18n.js             # Dukungan multi-bahasa (ID/EN)
│       ├── admin.jsx           # Panel administrasi lengkap
│       ├── tokens.css          # Token desain terpadu & kelas utilitas
│       └── pages/              # Modul halaman lazy-loaded (home, catalog, promos, auth,
│                               # booking, bookings, qris, account, settings, profile-editor,
│                               # whatsapp, kyc, help, admin-route)
├── backend/
│   ├── package.json            # Dependensi Node.js (Express 5, pg, bcryptjs, multer, web-push)
│   ├── src/
│   │   ├── server.js           # Server Express, auth/CSRF, seluruh route /api/v2/, SPA fallback
│   │   └── db.js               # Pool koneksi PostgreSQL & helper query/transaksi
│   ├── scripts/                # Skrip utilitas (mis. setup_vapid.mjs)
│   ├── apps/ & config/         # Referensi migrasi Django lama (tidak dijalankan di runtime)
│   └── manage.py               # Entry Django lama (tidak dipakai di runtime)
└── scripts/                    # Skrip setup & start lokal PowerShell (start-local.ps1, dll.)
```

## Modul & Endpoint Backend (`/api/v2/`)

Seluruh kontrak API dilayani oleh `backend/src/server.js`:

| Domain | Endpoint Utama | Keterangan |
| --- | --- | --- |
| **Sistem & Keamanan** | `GET /healthz`, `GET /api/v2/health/`, `GET /api/v2/csrf/` | Health check & penerbitan token CSRF. Mutasi `/api/v2/` wajib menyertakan CSRF token (kecuali webhook Midtrans). |
| **Auth & Profil** | `GET /auth/me/`, `POST /auth/login/`, `POST /auth/register/`, `POST /auth/logout/`, `PATCH /auth/profile/`, `POST /auth/password/otp/` | Sesi disimpan di cookie HTTP-only bertanda tangan. Login kompatibel dengan hash `bcrypt` maupun hash `PBKDF2` Django lama. |
| **Verifikasi (WA & e-KYC)** | `POST /verification/whatsapp/`, `GET/POST /verification/kyc/`, `POST /verification/kyc/draft/`, `POST /verification/kyc/review-request/`, `GET /verification/kyc/media/:kind/` | Verifikasi OTP WhatsApp dan unggah dokumen KTP + selfie privat. |
| **Katalog & Voucher** | `GET /catalog/`, `GET /booking-options/`, `GET /booking-availability/`, `POST /vouchers/validate/` | Daftar unit, promo aktif, tarif ongkir per kecamatan/desa Sumenep, cek ketersediaan jadwal, dan validasi voucher di server. |
| **Booking & Pengembalian** | `GET/POST /bookings/`, `POST /bookings/:id/cancel/`, `POST /bookings/:id/return-request/` | Pembuatan booking dalam transaksi PostgreSQL (validasi ulang stok, tarif, diskon, ongkir, WA & e-KYC), pembatalan, dan pengajuan pengembalian. |
| **Pembayaran (QRIS & COD)** | `GET /payments/qris/status/`, `POST /payments/midtrans/webhook/` | Integrasi Midtrans QRIS dinamis dan callback webhook terverifikasi server. |
| **Notifikasi & Media** | `GET/POST /notifications/`, `GET /notifications/push-config/`, `POST /notifications/push-subscription/`, `GET /media/:key/` | Kotak masuk notifikasi, langganan Web Push, dan penyajian media dari PostgreSQL `app_media`. |
| **Administrasi** | `/admin/catalog/`, `/admin/shipping-rates/`, `/admin/users/*`, `/admin/bookings/:id/*`, `/admin/reports/` | Pengelolaan unit, promo, ongkir wilayah, verifikasi e-KYC/status user, persetujuan/pengembalian booking, dan laporan analitik. |

## Alur Bisnis Utama

### 1. Pembuatan Booking (COD & QRIS)
1. Pelanggan memilih unit, jadwal, durasi, metode pengambilan (`outlet`/`delivery`), promo/voucher, dan metode bayar (`cod` atau `qris`) di `pages/booking.jsx`.
2. `POST /api/v2/bookings/` memvalidasi syarat WA & e-KYC, mengunci dan mengecek stok dalam transaksi PostgreSQL, serta menghitung ulang seluruh tarif, ongkir, dan diskon di server.
3. Setelah booking dibuat:
   - **QRIS**: pelanggan diarahkan ke `pages/qris.jsx` (`?view=qris&code=...`) untuk memindai QR Midtrans; status lunas diperbarui lewat webhook `/api/v2/payments/midtrans/webhook/` dan polling `/api/v2/payments/qris/status/`.
   - **COD**: pelanggan langsung diarahkan ke halaman booking (`?view=booking`), yang menampilkan kartu status aktif terpadu (`CurrentBookingCard` di `pages/bookings.jsx`) lengkap dengan stepper progres, detail jadwal/pembayaran, tombol salin kode booking, timer sewa aktif (saat disetujui), ajukan pengembalian, dan pembatalan.

### 2. Penyimpanan & Akses Media
- Foto unit, foto profil, serta dokumen KTP/selfie disimpan di tabel PostgreSQL `app_media` sehingga aman untuk deployment stateless.
- Media publik dilayani melalui `GET /api/v2/media/:key/`, sedangkan dokumen e-KYC hanya dapat diakses oleh pemilik akun (`/api/v2/verification/kyc/media/:kind/`) atau admin (`/api/v2/admin/users/:userId/media/:kind/`). Akses langsung ke `/assets/uploads/kyc` diblokir di level Express dan `.htaccess`.

## Mode Jalankan & Deployment

- **Development Lokal**:
  - Jalankan backend (`npm run dev` di `backend/`, port `8000`) dan frontend Vite (`npm run dev` di `frontend/`, port `5173`), atau gunakan `scripts/start-local.ps1`.
  - Alternatif Apache XAMPP: build frontend (`npm run build`), lalu akses via Apache yang mem-proxy `/api/v2/` ke `127.0.0.1:8000` sesuai `.htaccess`.
- **Production (`render.yaml`)**:
  - Build: `npm ci --prefix backend && npm ci --prefix frontend --include=dev && npm run build --prefix frontend`
  - Start: `npm start --prefix backend` (Express melayani static SPA, `/assets/*`, dan `/api/v2/*` pada satu service).

## Aturan Keamanan & Konsistensi

- PostgreSQL adalah satu-satunya sumber kebenaran untuk stok, harga, status booking, dan status pembayaran; nilai dari client tidak pernah dipercaya untuk perhitungan final.
- Semua mutasi API dilindungi cookie session HTTP-only bertanda tangan dan verifikasi token CSRF.
- Secret (`SESSION_SECRET`, `DATABASE_URL`, `MIDTRANS_SERVER_KEY`, `WA_GATEWAY_TOKEN`, private key VAPID) disimpan di environment/file lokal yang di-ignore dan tidak pernah dikirim ke client.
- Kode Django lama di `backend/apps/` dan `backend/config/` hanya dipertahankan sebagai arsip referensi migrasi dan tidak digunakan pada runtime aktif.
