/* Page module loaded on demand by the route. */
import * as runtime from '../main.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function AccountPage() {
  const { setCustomer: setSessionCustomer } = useContext(AdminSessionContext);
  const [customer, setCustomer] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageVisible, setLanguageVisible] = useState(false);
  const [languageClosing, setLanguageClosing] = useState(false);
  const languageCloseTimer = useRef(null);
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('igadget_prefs') || '{}');
      return { theme: 'default', lang: 'id', notif: true, compact: false, ...saved };
    }
    catch { return { theme: 'default', lang: 'id', notif: true, compact: false }; }
  });
  useEffect(() => {
    authApi.current().then((result) => {
      setCustomer(result.data);
      setSessionCustomer(result.data);
      bookingApi.list().then((items) => setBookings(items.data)).catch(() => {});
    }).catch((reason) => { if (reason.status !== 401 && reason.status !== 403) setError(reason.message); }).finally(() => setLoading(false));
  }, []);
  function savePrefs(next) {
    const value = { ...prefs, ...next };
    setPrefs(value);
    try { localStorage.setItem('igadget_prefs', JSON.stringify(value)); } catch {}
    document.documentElement.setAttribute('data-theme', value.theme);
    document.documentElement.style.colorScheme = value.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-reduce-motion', value.compact ? '1' : '0');
    document.documentElement.setAttribute('data-hide-promo-dot', value.notif ? '0' : '1');
    document.documentElement.setAttribute('data-lang', value.lang);
    if (typeof window.igadgetApplyLanguage === 'function') window.igadgetApplyLanguage(value.lang);
    setSavedNotice(value.lang === 'en' ? 'Settings saved.' : 'Pengaturan sistem disimpan.');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }
  function toggleLanguageMenu() {
    if (languageOpen) {
      setLanguageOpen(false);
      setLanguageClosing(true);
      languageCloseTimer.current = window.setTimeout(() => { setLanguageVisible(false); setLanguageClosing(false); }, 150);
    } else {
      if (languageCloseTimer.current) window.clearTimeout(languageCloseTimer.current);
      setLanguageVisible(true);
      setLanguageClosing(false);
      setLanguageOpen(true);
    }
  }
  async function logout() {
    setBusy(true);
    try { await authApi.logout(); window.location.href = routeHref('home'); }
    catch (reason) { setError(reason.message); setBusy(false); }
  }
  const stats = { total: bookings.length, pending: bookings.filter((item) => item.status === 'pending').length, approved: bookings.filter((item) => item.status === 'approved').length };
  const verificationLabel = ({ belum: 'Belum diverifikasi', menunggu: 'Menunggu pemeriksaan', terverifikasi: 'Terverifikasi', ditolak: 'Perlu pemeriksaan ulang' })[customer?.status_kyc] || 'Belum diverifikasi';
  const initial = customer?.full_name?.trim()?.[0]?.toLocaleUpperCase('id-ID') || 'U';
  const dateText = (value) => value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value.slice(0,10)}T00:00:00`)) : 'Jadwal belum tersedia';
  const deliveryText = (value) => value === 'delivery' ? 'Diantar' : 'Ambil di outlet';
  const paymentText = (value) => value === 'qris' ? 'QRIS' : 'COD';
  return <SiteShell view="account" isAdmin={customer?.role === 'admin'}><main className="page-shell app-page">
    {loading ? <LoadingState label="Memuat akun" variant="profile" /> : null}
    {!loading && !customer ? <><div className="account-guest account-guest-rich"><article className="guest-welcome-card"><span className="guest-icon"><i className="fa-solid fa-mobile-screen-button" /></span><p className="eyebrow">SEWA LEBIH PRAKTIS</p><h2>Semua informasi akunmu dalam satu tempat.</h2><p>Perbarui kontak dan pantau pengajuan rental dari halaman akun.</p><a className="button button-primary" href={routeHref('login')}>Masuk atau daftar <i className="fa-solid fa-arrow-right" /></a></article><div className="guest-auth-cards"><article className="form-card"><span className="account-card-icon"><i className="fa-solid fa-right-to-bracket" /></span><h2>Sudah punya akun?</h2><p>Masuk untuk melanjutkan.</p><a className="button button-primary" href={routeHref('login')}>Masuk</a></article><article className="form-card"><span className="account-card-icon light"><i className="fa-solid fa-user-plus" /></span><h2>Belum terdaftar?</h2><p>Buat akun pelanggan iGadget Phone.</p><a className="button button-light-blue" href={routeHref('register')}>Daftar akun</a></article></div></div>{error && <p className="form-error" role="alert">{error}</p>}</> : null}
    {!loading && customer && <>
      <section className="account-profile-hero"><div className="account-avatar-large">{customer.profile_photo ? <img src={assetUrl(customer.profile_photo)} alt="" /> : initial}</div><div className="account-profile-copy"><span className="account-role-chip"><i className="fa-solid fa-circle-check" /> {customer.role === 'admin' ? 'Administrator' : 'Pelanggan iGadget'}</span><h2>{customer.full_name}</h2><p>{customer.phone || `@${customer.username}`} {customer.role !== 'admin' && (customer.wa_verified ? '· WhatsApp terverifikasi' : '· WhatsApp belum terverifikasi')}</p></div><button className="account-profile-action" type="button" onClick={() => { const panel = document.getElementById('pengaturan-akun'); if (panel) { panel.open = true; panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}>Pengaturan akun <i className="fa-solid fa-arrow-right" /></button></section>
      <section className="account-stat-grid" aria-label="Ringkasan booking"><article className="account-stat-card"><span className="account-stat-icon blue"><i className="fa-solid fa-calendar-days" /></span><div><small>Total booking</small><strong>{stats.total}</strong></div></article><article className="account-stat-card"><span className="account-stat-icon amber"><i className="fa-regular fa-clock" /></span><div><small>Menunggu</small><strong>{stats.pending}</strong></div></article><article className="account-stat-card"><span className="account-stat-icon green"><i className="fa-solid fa-circle-check" /></span><div><small>Disetujui</small><strong>{stats.approved}</strong></div></article></section>
      <section className="account-actions-grid" aria-label="Akses cepat">{customer.role === 'admin' ? <><a className="account-action-card" href={routeHref('admin')}><span className="account-action-icon"><i className="fa-solid fa-gauge-high" /></span><span><b>Dashboard admin</b><small>Buka ringkasan dan pengelolaan</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={`${routeHref('admin')}#bookingList`}><span className="account-action-icon purple"><i className="fa-solid fa-calendar-check" /></span><span><b>Kelola booking</b><small>Periksa dan ubah status</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('units')}><span className="account-action-icon amber"><i className="fa-solid fa-mobile-screen-button" /></span><span><b>Lihat katalog</b><small>Pratinjau unit pelanggan</small></span><i className="fa-solid fa-chevron-right" /></a></> : <><a className="account-action-card" href={routeHref('units')}><span className="account-action-icon"><i className="fa-solid fa-mobile-screen-button" /></span><span><b>Jelajahi unit</b><small>Lihat koleksi iPhone</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('booking')}><span className="account-action-icon purple"><i className="fa-solid fa-calendar-plus" /></span><span><b>Booking baru</b><small>Pilih unit yang tersedia</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('promos')}><span className="account-action-icon amber"><i className="fa-solid fa-ticket" /></span><span><b>Lihat promo</b><small>Cek penawaran aktif</small></span><i className="fa-solid fa-chevron-right" /></a></>}</section>
      {customer.role !== 'admin' && !customer.wa_verified && <section className="form-card account-verification-card" id="verifikasi-wa"><div className="account-card-icon"><i className="fa-brands fa-whatsapp" /></div><h2>Verifikasi Nomor WhatsApp</h2><p><span className="status-pill status-pending">Belum diverifikasi</span></p><p>Wajib verifikasi nomor WhatsApp menggunakan kode OTP sebelum mengajukan booking.</p><a className="button button-primary" href={routeHref('whatsapp')}>Verifikasi Nomor WA <i className="fa-solid fa-arrow-right" /></a></section>}
      {customer.role !== 'admin' && customer.status_kyc !== 'terverifikasi' && <section className="form-card account-verification-card" id="verifikasi"><div className="account-card-icon light"><i className="fa-solid fa-user-shield" /></div><h2>Verifikasi e-KTP &amp; Wajah</h2><p><span className={`status-pill ${customer.status_kyc === 'ditolak' ? 'status-rejected' : 'status-pending'}`}>{verificationLabel}</span></p>{customer.status_kyc === 'menunggu' ? <><p>Pengajuan e-KTP &amp; wajah Anda sedang menunggu peninjauan admin.</p><a className="button button-light-blue" href={routeHref('kyc')}>Lihat status verifikasi <i className="fa-solid fa-arrow-right" /></a></> : <><p>Lakukan verifikasi e-KTP dan wajah di halaman verifikasi untuk mengaktifkan fitur booking.</p>{customer.status_kyc === 'ditolak' && customer.catatan_kyc && <p><b>Catatan admin:</b> {customer.catatan_kyc}</p>}<a className="button button-primary" href={routeHref('kyc')}>Verifikasi Wajah &amp; e-KYC <i className="fa-solid fa-arrow-right" /></a></>}</section>}

      <details className="account-settings-dropdown" id="pengaturan-akun"><summary className="account-settings-summary"><span className="account-settings-summary-icon"><i className="fa-solid fa-sliders" /></span><span className="account-settings-summary-copy"><b>Pengaturan akun</b><small>Informasi pribadi, foto profil, dan kontak</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-grid"><ProfileEditor customer={customer} onSave={(updated) => { setCustomer(updated); setSessionCustomer(updated); }} /><article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-solid fa-shield-halved" /></span><h2>Keamanan akun</h2><p>Jaga kerahasiaan kata sandi dan jangan bagikan kode masuk kepada orang lain.</p><p>Jika perlu bantuan akses akun, hubungi admin iGadget Phone.</p><a className="button button-light-blue" href={routeHref('home')}>Kembali ke beranda</a></article></div></div></details>

      <details className="account-settings-dropdown" id="pengaturan-sistem" style={{ marginTop: 17 }}><summary className="account-settings-summary"><span className="account-settings-summary-icon system-summary-icon"><i className="fa-solid fa-gear" /></span><span className="account-settings-summary-copy"><b>Pengaturan sistem</b><small>Bahasa, tema tampilan, dan preferensi lainnya</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="sys-settings-grid"><div className="form-card account-form-card" style={{ margin: 0 }}><span className="account-card-icon"><i className="fa-solid fa-globe" /></span><h2>Bahasa &amp; Tema</h2><p>Sesuaikan tampilan dan bahasa aplikasi sesuai kenyamanan Anda.</p><label className="sys-language-label">Bahasa aplikasi<span className="sys-lang-control"><button type="button" className="sys-lang-trigger" aria-haspopup="listbox" aria-expanded={languageOpen} onClick={toggleLanguageMenu}><span>{prefs.lang === 'en' ? 'English' : 'Bahasa Indonesia'}</span><i className="fa-solid fa-chevron-down" /></button>{languageVisible && <span className={`sys-lang-menu ${languageClosing ? 'is-closing' : 'is-opening'}`}><button type="button" role="option" aria-selected={prefs.lang === 'id'} onClick={() => { savePrefs({ lang: 'id' }); toggleLanguageMenu(); }}>Bahasa Indonesia</button><button type="button" role="option" aria-selected={prefs.lang === 'en'} onClick={() => { savePrefs({ lang: 'en' }); toggleLanguageMenu(); }}>English</button></span>}</span></label><div className="sys-theme-group"><span className="sys-field-label">Tema tampilan</span><div className="sys-theme-options" role="radiogroup" aria-label="Pilih tema">{[['default','fa-circle-half-stroke','Default'],['light','fa-sun','Terang'],['dark','fa-moon','Gelap']].map(([theme,icon,label]) => <button key={theme} type="button" className={`sys-theme-btn ${prefs.theme === theme ? 'is-active' : ''}`} aria-checked={prefs.theme === theme} role="radio" onClick={() => savePrefs({ theme })}><i className={`fa-solid ${icon}`} /><span>{label}</span></button>)}</div></div></div><div className="form-card account-form-card" style={{ margin: 0 }}><span className="account-card-icon light"><i className="fa-solid fa-sliders" /></span><h2>Preferensi lainnya</h2><p>Pengaturan tambahan untuk notifikasi dan performa halaman.</p><label className="sys-toggle-row"><span><b>Notifikasi promo &amp; status</b><small>Tampilkan penanda info promo aktif di header</small></span><input type="checkbox" checked={prefs.notif} onChange={(event) => savePrefs({ notif: event.target.checked })} /></label><label className="sys-toggle-row"><span><b>Mode hemat animasi</b><small>Kurangi efek transisi untuk perangkat lebih ringan</small></span><input type="checkbox" checked={prefs.compact} onChange={(event) => savePrefs({ compact: event.target.checked })} /></label><p className="sys-save-status" aria-live="polite">{savedNotice}</p></div></div></div></details>

      <details className="account-history-dropdown" id="riwayat"><summary className="account-history-summary"><span className="account-settings-summary-icon history-summary-icon"><i className="fa-solid fa-clock-rotate-left" /></span><span className="account-settings-summary-copy"><b>{customer.role === 'admin' ? 'Booking terbaru' : 'Riwayat booking'}</b><small>{customer.role === 'admin' ? 'Pengajuan pelanggan yang tercatat di sistem' : 'Daftar pengajuan dan status rental Anda'}</small></span><span className="history-count">{bookings.length}</span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-history-content"><section className="history-section account-history-section">{bookings.length ? <div className="table-wrap"><table><thead><tr><th>Kode booking</th>{customer.role === 'admin' && <th>Pelanggan</th>}<th>Unit &amp; lokasi</th><th>Jadwal</th><th>Total</th><th>Status</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.id}><td><b>{booking.booking_code}</b><small>{dateText(booking.created_at)}</small></td>{customer.role === 'admin' && <td>{booking.renter_name}<small>{booking.renter_phone}</small></td>}<td>{booking.unit_name}<small>{booking.district}{booking.village ? ` · ${booking.village}` : ''} · {deliveryText(booking.delivery_method)}{booking.shipping_fee > 0 ? ` (Ongkir ${rupiah(booking.shipping_fee)})` : ''}</small></td><td>{dateText(booking.start_date)}{booking.start_time ? ` · ${String(booking.start_time).slice(0,5)}` : ''}<small>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}{booking.bonus_duration_value ? ` + bonus ${booking.bonus_duration_value} ${booking.bonus_duration_unit === 'hour' ? 'jam' : 'hari'}` : ''}</small></td><td>{rupiah(booking.estimated_total)}<small>{paymentText(booking.payment_method)} · {booking.payment_status === 'paid' ? 'Lunas' : 'Belum bayar'}{booking.discount_amount > 0 ? ` · Diskon ${rupiah(booking.discount_amount)}` : ''}{customer.role !== 'admin' && booking.payment_method === 'qris' && booking.payment_status !== 'paid' && <> · <a href={routeHref('qris', { code: booking.booking_code })}>Bayar QRIS</a></>}</small></td><td><span className={`status-pill status-${booking.status}`}>{booking_status(booking.status)}</span></td></tr>)}</tbody></table></div> : <div className="empty-state account-empty-history"><i className="fa-regular fa-calendar" /><h2>{customer.role === 'admin' ? 'Belum ada booking masuk' : 'Belum ada booking'}</h2><p>{customer.role === 'admin' ? 'Booking pelanggan akan tercatat di sini.' : 'Booking yang Anda ajukan akan muncul di sini.'}</p>{customer.role !== 'admin' && <a className="button button-primary" href={routeHref('units')}>Jelajahi unit</a>}</div>}</section></div></details>

      <details className="account-settings-dropdown account-info-dropdown"><summary className="account-settings-summary"><span className="account-settings-summary-icon about-summary-icon"><i className="fa-solid fa-circle-info" /></span><span className="account-settings-summary-copy"><b>Tentang iGadget Phone</b><small>Layanan rental iPhone di Sumenep</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-about-content"><h2>Rental iPhone lebih praktis</h2><p>iGadget Phone membantu Anda menyewa iPhone untuk liburan, acara, pekerjaan, dan membuat konten di Sumenep.</p><div className="account-about-points"><span><i className="fa-solid fa-mobile-screen-button" /> Pilihan unit iPhone</span><span><i className="fa-solid fa-calendar-check" /> Jadwal rental fleksibel</span><span><i className="fa-solid fa-truck-fast" /> Ambil di outlet atau minta pengantaran</span></div><a className="small-button account-about-link" href={routeHref('units')}>Lihat unit tersedia <i className="fa-solid fa-arrow-right" /></a></div></div></details>
      <details className="account-settings-dropdown account-info-dropdown"><summary className="account-settings-summary"><span className="account-settings-summary-icon help-summary-icon"><i className="fa-regular fa-circle-question" /></span><span className="account-settings-summary-copy"><b>Bantuan</b><small>Jawaban cepat dan kontak dukungan</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-help-content"><details className="account-help-faq"><summary>Bagaimana cara membuat booking?</summary><p>Pilih unit, tentukan jadwal dan durasi, lengkapi lokasi, lalu kirim booking. Statusnya dapat dilihat di menu Riwayat booking.</p></details><details className="account-help-faq"><summary>Bagaimana mengetahui booking disetujui?</summary><p>Buka halaman Booking atau Riwayat booking. Status akan diperbarui setelah admin meninjau pengajuan Anda.</p></details><details className="account-help-faq"><summary>Bagaimana menghubungi admin?</summary><p>Hubungi tim iGadget Phone melalui WhatsApp atau buka pusat bantuan untuk informasi lebih lanjut.</p></details><div className="account-help-actions"><a className="small-button" href={routeHref('help')}><i className="fa-solid fa-book-open" /> Pusat bantuan</a><a className="small-button primary-small" href={routeHref('help')}><i className="fa-brands fa-whatsapp" /> Chat WhatsApp</a></div></div></div></details>
      <details className="account-logout-dropdown" id="keluar-akun"><summary className="account-settings-summary"><span className="account-settings-summary-icon logout-summary-icon"><i className="fa-solid fa-arrow-right-from-bracket" /></span><span className="account-settings-summary-copy"><b>Keluar dari akun</b><small>Akhiri sesi atau ganti ke akun lain</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-logout-panel"><p>Yakin ingin keluar dari sesi saat ini? Anda dapat masuk kembali kapan saja.</p><button className="logout-cta-button" type="button" disabled={busy} onClick={logout}><i className="fa-solid fa-arrow-right-from-bracket" /><span>{busy ? 'Keluar...' : 'Keluar sekarang'}</span></button></div>{error && <p className="form-error" role="alert">{error}</p>}</div></details>
    </>}
  </main></SiteShell>;
}


function ProfileEditor({ customer, onSave }) {
  const [profileMessage, setProfileMessage] = useState('');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(customer.profile_photo ? assetUrl(customer.profile_photo) : '');
  const [fileLabel, setFileLabel] = useState('Klik untuk memilih foto (JPG, PNG, atau WebP)');
  const [changePhoneOpen, setChangePhoneOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  function previewFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileLabel(`Foto baru siap disimpan (${file.name}). Klik "Simpan perubahan".`);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setProfileMessage('');
    try {
      const result = await authApi.updateProfile(new FormData(event.currentTarget));
      onSave(result.data);
      if (result.data.profile_photo) { setPreview(assetUrl(result.data.profile_photo)); setFileLabel('Foto profil tersimpan.'); }
      setProfileMessage('Profil tersimpan.');
    } catch (error) { setProfileMessage(error.message); }
    finally { setBusy(false); }
  }
  async function sendPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.sendOtp(newPhone);
      setOtpSent(true); setDevOtp(result.dev_otp || ''); setPhoneMessage(result.message);
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  async function verifyPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.verifyOtp(otp);
      onSave(result.data); setNewPhone(''); setOtp(''); setOtpSent(false); setDevOtp(''); setChangePhoneOpen(false);
      setPhoneMessage('Nomor WhatsApp berhasil disimpan dan diverifikasi.');
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  return <>
    <form className="form-card account-form-card" onSubmit={submit} encType="multipart/form-data">
      <span className="account-card-icon"><i className="fa-regular fa-id-card" /></span><h2>Informasi pribadi</h2><p>Perbarui nama dan foto profil akun Anda.</p>
      <label className="profile-upload-card" htmlFor="profilePhotoUpload"><input id="profilePhotoUpload" className="profile-photo-input-hidden" type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" onChange={previewFile} /><span className="profile-upload-avatar-wrap">{preview ? <img className="profile-photo-preview" src={preview} alt="Foto profil Anda" /> : <span className="profile-photo-preview profile-photo-placeholder"><i className="fa-regular fa-user" /></span>}<span className="profile-avatar-badge" aria-hidden="true"><i className="fa-solid fa-camera" /></span></span><span className="profile-upload-info"><b>Ubah Foto Profil</b><small>{fileLabel}</small><span className="profile-upload-cta"><i className="fa-solid fa-cloud-arrow-up" /> Pilih Foto Baru</span></span></label>
      <label>Nama lengkap<input name="full_name" defaultValue={customer.full_name} required maxLength="120" /></label>
      <label>Username<input value={customer.username} disabled readOnly /></label>
      {customer.role !== 'admin' && <label>Nomor WhatsApp<input value={customer.phone || 'Belum ditambahkan'} disabled readOnly /></label>}
      {profileMessage && <p className={profileMessage === 'Profil tersimpan.' ? 'notice notice-success' : 'form-error'} role="status">{profileMessage}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan perubahan'}</button>
    </form>
    {customer.role !== 'admin' && <section className="form-card account-form-card account-wa-change-card">
      <span className="account-card-icon light"><i className="fa-brands fa-whatsapp" /></span><h2>Nomor WhatsApp</h2>
      <p>{customer.wa_verified ? 'Nomor saat ini sudah diverifikasi.' : 'Verifikasi nomor WhatsApp untuk mengaktifkan booking.'}</p>
      <div className="account-wa-current"><span>Nomor terdaftar</span><b>{customer.phone || 'Belum ditambahkan'}</b><small>{customer.wa_verified ? 'Terverifikasi' : 'Belum terverifikasi'}</small></div>
      {!changePhoneOpen ? <button className="button button-light-blue" type="button" onClick={() => { setChangePhoneOpen(true); setNewPhone(customer.wa_verified ? '' : customer.phone || ''); setPhoneMessage(''); }}>Ganti nomor WhatsApp</button> : <>
        <form className="flow-form account-wa-change-form" onSubmit={sendPhoneCode}><label>Nomor WhatsApp baru<input type="tel" inputMode="tel" autoComplete="tel" required value={newPhone} onChange={(event) => setNewPhone(event.target.value)} placeholder="08xxxxxxxxxx" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Mengirim...' : 'Kirim kode OTP'}</button></form>
        {otpSent && <form className="flow-form account-wa-change-form" onSubmit={verifyPhoneCode}><label>Kode OTP<input required inputMode="numeric" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digit kode" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Memverifikasi...' : 'Verifikasi dan simpan nomor'}</button></form>}
        {devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}
        <button className="button button-quiet" type="button" onClick={() => { setChangePhoneOpen(false); setOtpSent(false); setOtp(''); setDevOtp(''); setPhoneMessage(''); }}>Batal</button>
      </>}
      {phoneMessage && <p className={phoneMessage.includes('berhasil') ? 'notice notice-success' : 'notice-box'} role="status">{phoneMessage}</p>}
    </section>}
  </>;
}


export default AccountPage;
