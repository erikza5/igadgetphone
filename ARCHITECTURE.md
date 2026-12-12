# Arsitektur Target iGadget Phone

Dokumen ini menetapkan arsitektur target mengikuti lapisan pada diagram, dengan alur bisnis rental iPhone yang sudah ada sebagai acuan. Web berjalan melalui React dan Django; MySQL lama hanya menjadi sumber opsional untuk impor data satu kali ke PostgreSQL.

## Gambaran target

```mermaid
flowchart TB
    web[Web client<br/>JavaScript + React]
    gateway[API Gateway + Load Balancer<br/>HTTPS REST / GraphQL]
    django[Backend services<br/>Python + Django]
    cpp[C++ media worker]
    pg[(PostgreSQL<br/>data transaksional)]
    redis[(Redis<br/>cache dan data sementara)]
    cass[(Cassandra<br/>event/audit volume tinggi)]
    mqtt[MQTT broker<br/>event real-time]
    store[Haystack-style object store<br/>Store + Directory + Cache]
    cdn[CDN]

    web -->|request / response JSON| gateway
    gateway --> django
    django --> pg
    django --> redis
    django -->|event asynchronous| cass
    django -->|publish status| mqtt
    mqtt -->|status berizin| web
    gateway -->|upload terotorisasi| django
    django -->|metadata dan kontrol akses| pg
    django -->|file / job media| store
    store --> cpp
    cpp -->|varian gambar| store
    store --> cdn
    cdn -->|media publik| web
```

## Stack target

| Lapisan | Bahasa / teknologi | Penerapan pada iGadget Phone |
| --- | --- | --- |
| Web client | JavaScript + React | Beranda, katalog, autentikasi, verifikasi, booking, pembayaran, akun, dan dashboard admin. Vite menjadi alat build. IndexedDB/Cache API hanya untuk cache tampilan non-sensitif. |
| API gateway dan load balancer | HTTPS REST sebagai kontrak utama; GraphQL dapat ditambahkan untuk kebutuhan agregasi client; MQTT over WebSocket untuk event status real-time | Memvalidasi autentikasi, otorisasi, rate limit, dan meneruskan request ke layanan domain. REST dipakai sebagai kontrak web; MQTT mengirim notifikasi booking/pembayaran tanpa menjadikan client sumber status. |
| Backend domain | Python + Django / Django REST Framework | Menjadi backend utama untuk Auth & User, Catalog & Inventory, Verification, Booking & Availability, Payment, Notification, dan Admin. Aturan bisnis lama dipindahkan ke layanan domain ini. |
| Backend performa | C++ | Worker media untuk validasi lanjutan, resize, kompresi, dan pembuatan thumbnail foto unit/profil. Django tetap mengatur izin, metadata, serta keputusan bisnis. |
| Cache dan data sementara | Redis | Cache katalog, sesi/token revocation bila dipakai, batas percobaan OTP, dan antrean tugas sementara. Cache tidak menyimpan sumber kebenaran booking atau pembayaran. |
| Database relasional utama | PostgreSQL | Sumber kebenaran user, perangkat, stok, tarif, promo, pengiriman, booking, verifikasi, dan pembayaran. Relasi serta transaksi booking berada di sini. |
| Data aktivitas bervolume tinggi | Apache Cassandra | Arsip append-only untuk riwayat perubahan status booking, audit aktivitas, dan hasil pengiriman notifikasi ketika volumenya membutuhkan penyimpanan terdistribusi. Bukan sumber kebenaran status transaksi. |
| Media | Object storage dengan pola Haystack Store / Directory / Cache dan CDN | Foto unit, foto profil, KTP/selfie, dan bukti pembayaran dipindahkan dari `assets/uploads/`. Metadata/izin media ada di PostgreSQL; file disajikan melalui URL terbatas atau CDN sesuai tingkat privasi. |

### Catatan tentang Haystack

Haystack pada diagram diperlakukan sebagai pola penyajian media: Store menyimpan objek, Directory memetakan identitas objek ke lokasi, Cache melayani objek populer, lalu CDN mendistribusikannya. Haystack adalah sistem penyimpanan foto berskala besar yang dibangun Meta, sehingga bukan paket object storage yang langsung dapat dipasang di XAMPP. Adapter object storage akan memisahkan aplikasi dari provider; pilihan implementasi untuk development/hosting ditetapkan saat tahap media. [Referensi desain Haystack dari Meta](https://engineering.fb.com/2009/04/30/core-infra/needle-in-a-haystack-efficient-storage-of-billions-of-photos/) dan [paper USENIX](https://www.usenix.org/legacy/event/osdi10/tech/full_papers/Beaver.pdf).

## Pemetaan fitur lama ke layanan target

| Fitur yang sudah ada | Layanan target | Data utama |
| --- | --- | --- |
| Registrasi, login, profil, role | Auth & User (Django) | PostgreSQL: `ig_users` dimigrasikan menjadi model user/profil. Redis hanya untuk sesi sementara, throttling, dan pencabutan token bila diperlukan. |
| Unit, tarif, stok tersedia, promo | Catalog & Inventory (Django) | PostgreSQL: perangkat, tarif, stok, promo. Redis dapat menyimpan cache katalog yang dapat dihitung ulang. |
| WhatsApp OTP dan e-KYC | Verification (Django) | PostgreSQL: status verifikasi dan metadata; file KTP/selfie ke object storage privat. Redis untuk batas percobaan/kedaluwarsa OTP. |
| Booking, jadwal, durasi, wilayah, pengiriman | Booking & Availability (Django) | PostgreSQL transaksional; ketersediaan final dihitung dan dikunci di database saat booking dibuat. Cassandra menerima salinan peristiwa status secara asynchronous. |
| QRIS, COD, Midtrans, pembatalan, pengembalian | Payment + Booking (Django) | PostgreSQL adalah sumber status pembayaran dan booking. Redis/MQTT hanya menyampaikan status terbaru; webhook Midtrans tetap diverifikasi server. |
| Dashboard, pengelolaan unit/promo/pengguna, analitik | Admin (Django) | PostgreSQL untuk data operasional; Cassandra untuk audit/event volume tinggi bila diperlukan. |
| Foto unit/profil, KTP/selfie, bukti pembayaran | Media service + C++ worker | Object storage untuk bytes, PostgreSQL untuk metadata dan hak akses, CDN untuk media publik. Dokumen identitas dan bukti pembayaran tidak disajikan sebagai media publik. |

## Alur request web

### Baca katalog

```text
React -> HTTPS REST -> API Gateway -> Catalog service (Django)
      -> Redis cache bila tersedia -> PostgreSQL untuk data terbaru
      <- JSON unit, tarif, promo, dan stok tersedia
```

### Buat booking

```text
React -> HTTPS REST -> API Gateway (auth, CSRF, rate limit)
      -> Booking service (Django)
      -> Auth/Verification memastikan user, WhatsApp, dan e-KYC memenuhi syarat
      -> PostgreSQL transaction: cek ulang stok, promo, tarif, jadwal; simpan booking
      -> Redis invalidasi cache katalog; Cassandra menerima event status async
      -> Notification service mengirim MQTT event pada topik user yang terotorisasi
      <- React menerima booking ID dan status awal
```

Browser tidak mengirim nilai harga final atau mengubah status booking sendiri. Backend menghitung kembali tarif, ongkir, diskon, syarat verifikasi, dan ketersediaan ketika request diproses.

### Pembayaran QRIS

```text
React -> Payment API (Django) -> Midtrans: buat transaksi QRIS
      <- React menampilkan QR dan waktu kedaluwarsa
Midtrans -> HTTPS webhook -> API Gateway -> Payment service
      -> verifikasi signature dan idempotensi -> update PostgreSQL
      -> publish status ke MQTT; React menerima status/polling API
```

Client tidak boleh menetapkan pembayaran lunas. Callback yang gagal diverifikasi tidak mengubah data transaksi.

### Upload dan sajian media

```text
React -> HTTPS upload -> API Gateway -> Django memeriksa role, izin, MIME, dan ukuran
      -> object storage privat/publik yang sesuai -> PostgreSQL simpan metadata
      -> C++ worker membuat varian gambar -> CDN/cache melayani foto unit yang publik
```

KTP, selfie, profil privat, dan bukti bayar memerlukan akses terotorisasi; CDN publik hanya untuk aset katalog yang memang boleh dilihat umum.

### Real-time

```text
Django -> MQTT broker -> React (MQTT over WebSocket)
```

Event minimal berisi `booking_id`, status ringkas, dan waktu perubahan. Autentikasi broker membatasi client pada topik miliknya sendiri. Data pribadi, QRIS secret, dan bukti transaksi tidak dimasukkan ke payload event.

## Impor data dari sistem lama

Kode web PHP sudah dipensiunkan. PostgreSQL adalah satu-satunya database runtime; MySQL hanya dapat dipakai sebagai sumber baca untuk mengimpor data yang sudah ada. Tidak ada dual-write atau halaman fallback.

1. Gunakan `backend/apps/catalog/management/commands/import_legacy_catalog.py --dry-run` untuk melihat jumlah pengguna, unit, promo, tarif kirim, dan booking yang tersedia pada MySQL.
2. Jalankan impor hanya setelah schema PostgreSQL dibuat. Impor mempertahankan ID dan hash password agar akun lama tetap bisa masuk; hash bcrypt diganti ke hash Django setelah autentikasi berhasil.
3. Rekonsiliasi jumlah data, status booking/pembayaran, dan file media privat. File e-KYC lokal yang ditemukan disalin ke direktori privat backend.
4. Pastikan backup sumber tersedia sebelum menonaktifkan MySQL. Setelah PostgreSQL dipakai untuk perubahan baru, jangan mengulang impor tanpa rekonsiliasi karena upsert dapat menimpa data target.
5. Redis dapat diaktifkan untuk cache dan throttling. Tambahkan Cassandra, MQTT, object storage/CDN, worker C++, dan gateway/load balancer terkelola pada tahap infrastruktur berikutnya.

## Tahapan implementasi

| Tahap | Hasil |
| --- | --- |
| 1. React web | Selesai untuk halaman web; akses data melalui API, bukan query view server. |
| 2. Django REST API | Auth, katalog, verification, booking, payment, dan admin tersedia. |
| 3. PostgreSQL | Menjadi database runtime target; impor MySQL dan rekonsiliasi dijalankan saat deployment. |
| 4. Media service | Adapter object storage, migrasi uploads, kontrol akses privat, worker C++ untuk varian gambar, CDN untuk katalog. |
| 5. Redis + MQTT | Cache aman, throttling/temporary state, dan event perubahan status real-time. |
| 6. Cassandra | Simpan riwayat/audit append-only jika volume dan kebutuhan retensi sudah terukur. |
| 7. Cutover | Jalankan impor, verifikasi data, alihkan API ke target production, dan simpan backup database lama sesuai kebijakan retensi. |

## Status implementasi repo

- Seluruh halaman dan alur web berjalan melalui React/Vite; web root adalah `index.html`, tanpa PHP runtime. Apache lokal meneruskan `/api/v2/` ke Django melalui `mod_rewrite` dan `mod_proxy_http`.
- Django/PostgreSQL menangani auth/session, profil, OTP WhatsApp, e-KYC, katalog, stok, booking, retur, admin, laporan, dan pembayaran Midtrans. Login dapat menerima hash bcrypt lama lalu memperbaruinya setelah autentikasi berhasil.
- Admin mengelola unit, promo, tarif pengiriman, review e-KYC, booking, dan laporan lewat React. Media e-KYC berada di direktori privat backend; unggah foto unit/profil memakai direktori uploads aplikasi.
- `backend/apps/catalog/management/commands/import_legacy_catalog.py` adalah alat migrasi opsional satu kali dari MySQL lama. Ia membaca MySQL, menulis PostgreSQL, dan menyediakan `--dry-run`; perintah belum dijalankan dan data belum direkonsiliasi.
- Redis opsional untuk cache katalog dan throttling OTP. Cassandra, MQTT, object storage/CDN, C++ worker, serta gateway/load balancer terkelola masih merupakan tahap lanjutan. Midtrans dinonaktifkan sampai deployment mengatur kredensial dan webhook.
- Bundle React perlu dibuat dengan `npm run build` sebelum web statis disajikan. Lihat `SETUP.md` untuk konfigurasi Apache dan Django.

## Aturan kompatibilitas dan keamanan

- PostgreSQL adalah satu-satunya sumber kebenaran untuk stok transaksional, booking, pembayaran, verifikasi, dan akun setelah cutover.
- Ketersediaan stok diperiksa ulang dalam transaksi PostgreSQL saat booking dibuat; nilai cache hanya untuk tampilan.
- Pertahankan status booking, syarat WA/e-KYC, formula tarif/diskon/ongkir, callback Midtrans yang terverifikasi, dan batas role admin/pelanggan.
- Simpan secret provider di environment/secret manager; jangan masukkan secret ke React, MQTT event, log, atau repository.
- Simpan media identitas dan bukti bayar secara privat. Validasi tipe, ukuran, nama objek acak, dan otorisasi download di server.
- Redis, Cassandra, MQTT, CDN, dan C++ worker tidak boleh menjadi syarat untuk membaca atau menyelesaikan transaksi inti apabila komponen tersebut sedang tidak tersedia.
- Gunakan layanan terpisah secara bertahap; Django modular monolith adalah langkah transisi yang menjaga batas domain tanpa menambah beban operasi terlalu dini.
