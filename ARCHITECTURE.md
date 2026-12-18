# Arsitektur iGadget Phone

Dokumen ini menjelaskan implementasi aplikasi saat ini, bukan rancangan layanan masa depan. Runtime aplikasi menggunakan React/Vite, Node.js 22+ dengan Express, dan PostgreSQL. Backend Node mengakses PostgreSQL melalui library `pg`; Prisma bukan ORM yang digunakan aplikasi. Prisma Postgres hanya salah satu pilihan penyedia PostgreSQL.

## Komponen runtime

```mermaid
flowchart LR
    browser[Browser<br/>React + Vite]
    server[Node.js 22+<br/>Express]
    db[(PostgreSQL)]
    media[app_media<br/>byte media di PostgreSQL]
    browser -->|HTTPS /api/v2/| server
    server -->|pg| db
    server -->|pg| media
    server -->|menyajikan frontend hasil build| browser
```

| Lapisan | Teknologi | Tanggung jawab |
| --- | --- | --- |
| Frontend | React, Vite, JavaScript | Halaman publik, autentikasi, katalog, booking, pembayaran, akun, dan admin. |
| Backend | Node.js 22+, Express | API `/api/v2/`, autentikasi/session, aturan aplikasi, integrasi layanan, dan penyajian frontend hasil build. |
| Database | PostgreSQL melalui `pg` | Data akun, katalog, booking, pembayaran, dan media. Tabel domain utama harus tersedia di database; backend membuat tabel `app_media` saat startup. |
| Integrasi opsional | WhatsApp gateway, Web Push, Midtrans | Diaktifkan melalui environment backend. Midtrans memerlukan konfigurasi server dan webhook HTTPS sebelum digunakan di produksi. |

## Alur aplikasi

- Frontend React memanggil API Express pada `/api/v2/`.
- Backend Node membaca dan menulis PostgreSQL menggunakan `pg` connection pool.
- Media yang diunggah disimpan di tabel `app_media`; aplikasi juga menyajikan aset statis yang sudah ada.
- `render.yaml` mendefinisikan build dan start command untuk deploy Node di Render. Environment produksi, termasuk `DATABASE_URL` dan `SESSION_SECRET`, diatur pada hosting.

## Database dan konfigurasi

`DATABASE_URL` harus berisi connection string PostgreSQL yang dapat diakses dari backend. Prisma Postgres dapat menjadi penyedia database; gunakan pooled connection string yang sesuai dengan konfigurasi provider. Aplikasi tidak menggunakan Prisma Client atau Prisma Compute.

Backend membuat tabel `app_media` secara otomatis, tetapi tabel domain seperti akun, katalog, dan booking berasal dari skema PostgreSQL yang sudah tersedia. Siapkan atau migrasikan skema tersebut sebelum menjalankan aplikasi. Lihat `SETUP.md` dan `backend/README.md` untuk langkah lokal dan konfigurasi.

Secret integrasi dan `SESSION_SECRET` hanya disimpan di environment backend. Jangan masukkan secret ke frontend atau repository. Dokumen KTP dan selfie harus tetap diakses melalui endpoint backend yang memiliki otorisasi.

## Kode lama

Kode Django/Python di `backend/apps/` dan `backend/config/` bukan bagian dari runtime website. Backend aktif adalah Node.js di `backend/src/`. Jangan menjalankan `manage.py` untuk melayani website. Beberapa file Django dipertahankan sebagai referensi migrasi dan kompatibilitas data lama.
