import { Icon } from './icons.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { adminApi, apiUrl, assetUrl, authApi, bookingApi, rupiah } from './api.js';
import { useAppDialog } from './dialogs.jsx';

const bookingLabels = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', completed: 'Selesai', cancelled: 'Dibatalkan' };
const kycLabels = { belum: 'Belum', menunggu: 'Menunggu', terverifikasi: 'Terverifikasi', ditolak: 'Ditolak' };
const statusValues = Object.entries(bookingLabels);
const paymentValues = [['unpaid','Belum bayar'],['pending_verification','Menunggu cek bukti'],['paid','Lunas']];

function useRevealWhenVisible(selector, dependencies) {
  useEffect(() => {
    const sections = document.querySelectorAll(selector);
    if (!('IntersectionObserver' in window)) {
      sections.forEach((section) => section.classList.add('is-chart-visible'));
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-chart-visible');
      observer.unobserve(entry.target);
    }), { threshold: 0.18 });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, dependencies);
}

function shortDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('id-ID', withTime ? { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' } : { day:'numeric', month:'short', year:'numeric' }).format(date);
}

function AdminSectionHeading({ eyebrow, title, count, description }) {
  return <div className="section-heading admin-section-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2>{description && <p className="admin-section-description">{description}</p>}</div>{count !== undefined && <span className="history-count">{count}</span>}</div>;
}

function UnitForm({ unit, onSave, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [imageName, setImageName] = useState('');
  const [imagePreview, setImagePreview] = useState(unit?.image_path ? assetUrl(unit.image_path) : '');
  const [imageError, setImageError] = useState('');
  const imageInput = React.useRef(null);
  useEffect(() => () => { if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview); }, [imagePreview]);
  return <form className="form-card admin-editor-card" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget); form.set('kind','unit');
    if (!unit && !form.get('unit_image')?.size) { setImageError('Pilih foto unit sebelum menyimpan.'); return; }
    if (unit) form.set('id',String(unit.id));
    setBusy(true);
    try { await onSave(form); } finally { setBusy(false); }
  }}>
    <h2>{unit ? 'Ubah unit' : 'Tambah unit'}</h2>
    <div className="admin-image-upload-field"><span className="admin-image-upload-title">Foto unit <small>{unit ? 'Pilih foto baru untuk mengganti foto saat ini.' : 'JPG, PNG, atau WebP'}</small></span><label className="admin-image-upload" htmlFor="adminUnitImage"><span className="admin-image-upload-preview">{imagePreview ? <img src={imagePreview} alt="Pratinjau foto unit"/> : <Icon className="fa-regular fa-image"/>}</span><span className="admin-image-upload-copy"><b>{imageName || (unit?.image_path ? 'Foto unit saat ini' : 'Belum ada foto dipilih')}</b><small>{imageName ? 'Foto baru siap diunggah' : 'Pilih gambar dari perangkat Anda'}</small><span className="admin-image-upload-button"><Icon className="fa-solid fa-arrow-up-from-bracket"/> Pilih foto</span></span><input ref={imageInput} id="adminUnitImage" type="file" name="unit_image" accept="image/jpeg,image/png,image/webp" onChange={(event) => {const file=event.target.files?.[0];setImageError('');if(file){setImageName(file.name);setImagePreview(URL.createObjectURL(file));}}}/></label>{imageError && <small className="admin-image-upload-error" role="alert">{imageError}</small>}</div>
    <label>Nama model<input name="name" maxLength="100" defaultValue={unit?.name || ''} required /></label>
    <div className="form-grid"><label>Seri<select name="series" defaultValue={unit?.series || 'Basic'}><option value="Basic">Basic</option><option value="Pro">Pro</option></select></label><label>Warna<input name="color" maxLength="50" defaultValue={unit?.color || ''} /></label><label>Penyimpanan<input name="storage" maxLength="30" placeholder="128 GB" defaultValue={unit?.storage || ''} /></label><label>Jumlah stok<input name="stock_quantity" type="number" min="0" max="100000" defaultValue={unit?.stock_quantity ?? 1} required /></label></div>
    <div className="form-grid admin-rate-grid">{[['rate_1h','Harga 1 jam'],['rate_6h','Harga 6 jam'],['rate_12h','Harga 12 jam'],['daily_rate','Harga 24 jam / 1 hari']].map(([key,label]) => <label key={key}>{label}<input name={key} type="number" min="0" max="100000000" defaultValue={unit?.[key] ?? 0} required={key === 'daily_rate'} /></label>)}</div>
    <label>Deskripsi<textarea name="description" rows="3" maxLength="500" defaultValue={unit?.description || ''} /></label>
    <div className="admin-editor-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan…' : unit ? 'Simpan perubahan' : 'Tambah unit'}</button>{unit && <button className="button button-quiet" type="button" onClick={onCancel}>Batal</button>}</div>
  </form>;
}

function PromoForm({ promo, onSave, onCancel }) {
  const [busy, setBusy] = useState(false);
  return <form className="form-card admin-editor-card" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget); form.set('kind','promo');
    if (promo) form.set('id',String(promo.id));
    try { await onSave(form); } finally { setBusy(false); }
  }}>
    <h2>{promo ? 'Ubah promo' : 'Tambah promo'}</h2>
    <label>Nama promo<input name="title" maxLength="140" defaultValue={promo?.title || ''} required /></label>
    <label>Deskripsi<textarea name="description" rows="4" maxLength="3000" defaultValue={promo?.description || ''} required /></label>
    <div className="form-grid"><label>Jenis promo<select name="promo_type" defaultValue={promo?.promo_type || 'special'}><option value="discount">Potongan harga</option><option value="bonus">Bonus durasi</option><option value="shipping">Gratis ongkir</option><option value="special">Penawaran khusus</option></select></label><label>Kode voucher<input name="voucher_code" maxLength="40" defaultValue={promo?.voucher_code || ''} placeholder="Contoh: HEMAT20" autoCapitalize="characters"/><small>Kosongkan bila promo tidak perlu kode.</small></label><label>Nilai promo<input name="promo_value" maxLength="80" defaultValue={promo?.promo_value || ''} placeholder="Diskon: 20% atau 25000 · Bonus: 1 Jam"/><small>Diskon isi persentase/nominal, bonus isi durasi. Gratis ongkir tidak memerlukan nilai.</small></label><label>Minimal subtotal sewa<input name="min_booking_amount" type="number" min="0" defaultValue={promo?.min_booking_amount ?? 0} placeholder="0 = tanpa minimum"/></label><label>Maksimal potongan<input name="max_discount" type="number" min="1" defaultValue={promo?.max_discount ?? ''} placeholder="Kosong = tanpa batas"/></label><label>Kuota penggunaan<input name="usage_limit" type="number" min="1" defaultValue={promo?.usage_limit ?? ''} placeholder="Kosong = tanpa batas"/></label><label>Batas per akun<input name="per_user_limit" type="number" min="1" max="100" defaultValue={promo?.per_user_limit ?? 1}/></label><label>Seri unit<select name="eligible_series" defaultValue={promo?.eligible_series?.[0] || ''}><option value="">Semua seri</option><option value="Basic">Basic saja</option><option value="Pro">Pro saja</option></select></label><label>Mulai<input name="starts_on" type="date" defaultValue={promo?.starts_on || ''} /></label><label>Berakhir<input name="ends_on" type="date" defaultValue={promo?.ends_on || ''} /></label></div><label className="admin-promo-first-booking"><input name="first_booking_only" type="checkbox" defaultChecked={promo?.first_booking_only || false}/> Khusus booking pertama pelanggan</label>
    <div className="admin-editor-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan…' : promo ? 'Simpan perubahan' : 'Tambah promo'}</button>{promo && <button className="button button-quiet" type="button" onClick={onCancel}>Batal</button>}</div>
  </form>;
}

function AdminPageView({ SiteShell, LoadingState, routeHref, RentalTimer }) {
  const { confirm } = useAppDialog();
  const [customer, setCustomer] = useState(null);
  const [data, setData] = useState({ bookings: [], catalog: { units: [], promos: [], shipping_rates: [] }, users: [], report: null });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [section, setSection] = useState(new URLSearchParams(window.location.search).get('section') || 'overview');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingSection, setBookingSection] = useState('queue');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [bookingPaymentFilter, setBookingPaymentFilter] = useState('all');
  const [bookingMethodFilter, setBookingMethodFilter] = useState('all');
  const [bookingDateFrom, setBookingDateFrom] = useState('');
  const [bookingDateTo, setBookingDateTo] = useState('');
  const [bookingSort, setBookingSort] = useState('newest');
  const [userSearch, setUserSearch] = useState('');
  const [userView, setUserView] = useState(() => new URLSearchParams(window.location.search).get('users_view') === 'kyc' ? 'kyc' : 'directory');
  const [userRole, setUserRole] = useState('all');
  const [kycFilter, setKycFilter] = useState('all');
  const [unitSearch, setUnitSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [shippingSearch, setShippingSearch] = useState('');
  const [shippingFilter, setShippingFilter] = useState('all');
  const [editUnit, setEditUnit] = useState(null);
  const [editPromo, setEditPromo] = useState(null);

  useRevealWhenVisible('.admin-area-report.admin-chart-motion', [section, data.report]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    authApi.current().then(async (me) => {
      if (!active) return;
      setCustomer(me.data);
      if (me.data.role !== 'admin') return;
      const labels = ['booking', 'katalog', 'pengguna', 'laporan'];
      const results = await Promise.allSettled([bookingApi.list(), adminApi.catalog(), adminApi.users(), adminApi.report()]);
      if (!active) return;
      setData((previous) => ({
        bookings: results[0].status === 'fulfilled' ? results[0].value.data || [] : previous.bookings,
        catalog: results[1].status === 'fulfilled' ? results[1].value.data : previous.catalog,
        users: results[2].status === 'fulfilled' ? results[2].value.data || [] : previous.users,
        report: results[3].status === 'fulfilled' ? results[3].value.data : previous.report,
      }));
      const failedSections = results.flatMap((result, index) => result.status === 'rejected' ? [labels[index]] : []);
      setError(failedSections.length ? `Data ${failedSections.join(', ')} belum dapat dimuat. Coba perbarui setelah layanan API pulih.` : '');
    }).catch((reason) => { if (active) setError(reason.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  async function mutate(action) {
    setError('');
    try { await action(); setRefresh((value) => value + 1); }
    catch (reason) { setError(reason.message); }
  }
  function navigateSection(next, subsection) {
    setSection(next); setEditUnit(null); setEditPromo(null);
    if (next === 'users' && subsection) setUserView(subsection);
    window.history.replaceState({}, '', routeHref('admin', { section: next, users_view: next === 'users' && subsection === 'kyc' ? 'kyc' : '' }));
  }
  function changeUserView(view) {
    setUserView(view); setUserRole('all');
    window.history.replaceState({}, '', routeHref('admin', { section: 'users', users_view: view === 'kyc' ? 'kyc' : '' }));
  }
  function updateBooking(event, booking) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutate(() => bookingApi.adminUpdate(booking.id, { status: form.get('status'), payment_status: form.get('payment_status'), admin_note: form.get('admin_note') }));
  }
  async function setAccountStatus(user, nextStatus) {
    const actions = { suspended: 'menangguhkan sementara', banned: 'memblokir permanen', active: 'mengaktifkan kembali' };
    const accepted = await confirm({ title: nextStatus === 'banned' ? 'Ban akun ini?' : nextStatus === 'suspended' ? 'Suspend akun ini?' : 'Aktifkan akun ini?', message: `Anda akan ${actions[nextStatus]} akun ${user.full_name} (@${user.username}). ${nextStatus === 'banned' || nextStatus === 'suspended' ? 'Pengguna tidak dapat masuk selama status ini berlaku.' : ''} Lanjutkan?`, confirmLabel: nextStatus === 'banned' ? 'Ban akun' : nextStatus === 'suspended' ? 'Suspend' : 'Aktifkan', tone: nextStatus === 'active' ? 'normal' : 'danger' });
    if (!accepted) return;
    mutate(() => adminApi.setUserStatus(user.id, nextStatus));
  }

  const activeBookings = useMemo(() => data.bookings.filter((booking) => ['pending', 'approved'].includes(booking.status)), [data.bookings]);
  const bookingHistory = useMemo(() => data.bookings.filter((booking) => ['completed', 'rejected', 'cancelled'].includes(booking.status)), [data.bookings]);
  const visibleBookings = useMemo(() => data.bookings
    .filter((booking) => {
      const query = `${booking.booking_code} ${booking.renter_name} ${booking.renter_phone} ${booking.unit_name} ${booking.district} ${booking.village}`.toLocaleLowerCase();
      const date = String(booking.start_date || '').slice(0, 10);
      const belongsToSection = bookingSection === 'queue'
        ? ['pending', 'approved'].includes(booking.status)
        : ['completed', 'rejected', 'cancelled'].includes(booking.status);
      return belongsToSection
        && (bookingFilter === 'all' || booking.status === bookingFilter)
        && (bookingPaymentFilter === 'all' || booking.payment_status === bookingPaymentFilter)
        && (bookingMethodFilter === 'all' || booking.delivery_method === bookingMethodFilter)
        && (!bookingDateFrom || date >= bookingDateFrom)
        && (!bookingDateTo || date <= bookingDateTo)
        && (!bookingSearch || query.includes(bookingSearch.toLocaleLowerCase()));
    })
    .sort((a, b) => bookingSort === 'oldest'
      ? new Date(a.created_at || a.start_date) - new Date(b.created_at || b.start_date)
      : bookingSort === 'highest'
        ? Number(b.estimated_total || 0) - Number(a.estimated_total || 0)
        : new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date)),
  [data.bookings, bookingSection, bookingFilter, bookingPaymentFilter, bookingMethodFilter, bookingDateFrom, bookingDateTo, bookingSearch, bookingSort]);
  const visibleUsers = useMemo(() => data.users.filter((user) => (userRole === 'all' || user.role === userRole) && (!userSearch || `${user.full_name} ${user.username} ${user.email} ${user.phone} ${user.nik} ${user.kecamatan} ${user.alamat}`.toLocaleLowerCase().includes(userSearch.toLocaleLowerCase()))), [data.users, userRole, userSearch]);
  const visibleKycUsers = useMemo(() => visibleUsers.filter((user) => user.role === 'customer' && (user.status_kyc !== 'belum' || user.has_kyc_media) && (kycFilter === 'all' || user.status_kyc === kycFilter)), [visibleUsers, kycFilter]);
  const visibleUnits = useMemo(() => data.catalog.units.filter((unit) => {
    const searchMatches = !unitSearch || `${unit.name} ${unit.series} ${unit.color} ${unit.storage}`.toLocaleLowerCase().includes(unitSearch.toLocaleLowerCase());
    const available = Number(unit.available_stock ?? unit.stock_quantity) || 0;
    const filterMatches = unitFilter === 'all'
      || (unitFilter === 'active' && unit.is_active)
      || (unitFilter === 'inactive' && !unit.is_active)
      || (unitFilter === 'low' && unit.is_active && available <= 1);
    return searchMatches && filterMatches;
  }), [data.catalog.units, unitSearch, unitFilter]);
  const pendingBookings = data.bookings.filter((booking) => booking.status === 'pending').length;
  const approvedBookings = data.bookings.filter((booking) => booking.status === 'approved').length;
  const pendingKyc = data.users.filter((user) => user.role === 'customer' && user.status_kyc === 'menunggu').length;
  const verifiedKyc = data.users.filter((user) => user.role === 'customer' && user.status_kyc === 'terverifikasi').length;
  const activeUnits = data.catalog.units.filter((unit) => unit.is_active).length;
  const lowStockUnits = data.catalog.units.filter((unit) => unit.is_active && Number(unit.available_stock ?? unit.stock_quantity) <= 1).length;
  const totalDeviceStock = data.catalog.units.reduce((total, unit) => total + (Number(unit.stock_quantity) || 0), 0);
  const totalAvailableStock = data.catalog.units.reduce((total, unit) => total + (Number(unit.available_stock ?? unit.stock_quantity) || 0), 0);
  const returnsRequested = data.bookings.filter((booking) => booking.status === 'approved' && booking.return_requested_at).length;
  const paymentReview = data.bookings.filter((booking) => booking.payment_status === 'pending_verification').length;
  const shippingRates = data.catalog.shipping_rates || [];
  const activeShippingRates = shippingRates.filter((rate) => rate.is_active);
  const visibleShippingRates = shippingRates.filter((rate) => (shippingFilter === 'all' || (shippingFilter === 'active' ? rate.is_active : !rate.is_active)) && (!shippingSearch || rate.district.toLocaleLowerCase().includes(shippingSearch.toLocaleLowerCase())));
  const avgShippingDistance = activeShippingRates.length ? activeShippingRates.reduce((sum, rate) => sum + (Number(rate.distance_km) || 0), 0) / activeShippingRates.length : 0;
  const areaRows = data.report?.areas || [];
  const maxAreaBookings = Math.max(1, ...areaRows.map((area) => Number(area.total) || 0));

  if (loading) return <SiteShell view="admin" isAdmin={customer?.role === 'admin'}><main className="flow-page admin-page"><LoadingState label="Menyiapkan dashboard admin" variant="list" /></main></SiteShell>;
  if (!customer) return <SiteShell view="admin" isAdmin={customer?.role === 'admin'}><main className="flow-page admin-page"><section className="flow-card"><h1>Masuk untuk membuka dashboard admin.</h1>{error && <p className="form-error" role="alert">{error}</p>}<a className="button button-primary" href={routeHref('login')}>Masuk</a></section></main></SiteShell>;
  if (customer.role !== 'admin') return <SiteShell view="admin" isAdmin={customer?.role === 'admin'}><main className="flow-page admin-page"><section className="flow-card"><h1>Akses admin diperlukan.</h1><p>Halaman ini hanya tersedia untuk akun admin.</p><a className="button button-primary" href={routeHref('home')}>Kembali ke beranda</a></section></main></SiteShell>;

  return <SiteShell view="admin" isAdmin={customer?.role === 'admin'}><main className="flow-page admin-page">
    {error && <p className="form-error" role="alert">{error}</p>}

    {section === 'overview' && <AdminOverview
      bookings={data.bookings}
      units={data.catalog.units}
      report={data.report}
      pendingBookings={pendingBookings}
      approvedBookings={approvedBookings}
      pendingKyc={pendingKyc}
      returnsRequested={returnsRequested}
      paymentReview={paymentReview}
      onNavigate={navigateSection}
    />}

    {section === 'bookings' && <section className="admin-bookings-page" id="bookingList">
      <div className="admin-booking-view-tabs" role="tablist" aria-label="Pilih antrean atau riwayat booking">
        <button type="button" role="tab" aria-selected={bookingSection === 'queue'} className={bookingSection === 'queue' ? 'is-active' : ''} onClick={() => {setBookingSection('queue');setBookingFilter('all');}}><span className="booking-view-icon queue"><Icon className="fa-solid fa-inbox"/></span><span><b>Antrean aktif</b><small>Perlu ditinjau atau sedang disewa</small></span><strong>{activeBookings.length}</strong></button>
        <button type="button" role="tab" aria-selected={bookingSection === 'history'} className={bookingSection === 'history' ? 'is-active' : ''} onClick={() => {setBookingSection('history');setBookingFilter('all');}}><span className="booking-view-icon history"><Icon className="fa-solid fa-clock-rotate-left"/></span><span><b>Riwayat booking</b><small>Selesai, ditolak, atau dibatalkan</small></span><strong>{bookingHistory.length}</strong></button>
      </div>
      <section className="admin-booking-summary" aria-label="Ringkasan booking">
        <article className="blue"><span><Icon className="fa-solid fa-layer-group"/></span><small>Semua booking</small><b>{data.bookings.length}</b><em>Seluruh status</em></article>
        <article className="amber"><span><Icon className="fa-regular fa-clock"/></span><small>Perlu ditinjau</small><b>{pendingBookings}</b><em>Menunggu keputusan</em></article>
        <article className="green"><span><Icon className="fa-solid fa-mobile-screen-button"/></span><small>Sewa berjalan</small><b>{approvedBookings}</b><em>Sudah disetujui</em></article>
        <article className="violet"><span><Icon className="fa-solid fa-arrow-rotate-left"/></span><small>Permintaan kembali</small><b>{returnsRequested}</b><em>Menunggu konfirmasi</em></article>
        <article className="rose"><span><Icon className="fa-solid fa-receipt"/></span><small>Cek pembayaran</small><b>{paymentReview}</b><em>Bukti menunggu verifikasi</em></article>
      </section>
      <section className="admin-booking-filter-panel" aria-label="Filter booking">
        <div className="admin-booking-filter-title"><span><Icon className="fa-solid fa-sliders"/> Filter dan pencarian</span><button type="button" onClick={() => {setBookingSearch('');setBookingFilter('all');setBookingPaymentFilter('all');setBookingMethodFilter('all');setBookingDateFrom('');setBookingDateTo('');setBookingSort('newest');}}>Reset filter</button></div>
        <div className="admin-booking-tools admin-booking-search"><label className="admin-booking-searchbox"><Icon className="fa-solid fa-magnifying-glass"/><input type="search" value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} placeholder="Cari kode, pelanggan, nomor WA, unit, atau kecamatan" autoComplete="off"/></label>
          <select value={bookingFilter} onChange={(event) => setBookingFilter(event.target.value)} aria-label="Filter status booking"><option value="all">Semua status</option>{statusValues.filter(([value]) => bookingSection === 'queue' ? ['pending','approved'].includes(value) : ['completed','rejected','cancelled'].includes(value)).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>
          <select value={bookingPaymentFilter} onChange={(event) => setBookingPaymentFilter(event.target.value)} aria-label="Filter status pembayaran"><option value="all">Semua pembayaran</option>{paymentValues.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>
          <select value={bookingMethodFilter} onChange={(event) => setBookingMethodFilter(event.target.value)} aria-label="Filter metode pengambilan"><option value="all">Semua pengambilan</option><option value="outlet">Ambil di outlet</option><option value="delivery">Antar ke tempat</option></select>
          <select value={bookingSort} onChange={(event) => setBookingSort(event.target.value)} aria-label="Urutkan booking"><option value="newest">Terbaru</option><option value="oldest">Terlama</option><option value="highest">Nilai tertinggi</option></select>
        </div>
        <div className="admin-booking-date-filter"><label>Jadwal mulai dari<input type="date" value={bookingDateFrom} onChange={(event) => setBookingDateFrom(event.target.value)}/></label><label>Sampai<input type="date" value={bookingDateTo} onChange={(event) => setBookingDateTo(event.target.value)}/></label><span><Icon className="fa-solid fa-circle-info"/> Rentang menggunakan tanggal mulai sewa.</span></div>
      </section>
      {visibleBookings.length ? <div className={`admin-bookings ${bookingSection === 'history' ? 'is-history' : 'is-queue'}`}>{visibleBookings.map((booking) => <article className={`booking-admin-card ${bookingSection === 'history' ? 'is-history-card' : ''}`} key={booking.id}>
        <div className="booking-admin-head"><div><b>{booking.booking_code}</b><span>{booking.renter_name} · {booking.renter_phone || 'Nomor tidak tersedia'}</span><small className="admin-booking-created">Diajukan {shortDate(booking.created_at, true)}</small></div><span className={`status-pill status-${booking.status}`}>{bookingLabels[booking.status] || booking.status}</span></div>
        <div className="booking-admin-info"><b>{booking.unit_name}</b><span>{booking.district}{booking.village ? ` · ${booking.village}` : ''} · {shortDate(booking.start_date)}{booking.start_time ? ` ${String(booking.start_time).slice(0,5)}` : ''} · {booking.duration_value} {booking.duration_unit === 'hour' ? 'Jam' : 'Hari'}</span>
          <span>Pengambilan: <b>{booking.delivery_method === 'delivery' ? 'Antar ke Tempat' : 'Ambil di Outlet'}</b>{booking.shipping_fee > 0 ? ` (Ongkir ${rupiah(booking.shipping_fee)})` : ''}{booking.delivery_address ? ` · Alamat: ${booking.delivery_address}` : ''}</span>
          <span>Estimasi <b>{rupiah(booking.estimated_total)}</b>{booking.discount_amount > 0 ? ` (Potongan ${rupiah(booking.discount_amount)})` : ''} · Pembayaran: <b>{booking.payment_method === 'qris' ? 'QRIS' : 'COD'}</b> ({paymentValues.find(([value]) => value === booking.payment_status)?.[1] || booking.payment_status}){booking.payment_proof && <> · <a className="admin-inline-link" href={assetUrl(booking.payment_proof)} target="_blank" rel="noreferrer">Lihat bukti QRIS</a></>}</span>
          {booking.promo_code && <span>Kode promo: <b>{booking.promo_code}</b> · Diskon {rupiah(booking.discount_amount || 0)}</span>}{booking.notes && <p>Catatan pelanggan: {booking.notes}</p>}{booking.admin_note && <p className="admin-booking-note">Catatan admin: {booking.admin_note}</p>}
        </div>
        {(booking.status === 'approved' || booking.status === 'completed') && <BookingTimeline booking={booking}/>}
        {booking.status === 'approved' && <div className="booking-admin-rental-state"><span>Timer sewa: {shortDate(booking.rental_started_at, true)} — {shortDate(booking.due_at, true)}</span>{booking.return_requested_at && <><span className="status-pill status-pending">Pelanggan minta pengembalian</span><button className="small-button primary-small" type="button" onClick={() => mutate(() => bookingApi.adminConfirmReturn(booking.id))}>Konfirmasi unit kembali</button></>}{booking.due_at && <RentalTimer booking={booking} />}</div>}
        <form className="admin-update-form" onSubmit={(event) => updateBooking(event,booking)}><select name="status" defaultValue={booking.status} aria-label="Status booking">{statusValues.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select><select name="payment_status" defaultValue={booking.payment_status} aria-label="Status pembayaran">{paymentValues.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select><input name="admin_note" maxLength="500" placeholder="Catatan admin" defaultValue={booking.admin_note || ''}/><button className="small-button primary-small" type="submit">Simpan</button></form>
      </article>)}</div> : <div className="booking-section-empty"><span><Icon className={`fa-solid ${bookingSection === 'queue' ? 'fa-inbox' : 'fa-clock-rotate-left'}`}/></span><b>{bookingSection === 'queue' ? 'Antrean kosong' : 'Belum ada riwayat booking'}</b><small>{bookingSection === 'queue' ? 'Booking baru atau rental aktif akan muncul di sini.' : 'Booking yang selesai, ditolak, atau dibatalkan akan tersimpan di sini.'}</small>{(bookingSearch || bookingFilter !== 'all' || bookingPaymentFilter !== 'all' || bookingMethodFilter !== 'all' || bookingDateFrom || bookingDateTo) && <button type="button" onClick={() => {setBookingSearch('');setBookingFilter('all');setBookingPaymentFilter('all');setBookingMethodFilter('all');setBookingDateFrom('');setBookingDateTo('');}}>Hapus filter</button>}</div>}
    </section>}

    {section === 'users' && <>
      <nav className="admin-user-view-tabs" role="tablist" aria-label="Daftar pengguna atau verifikasi e-KYC">
        <button type="button" role="tab" aria-selected={userView === 'directory'} className={userView === 'directory' ? 'is-active' : ''} onClick={() => changeUserView('directory')}><Icon className="fa-solid fa-users"/><span>Daftar pengguna</span><b>{data.users.length}</b></button>
        <button type="button" role="tab" aria-selected={userView === 'kyc'} className={userView === 'kyc' ? 'is-active' : ''} onClick={() => changeUserView('kyc')}><Icon className="fa-solid fa-user-shield"/><span>e-KYC</span><b>{pendingKyc} menunggu</b></button>
      </nav>
      {userView === 'directory' ? <section className="stats-grid admin-user-stats"><article><small>Total akun</small><strong>{data.users.length}</strong><span>Semua akun terdaftar</span></article><article><small>Pelanggan</small><strong>{data.users.filter((user) => user.role === 'customer').length}</strong><span>Akun pelanggan</span></article><article><small>Suspend</small><strong>{data.users.filter((user) => user.account_status === 'suspended').length}</strong><span>Penangguhan sementara</span></article><article><small>Banned</small><strong>{data.users.filter((user) => user.account_status === 'banned').length}</strong><span>Akun diblokir</span></article></section> : <section className="stats-grid admin-user-stats"><article><small>Menunggu</small><strong>{pendingKyc}</strong><span>Perlu ditinjau</span></article><article><small>Terverifikasi</small><strong>{verifiedKyc}</strong><span>Identitas lolos pemeriksaan</span></article><article><small>Ditolak</small><strong>{data.users.filter((user) => user.role === 'customer' && user.status_kyc === 'ditolak').length}</strong><span>Perlu perbaikan data</span></article><article><small>Pengajuan masuk</small><strong>{data.users.filter((user) => user.role === 'customer' && user.has_kyc_media).length}</strong><span>Memiliki dokumen e-KYC</span></article></section>}
      <section className="admin-users-card"><AdminSectionHeading eyebrow={userView === 'directory' ? 'PENGELOLAAN AKUN' : 'PEMERIKSAAN IDENTITAS'} title={userView === 'directory' ? 'Daftar pengguna' : 'Verifikasi e-KYC'} count={userView === 'directory' ? `${visibleUsers.length} akun` : `${visibleKycUsers.length} pengajuan`} description={userView === 'directory' ? 'Pantau aktivitas akun pelanggan dan atur aksesnya.' : 'Tinjau informasi dan dokumen identitas pelanggan.'}/>
        <div className="admin-booking-tools admin-booking-search"><Icon className="fa-solid fa-magnifying-glass"/><input type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder={userView === 'directory' ? 'Cari nama, username, email, atau nomor WA' : 'Cari nama, username, email, atau NIK'} autoComplete="off"/>{userView === 'directory' ? <select value={userRole} onChange={(event) => setUserRole(event.target.value)} aria-label="Filter jenis akun"><option value="all">Semua jenis akun</option><option value="customer">Pelanggan</option><option value="admin">Admin</option></select> : <select value={kycFilter} onChange={(event) => setKycFilter(event.target.value)} aria-label="Filter status e-KYC"><option value="all">Semua status e-KYC</option>{Object.entries(kycLabels).filter(([value]) => value !== 'belum').map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>}</div>
        {(userView === 'directory' ? visibleUsers : visibleKycUsers).length ? <div className="admin-user-list">{(userView === 'directory' ? visibleUsers : visibleKycUsers).map((user) => {
          const history = data.bookings.filter((booking) => Number(booking.user_id) === Number(user.id));
          const kycClass = user.status_kyc === 'terverifikasi' ? 'status-approved' : user.status_kyc === 'ditolak' ? 'status-rejected' : user.status_kyc === 'menunggu' ? 'status-pending' : 'status-completed';
          const accountStatus = user.account_status || 'active';
          const accountStatusLabel = accountStatus === 'banned' ? 'Banned' : accountStatus === 'suspended' ? 'Suspend' : 'Aktif';
          return <article className={`admin-user-card ${accountStatus !== 'active' ? `is-${accountStatus}` : ''}`} key={user.id}>
            <div className="admin-user-head"><AdminUserAvatar user={user}/><div className="admin-user-identity"><h3>{user.full_name}</h3><span>@{user.username} · {user.email}</span><small>Akun {user.role === 'admin' ? 'admin' : 'pelanggan'} · Bergabung {shortDate(user.created_at)}</small></div><span className={`status-pill ${user.role === 'admin' ? 'status-completed' : 'status-approved'}`}>{user.role === 'admin' ? 'Admin' : 'Pelanggan'}</span>{userView === 'directory' && <span className={`status-pill account-status-pill ${accountStatus === 'banned' ? 'status-rejected' : accountStatus === 'suspended' ? 'status-pending' : 'status-approved'}`}>{accountStatusLabel}</span>}{userView === 'kyc' && <span className={`status-pill ${kycClass}`}>{kycLabels[user.status_kyc] || user.status_kyc}</span>}</div>
            {userView === 'directory' && <>
              <div className="admin-user-facts"><div><small>WhatsApp</small><b>{user.phone || 'Belum diisi'}</b><span className={`user-verification ${user.wa_verified ? 'is-verified' : ''}`}><Icon className={`fa-solid ${user.wa_verified ? 'fa-circle-check' : 'fa-circle-minus'}`}/> {user.wa_verified ? 'Terverifikasi' : 'Belum diverifikasi'}</span></div><div><small>Aktivitas booking</small><b>{user.booking_count || 0} booking</b><span>Terakhir: {shortDate(user.last_booking) === '—' ? 'Belum pernah booking' : shortDate(user.last_booking)}</span></div><div><small>Pembayaran lunas</small><b>{rupiah(user.paid_total || 0)}</b><span>Akumulasi pembayaran berhasil</span></div></div>
              {user.role === 'customer' && <div className="admin-user-actions"><div><b>Akses akun</b><small>{user.account_status_note || (accountStatus === 'active' ? 'Akun dapat menggunakan layanan.' : accountStatus === 'suspended' ? 'Akses akun ditangguhkan.' : 'Akses akun diblokir.')}</small></div><div className="admin-user-action-buttons">{accountStatus !== 'active' && <button type="button" className="small-button primary-small" onClick={() => setAccountStatus(user,'active')}>Aktifkan</button>}{accountStatus === 'active' && <button type="button" className="small-button" onClick={() => setAccountStatus(user,'suspended')}>Suspend</button>}{accountStatus !== 'banned' && <button type="button" className="small-button danger-small" onClick={() => setAccountStatus(user,'banned')}>Ban</button>}</div></div>}
              <details className="admin-user-booking-history"><summary><span><Icon className="fa-solid fa-clock-rotate-left"/> Riwayat booking ({history.length})</span><span className="history-count">Lihat</span></summary><div className="admin-user-history-list">{history.slice(0,5).map((booking) => <div className="admin-user-history-row" key={booking.id}><div><b>{booking.booking_code} · {booking.unit_name}</b><small>{shortDate(booking.created_at,true)} · {booking.district}</small></div><span className={`status-pill status-${booking.status}`}>{bookingLabels[booking.status]}</span><strong>{rupiah(booking.estimated_total)}</strong></div>)}{!history.length && <div className="empty-inline">Pengguna ini belum memiliki booking.</div>}{history.length > 5 && <small className="admin-history-more">Menampilkan 5 booking terbaru dari {history.length} total.</small>}</div></details>
            </>}
            {userView === 'kyc' && <details className="admin-user-kyc" open><summary><span><Icon className="fa-solid fa-shield-halved"/> Data verifikasi identitas</span><span className={`status-pill ${kycClass}`}>{kycLabels[user.status_kyc] || user.status_kyc}</span></summary><div className="admin-user-kyc-body"><div className="admin-user-kyc-data"><span><b>NIK</b>{user.nik || 'Belum tersedia'}</span><span><b>Tempat, tanggal lahir</b>{[user.birth_place,user.birth_date].filter(Boolean).join(", ") || "Belum tersedia"}</span><span><b>Status perkawinan</b>{user.marital_status || "Belum tersedia"}</span><span><b>Kecamatan</b>{user.kecamatan || 'Belum tersedia'}</span><span><b>Alamat</b>{user.alamat || 'Belum tersedia'}</span><span><b>Indikator wajah awal</b>{user.face_score !== null && user.face_score !== undefined ? `${Number(user.face_score).toFixed(2)}% · bahan tinjauan` : 'Belum tersedia'}</span><span><b>Gerakan kamera</b>{user.liveness_passed === true ? "Terdeteksi · pemeriksaan awal" : user.liveness_passed === false ? "Tidak terdeteksi · tinjau manual" : "Tidak tersedia"}</span><span><b>OCR e-KTP</b>{user.ocr_completed ? "Selesai" : "Belum tersedia"}</span><span><b>Persetujuan pemrosesan</b>{user.kyc_consent_at ? "Direkam saat pengajuan" : "Belum tersedia"}</span>{user.catatan_kyc && <span className="admin-user-note"><b>Catatan verifikasi</b>{user.catatan_kyc}</span>}</div>{user.has_kyc_media ? <div className="kyc-admin-photos">{user.has_ktp && <a className="kyc-admin-photo-item" href={apiUrl(`/admin/users/${user.id}/media/ktp/`)} target="_blank" rel="noreferrer"><img src={apiUrl(`/admin/users/${user.id}/media/ktp/`)} alt={`Foto e-KTP ${user.full_name}`} loading="lazy"/><small>Foto e-KTP</small></a>}{user.has_selfie && <a className="kyc-admin-photo-item" href={apiUrl(`/admin/users/${user.id}/media/selfie/`)} target="_blank" rel="noreferrer"><img src={apiUrl(`/admin/users/${user.id}/media/selfie/`)} alt={`Selfie ${user.full_name}`} loading="lazy"/><small>Selfie wajah</small></a>}</div> : <div className="empty-inline">Belum ada foto e-KTP dan selfie yang dikirim.</div>}{['menunggu','ditolak'].includes(user.status_kyc) && <form className="admin-update-form" onSubmit={(event) => {event.preventDefault();const form=new FormData(event.currentTarget);const button=event.nativeEvent.submitter;mutate(()=>adminApi.updateKyc(user.id,button?.value || 'ditolak',form.get('catatan_kyc')));}}><input name="catatan_kyc" maxLength="255" placeholder="Catatan untuk pelanggan" defaultValue={user.catatan_kyc || ''}/><button className="small-button primary-small" type="submit" value="terverifikasi">Setujui e-KYC</button><button className="small-button" type="submit" value="ditolak">Tolak</button></form>}</div></details>}
          </article>;
        })}</div> : <div className="empty-inline">{userView === 'directory' ? 'Tidak ada pengguna yang sesuai dengan filter.' : 'Tidak ada pengajuan e-KYC yang sesuai dengan filter.'}</div>}
      </section>
    </>}

    {section === 'units' && <div className="admin-unit-dashboard">
      <section className="admin-unit-summary" aria-label="Ringkasan inventaris">
        <article><span className="blue"><Icon className="fa-solid fa-mobile-screen-button"/></span><small>Model terdaftar</small><b>{data.catalog.units.length}</b><em>{activeUnits} model aktif</em></article>
        <article><span className="green"><Icon className="fa-solid fa-boxes-stacked"/></span><small>Unit tersedia</small><b>{totalAvailableStock}</b><em>Dari {totalDeviceStock} unit stok</em></article>
        <article><span className="amber"><Icon className="fa-solid fa-triangle-exclamation"/></span><small>Stok menipis</small><b>{lowStockUnits}</b><em>Aktif dengan stok ≤ 1</em></article>
      </section>
      <div className="admin-columns admin-unit-columns">
        <UnitForm key={editUnit?.id ?? 'new-unit'} unit={editUnit} onSave={(form) => mutate(() => adminApi.saveCatalog(form))} onCancel={() => setEditUnit(null)}/>
        <section className="form-card admin-list-card admin-unit-list-card">
          <AdminSectionHeading eyebrow="KATALOG DAN PERSEDIAAN" title="Inventaris iPhone" count={`${visibleUnits.length} dari ${data.catalog.units.length}`}/>
          <div className="admin-unit-tools"><label><Icon className="fa-solid fa-magnifying-glass"/><input type="search" value={unitSearch} onChange={(event) => setUnitSearch(event.target.value)} placeholder="Cari model, seri, warna, atau kapasitas"/></label><select aria-label="Filter unit" value={unitFilter} onChange={(event) => setUnitFilter(event.target.value)}><option value="all">Semua unit</option><option value="active">Aktif</option><option value="low">Stok menipis</option><option value="inactive">Nonaktif</option></select></div>
          {visibleUnits.length ? <div className="admin-unit-grid">{visibleUnits.map((unit) => {
            const stock = Number(unit.stock_quantity) || 0;
            const available = Math.max(0, Number(unit.available_stock ?? stock) || 0);
            const stockLevel = !available ? 'Habis' : available <= 1 ? 'Menipis' : 'Tersedia';
            const stockPercent = stock ? Math.min(100, Math.round(available / stock * 100)) : 0;
            return <article className="admin-unit-card" key={unit.id}>
              <div className="admin-unit-card-top"><div className="admin-unit-card-image">{unit.image_path ? <img src={assetUrl(unit.image_path)} alt={unit.name} loading="lazy"/> : <Icon className="fa-solid fa-mobile-screen-button"/>}</div><div className="admin-unit-card-identity"><span className={`admin-unit-status ${unit.is_active ? 'is-active' : 'is-inactive'}`}>{unit.is_active ? 'Aktif' : 'Nonaktif'}</span><h3>{unit.name}</h3><p>{[unit.series, unit.color, unit.storage].filter(Boolean).join(' · ') || 'Spesifikasi belum diisi'}</p></div></div>
              <div className="admin-unit-prices"><span><small>1 jam</small><b>{unit.rate_1h > 0 ? rupiah(unit.rate_1h) : '—'}</b></span><span><small>6 jam</small><b>{unit.rate_6h > 0 ? rupiah(unit.rate_6h) : '—'}</b></span><span><small>12 jam</small><b>{unit.rate_12h > 0 ? rupiah(unit.rate_12h) : '—'}</b></span><span><small>24 jam</small><b>{unit.daily_rate > 0 ? rupiah(unit.daily_rate) : '—'}</b></span></div>
              <div className="admin-unit-stock"><div><span>Stok tersedia</span><b>{available} <small>/ {stock} unit</small></b></div><span className={`admin-unit-stock-label ${available <= 1 ? 'is-low' : ''}`}>{stockLevel}</span><i><span style={{width:`${stockPercent}%`}}/></i></div>
              <div className="admin-unit-card-actions"><button className="small-button" type="button" onClick={() => setEditUnit(unit)}><Icon className="fa-solid fa-pen"/> Ubah detail</button><button className="small-button" type="button" onClick={() => mutate(() => adminApi.toggleCatalog('unit',unit.id))}>{unit.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button></div>
            </article>;
          })}</div> : <div className="empty-inline">Tidak ada unit yang cocok dengan pencarian atau filter.</div>}
        </section>
      </div>
    </div>}

    {section === 'promos' && <div className="admin-columns"><PromoForm promo={editPromo} onSave={(form) => mutate(() => adminApi.saveCatalog(form))} onCancel={() => setEditPromo(null)}/><section className="form-card admin-list-card"><AdminSectionHeading eyebrow="PENAWARAN" title="Daftar promo" count={`${data.catalog.promos.length} promo`}/><div className="manage-list">{data.catalog.promos.map((promo) => <div className="manage-row" key={promo.id}><div><b>{promo.title}</b><small>{{discount:'Diskon',bonus:'Bonus durasi',shipping:'Gratis ongkir',special:'Penawaran khusus'}[promo.promo_type] || 'Promo'}{promo.promo_value ? ` · ${promo.promo_value}` : ''} · {promo.is_active ? 'Aktif' : 'Nonaktif'}</small><small>{promo.starts_on ? shortDate(promo.starts_on) : 'Mulai sekarang'} — {promo.ends_on ? shortDate(promo.ends_on) : 'Tanpa batas akhir'}</small><small>{promo.voucher_code ? `Kode: ${promo.voucher_code}` : 'Tanpa kode'} | {promo.usage_count || 0}{promo.usage_limit == null ? '' : `/${promo.usage_limit}`} dipakai | minimum Rp {Number(promo.min_booking_amount || 0).toLocaleString('id-ID')}</small></div><div className="manage-actions"><button className="small-button" type="button" onClick={() => setEditPromo(promo)}>Ubah</button><button className="small-button" type="button" onClick={() => mutate(() => adminApi.toggleCatalog('promo',promo.id))}>{promo.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button></div></div>)}{!data.catalog.promos.length && <div className="empty-inline">Belum ada promo.</div>}</div></section></div>}

    {section === 'areas' && <>
      <section className="stats-grid admin-area-stats" aria-label="Ringkasan tarif pengantaran"><article><small>Total kecamatan</small><strong>{shippingRates.length}</strong><span>Wilayah dalam daftar ongkir</span></article><article><small>Tarif aktif</small><strong>{activeShippingRates.length}</strong><span>Dapat dipilih saat booking</span></article><article><small>Tarif nonaktif</small><strong>{shippingRates.length - activeShippingRates.length}</strong><span>Tidak tersedia untuk pelanggan</span></article><article><small>Rata-rata jarak</small><strong>{avgShippingDistance.toLocaleString('id-ID',{maximumFractionDigits:1})} km</strong><span>Dari tarif yang aktif</span></article></section>
      <section className="form-card admin-shipping-card" id="shippingRates"><AdminSectionHeading title="Tarif pengantaran"/>
        <form onSubmit={(event) => {event.preventDefault();const formData=new FormData(event.currentTarget);const rates=shippingRates.map((rate)=>({...rate,distance_km:formData.get(`distance_${rate.id}`),shipping_fee:formData.get(`fee_${rate.id}`),is_active:formData.get(`active_${rate.id}`)==='1'}));mutate(()=>adminApi.shipping(rates));}}>
          <div className="admin-area-tools"><label className="admin-area-search"><Icon className="fa-solid fa-magnifying-glass"/><input type="search" value={shippingSearch} onChange={(event)=>setShippingSearch(event.target.value)} placeholder="Cari kecamatan…" aria-label="Cari kecamatan"/></label><select value={shippingFilter} onChange={(event)=>setShippingFilter(event.target.value)} aria-label="Filter status tarif"><option value="all">Semua tarif</option><option value="active">Tarif aktif</option><option value="inactive">Tarif nonaktif</option></select></div>
          <div className="admin-shipping-table-wrap"><table className="admin-shipping-table-modern"><thead><tr><th>Kecamatan</th><th>Ongkos kirim</th><th>Status</th></tr></thead><tbody>{visibleShippingRates.map((rate)=><tr key={rate.id}><td><div className="admin-shipping-district"><span><Icon className="fa-solid fa-location-dot"/></span><b>{rate.district}</b></div><input type="hidden" name={`distance_${rate.id}`} value={rate.distance_km}/></td><td><label className="admin-shipping-fee"><span>Rp</span><input type="number" min="0" max="10000000" name={`fee_${rate.id}`} defaultValue={rate.shipping_fee} aria-label={`Ongkos kirim ${rate.district}`}/></label></td><td><label className="admin-shipping-status"><input type="checkbox" name={`active_${rate.id}`} value="1" defaultChecked={rate.is_active} aria-label={`Aktifkan pengantaran ke ${rate.district}`}/><span className="admin-toggle-track"/><small aria-hidden="true"/></label></td></tr>)}</tbody></table>{!visibleShippingRates.length&&<div className="empty-inline">Tidak ada kecamatan yang cocok dengan pencarian.</div>}</div>
          {shippingRates.filter((rate)=>!visibleShippingRates.some((visible)=>visible.id===rate.id)).map((rate)=><div hidden key={rate.id}><input type="hidden" name={`distance_${rate.id}`} value={rate.distance_km}/><input type="hidden" name={`fee_${rate.id}`} value={rate.shipping_fee}/><input type="hidden" name={`active_${rate.id}`} value={rate.is_active?'1':''}/></div>)}
          <div className="admin-shipping-save"><span>Menampilkan {visibleShippingRates.length} dari {shippingRates.length} kecamatan</span><button className="button button-primary" type="submit">Simpan semua tarif</button></div>
        </form>
      </section>
      <section className="form-card admin-area-report admin-chart-motion"><AdminSectionHeading eyebrow="RINGKASAN LOKASI" title="Wilayah booking" count={`${areaRows.length} kecamatan`} description="Jumlah pengajuan berdasarkan kecamatan pelanggan."/>{areaRows.length ? <div className="area-list">{areaRows.map((area,index)=><div className="area-row" key={area.district} style={{'--chart-index':index}}><span className="area-rank">{String(index+1).padStart(2,'0')}</span><div className="area-row-main"><b>{area.district}</b><i><span style={{width:`${Math.round((Number(area.total)||0)/maxAreaBookings*100)}%`}}/></i></div><strong>{Number(area.total).toLocaleString('id-ID')}<small>booking</small></strong></div>)}</div> : <div className="empty-inline">Belum ada data wilayah booking.</div>}</section>
    </>}

    {section === 'analysis' && data.report && <Analysis report={data.report} navigateSection={navigateSection}/>}
  </main></SiteShell>;
}

function AdminOverview({ bookings, units, report, pendingBookings, approvedBookings, pendingKyc, returnsRequested, paymentReview, onNavigate }) {
  const monthly = report?.monthly || [];
  const maxBookings = Math.max(1, ...monthly.map((month) => Number(month.bookings) || 0));
  const maxRevenue = Math.max(1, ...monthly.map((month) => Number(month.revenue) || 0));
  useRevealWhenVisible('.admin-overview .admin-chart-motion', [report]);
  const recentBookings = [...bookings].sort((a, b) => new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date)).slice(0, 5);
  const lowStock = units.filter((unit) => unit.is_active && Number(unit.available_stock ?? unit.stock_quantity) <= 1).slice(0, 4);
  const formatMonth = (month) => new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(month.year, month.month_number - 1, 1));
  const taskCards = [
    ['bookings', 'fa-calendar-check', 'Booking menunggu', pendingBookings, 'Periksa permintaan rental baru', 'blue'],
    ['bookings', 'fa-arrow-rotate-left', 'Pengembalian', returnsRequested, 'Konfirmasi unit yang dikembalikan', 'violet'],
    ['users', 'fa-user-shield', 'Verifikasi e-KYC', pendingKyc, 'Tinjau dokumen pelanggan', 'amber', 'kyc'],
    ['bookings', 'fa-money-bill-transfer', 'Cek pembayaran', paymentReview, 'Bukti bayar menunggu pemeriksaan', 'green'],
  ];
  const shortcuts = [['bookings','fa-list-check','Kelola booking'],['users','fa-users','Pantau pengguna'],['units','fa-mobile-screen-button','Kelola unit'],['promos','fa-ticket','Atur promo'],['areas','fa-truck-fast','Tarif pengantaran'],['analysis','fa-chart-line','Buka laporan']];
  return <div className="admin-overview">
    <section className="admin-overview-banner">
      <div className="admin-overview-banner-copy"><p className="eyebrow">RUANG KENDALI iGADGET</p><h2>Semua operasional rental, dalam kendali.</h2><p>Pantau booking, stok unit, pelanggan, dan pembayaran dari satu dashboard.</p></div>
      <div className="admin-banner-visual"><img src="assets/img/login-video-poster-2.jpg" alt="iPhone dari sisi belakang" loading="lazy"/></div>
    </section>
    <section className="stats-grid admin-overview-stats" aria-label="Statistik utama">
      <article><span className="admin-stat-icon blue"><Icon className="fa-solid fa-calendar-days"/></span><small>Total booking</small><strong>{bookings.length}</strong><span className="admin-stat-foot">Semua pengajuan tercatat</span></article>
      <article><span className="admin-stat-icon amber"><Icon className="fa-regular fa-clock"/></span><small>Booking menunggu</small><strong>{pendingBookings}</strong><span className="admin-stat-foot">Perlu keputusan admin</span></article>
      <article><span className="admin-stat-icon green"><Icon className="fa-solid fa-circle-check"/></span><small>Booking berjalan</small><strong>{approvedBookings}</strong><span className="admin-stat-foot">Rental disetujui</span></article>
      <article><span className="admin-stat-icon violet"><Icon className="fa-solid fa-user-shield"/></span><small>e-KYC menunggu</small><strong>{pendingKyc}</strong><span className="admin-stat-foot">Akun menunggu verifikasi</span></article>
    </section>
    <section className="admin-queue-section">
      <AdminSectionHeading eyebrow="PUSAT TINDAKAN" title="Antrean yang perlu ditangani" description="Pilih antrean untuk langsung membuka data yang membutuhkan tindak lanjut."/>
      <div className="admin-task-grid">{taskCards.map(([section, icon, title, count, detail, tone, subsection]) => <button className={`admin-task-card ${tone}`} type="button" key={title} onClick={() => onNavigate(section, subsection)}><span className="admin-task-icon"><Icon className={`fa-solid ${icon}`}/></span><span className="admin-task-copy"><b>{title}</b><small>{detail}</small></span><strong>{count}</strong><Icon className="fa-solid fa-arrow-right admin-task-arrow"/></button>)}</div>
    </section>
    <nav className="admin-shortcuts admin-shortcuts-expanded" aria-label="Akses cepat admin">{shortcuts.map(([section,icon,label]) => <button type="button" key={section} onClick={() => onNavigate(section)}><span><Icon className={`fa-solid ${icon}`}/></span>{label}<Icon className="fa-solid fa-arrow-right admin-shortcut-arrow"/></button>)}</nav>
    <div className="admin-overview-grid">
      <section className="form-card admin-overview-panel admin-overview-trends"><AdminSectionHeading eyebrow="PERFORMA 12 BULAN" title="Tren booking" description="Jumlah pengajuan rental per bulan."/>
        {monthly.length ? <div className="admin-overview-chart admin-chart-motion" role="img" aria-label="Grafik tren booking dua belas bulan">{monthly.map((month,index) => <div className="admin-overview-bar-column" key={`${month.year}-${month.month_number}`} style={{'--chart-index':index}} title={`${month.bookings} booking`}><b>{month.bookings}</b><i style={{height:`${month.bookings ? Math.max(5, Number(month.bookings) / maxBookings * 100) : 2}%`}}/><small>{formatMonth(month)}</small></div>)}</div> : <div className="empty-inline">Data tren akan tampil setelah laporan tersedia.</div>}
      </section>
      <section className="form-card admin-overview-panel"><AdminSectionHeading eyebrow="PENDAPATAN TERBAYAR" title="Ringkasan pendapatan" description="Nilai pembayaran yang sudah dikonfirmasi."/>
        {monthly.length ? <div className="admin-revenue-list admin-chart-motion">{monthly.slice(-5).map((month,index) => <div className="admin-revenue-row" key={`${month.year}-${month.month_number}`} style={{'--chart-index':index}}><span>{formatMonth(month)} {String(month.year).slice(-2)}</span><i><span style={{width:`${month.revenue ? Math.max(3, Number(month.revenue) / maxRevenue * 100) : 0}%`}}/></i><b>{rupiah(month.revenue || 0)}</b></div>)}</div> : <div className="empty-inline">Ringkasan keuangan belum tersedia.</div>}
        <button className="analytics-link-button" type="button" onClick={() => onNavigate('analysis')}>Lihat analisis lengkap <Icon className="fa-solid fa-arrow-right"/></button>
      </section>
      <section className="form-card admin-overview-panel admin-overview-recent"><AdminSectionHeading eyebrow="AKTIVITAS TERBARU" title="Booking terbaru" count={`${bookings.length} total`}/>
        {recentBookings.length ? <div className="admin-recent-list">{recentBookings.map((booking) => <button type="button" className="admin-recent-booking" key={booking.id} onClick={() => onNavigate('bookings')}><span className="admin-recent-icon"><Icon className="fa-solid fa-mobile-screen-button"/></span><span className="admin-recent-copy"><b>{booking.booking_code} · {booking.unit_name}</b><small>{booking.renter_name} · {shortDate(booking.created_at || booking.start_date)}</small></span><span className={`status-pill status-${booking.status}`}>{bookingLabels[booking.status] || booking.status}</span><strong>{rupiah(booking.estimated_total || 0)}</strong></button>)}</div> : <div className="empty-inline">Belum ada pengajuan booking.</div>}
      </section>
      <section className="form-card admin-overview-panel admin-overview-stock"><AdminSectionHeading eyebrow="PERSEDIAAN" title="Stok perlu diperhatikan" count={`${lowStock.length} unit`}/>
        {lowStock.length ? <div className="admin-stock-list">{lowStock.map((unit) => <div className="admin-stock-row" key={unit.id}><span className="admin-stock-icon"><Icon className="fa-solid fa-mobile-screen-button"/></span><span><b>{unit.name}</b><small>{unit.available_stock ?? unit.stock_quantity} unit tersedia dari {unit.stock_quantity}</small></span><span className="status-pill status-pending">Stok rendah</span></div>)}</div> : <div className="admin-stock-good"><Icon className="fa-solid fa-circle-check"/><span><b>Stok aman</b><small>Tidak ada unit aktif dengan stok satu atau kurang.</small></span></div>}
        <button className="analytics-link-button" type="button" onClick={() => onNavigate('units')}>Kelola katalog <Icon className="fa-solid fa-arrow-right"/></button>
      </section>
    </div>
  </div>;
}

function BookingTimeline({ booking }) {
  const steps = [
    ['Permintaan dibuat', booking.created_at],
    ['Booking disetujui', booking.approved_at],
    ['Rental dimulai', booking.rental_started_at],
    ['Unit dikembalikan', booking.returned_at],
  ];
  return <ol className="admin-booking-timeline" aria-label="Tahapan booking">{steps.map(([label, date], index) => {
    const done = Boolean(date) || (booking.status === 'completed' && index === steps.length - 1);
    return <li className={done ? 'is-done' : ''} key={label}><span className="admin-timeline-marker">{done ? <Icon className="fa-solid fa-check"/> : index + 1}</span><span className="admin-timeline-copy"><b>{label}</b><small>{date ? shortDate(date, true) : 'Belum tercatat'}</small></span></li>;
  })}</ol>;
}

function Analysis({ report, navigateSection }) {
  const [period, setPeriod] = useState(6);
  useRevealWhenVisible('.admin-analysis-report .admin-chart-motion', [report]);
  const monthly = report.monthly || [];
  const periodMonths = monthly.slice(-period);
  const maxBookings = Math.max(1,...periodMonths.map((item)=>Number(item.bookings)||0));
  const maxRevenue = Math.max(1,...periodMonths.map((item)=>Number(item.revenue)||0));
  const maxUnit = Math.max(1,...(report.top_units||[]).map((item)=>Number(item.booking_count)||0));
  const maxRoyal = Math.max(1,...(report.royal_customers||[]).map((item)=>Number(item.paid_total)||0));
  const periodBookings = periodMonths.reduce((sum,item)=>sum+(Number(item.bookings)||0),0);
  const periodRevenue = periodMonths.reduce((sum,item)=>sum+(Number(item.revenue)||0),0);
  const monthlyBookingAverage = periodMonths.length ? Math.round(periodBookings/periodMonths.length) : 0;
  const paidPerBooking = periodBookings ? Math.round(periodRevenue/periodBookings) : 0;
  const statusRows = report.statuses || [];
  const statusTotal = statusRows.reduce((sum,row)=>sum+(Number(row.total)||0),0);
  const statusColor = {pending:'#e6a52d',approved:'#21a36b',rejected:'#df655e',completed:'#4385d2',cancelled:'#9ba7b7'};
  const monthLabel = new Intl.DateTimeFormat('id-ID',{month:'short'});
  const monthWithYear = new Intl.DateTimeFormat('id-ID',{month:'short',year:'numeric'});
  const monthRange = periodMonths.length ? `${monthWithYear.format(new Date(periodMonths[0].year,periodMonths[0].month_number-1,1))} – ${monthWithYear.format(new Date(periodMonths.at(-1).year,periodMonths.at(-1).month_number-1,1))}` : 'Belum ada data';
  return <div className="admin-analysis-report">
    <section className="admin-analysis-header"><AdminSectionHeading eyebrow="ANALISIS OPERASIONAL" title="Performa rental" description="Pantau tren booking, pendapatan, unit, dan pelanggan."/><div className="admin-analysis-actions"><label>Rentang laporan<select value={period} onChange={(event)=>setPeriod(Number(event.target.value))}><option value="3">3 bulan</option><option value="6">6 bulan</option><option value="12">12 bulan</option></select></label><button type="button" className="admin-export-pdf" onClick={()=>window.print()}><Icon className="fa-regular fa-file-pdf"/> Ekspor PDF</button></div></section>
    <section className="stats-grid admin-analytics-kpis" aria-label={`Ringkasan ${period} bulan terakhir`}><article><small>Booking dalam {period} bulan</small><strong>{periodBookings.toLocaleString('id-ID')}</strong><span>{periodMonths.length} bulan tercakup laporan</span></article><article><small>Pendapatan terbayar</small><strong>{rupiah(periodRevenue)}</strong><span>Transaksi lunas pada periode ini</span></article><article><small>Rata-rata booking bulanan</small><strong>{monthlyBookingAverage.toLocaleString('id-ID')}</strong><span>Pengajuan per bulan</span></article><article><small>Pendapatan per booking</small><strong>{rupiah(paidPerBooking)}</strong><span>Rata-rata dari booking periode ini</span></article></section>
    <section className="form-card royal-analysis-card admin-chart-motion"><AdminSectionHeading eyebrow="LOYALTY PELANGGAN" title="Pelanggan royal" description="Peringkat berdasarkan pembayaran lunas. Booking berulang dihitung mulai dua booking aktif."/><div className="royal-summary"><div><small>Pelanggan aktif</small><b>{report.royal_summary?.active_customers||0}</b></div><div><small>Booking berulang</small><b>{report.royal_summary?.repeat_customers||0}</b></div><div><small>Rata-rata pembayaran lunas</small><b>{rupiah(report.royal_summary?.average_paid||0)}</b></div></div>{report.royal_customers?.length ? <div className="royal-customer-list">{report.royal_customers.map((user,index)=>{const width=Math.round(Number(user.paid_total||0)/maxRoyal*100);return <div className="royal-customer-row" key={user.id} style={{'--chart-index':index}}><span className="royal-rank">{index+1}</span><RoyalAvatar user={user}/><div className="royal-customer-main"><b>{user.full_name}</b><small>@{user.username} · {user.active_bookings} booking ({user.paid_booking_count} lunas) · Terakhir {shortDate(user.last_booking)}</small><i><span style={{width:`${width}%`}}/></i></div><strong>{rupiah(user.paid_total||0)}</strong></div>;})}</div>:<div className="empty-inline">Belum ada aktivitas booking pelanggan untuk dianalisis.</div>}</section>
    <div className="admin-analysis-grid">
      <section className="form-card admin-chart-card admin-chart-motion"><AdminSectionHeading eyebrow={`TREN ${period} BULAN`} title="Booking per bulan"/><div key={`booking-chart-${period}`} className="admin-month-chart" style={{gridTemplateColumns:`repeat(${periodMonths.length||1},minmax(0,1fr))`}} role="img" aria-label={`Grafik jumlah booking ${period} bulan terakhir`}>{periodMonths.map((month,index)=><div className="admin-month-column" key={`${month.year}-${month.month_number}`} style={{'--chart-index':index}} title={`${month.bookings} booking`}><span>{month.bookings}</span><i style={{height:`${month.bookings?Math.max(5,month.bookings/maxBookings*100):2}%`}}/><small>{periodMonths.length >= 12 && index % 2 ? '\u00a0' : monthLabel.format(new Date(month.year,month.month_number-1,1))}</small></div>)}</div><p className="analytics-caption">{monthRange} · rata-rata {monthlyBookingAverage.toLocaleString('id-ID')} booking per bulan.</p></section>
      <section className="form-card admin-chart-card admin-chart-motion"><AdminSectionHeading eyebrow={`PENDAPATAN ${period} BULAN`} title="Pendapatan terbayar"/><div key={`revenue-chart-${period}`} className="admin-month-chart revenue-chart" style={{gridTemplateColumns:`repeat(${periodMonths.length||1},minmax(0,1fr))`}} role="img" aria-label={`Grafik pendapatan lunas ${period} bulan terakhir`}>{periodMonths.map((month,index)=><div className="admin-month-column" key={`${month.year}-${month.month_number}`} style={{'--chart-index':index}} title={rupiah(month.revenue)}><span>{month.revenue?rupiah(month.revenue):'—'}</span><i style={{height:`${month.revenue?Math.max(5,month.revenue/maxRevenue*100):2}%`}}/><small>{periodMonths.length >= 12 && index % 2 ? '\u00a0' : monthLabel.format(new Date(month.year,month.month_number-1,1))}</small></div>)}</div><p className="analytics-caption">{monthRange} · hanya pembayaran berstatus lunas.</p></section>
      <section className="form-card admin-status-analysis admin-chart-motion"><AdminSectionHeading eyebrow="STATUS OPERASIONAL" title="Komposisi booking" description="Distribusi seluruh booking berdasarkan status saat ini."/><div className="admin-status-stack" role="img" aria-label="Komposisi status booking">{statusRows.map((row,index)=><span key={row.status} title={`${bookingLabels[row.status]||row.status}: ${row.total}`} style={{'--chart-index':index,width:`${statusTotal?Number(row.total)/statusTotal*100:0}%`,background:statusColor[row.status]||'#9ba7b7'}}/>)}</div><div className="admin-status-legend">{statusRows.map((row)=><div key={row.status}><i style={{background:statusColor[row.status]||'#9ba7b7'}}/><span>{bookingLabels[row.status]||row.status}</span><b>{Number(row.total).toLocaleString('id-ID')}</b></div>)}</div><p className="analytics-caption">{statusTotal.toLocaleString('id-ID')} booking tercatat sepanjang waktu.</p></section>
      <section className="form-card admin-chart-motion"><AdminSectionHeading eyebrow="PERFORMA KATALOG" title="Unit paling diminati"/><div className="analytics-list">{report.top_units?.map((row,index)=><div className="analytics-unit" key={row.name} style={{'--chart-index':index}}><div><b>{row.name}</b><span>{row.booking_count} booking · {rupiah(row.revenue||0)} lunas</span></div><i><span style={{width:`${Math.round(row.booking_count/maxUnit*100)}%`}}/></i></div>)}</div></section>
      <ReportList title="Metode dan status pembayaran" eyebrow="PEMBAYARAN">{report.payments?.map((row)=><div className="analytics-row" key={`${row.payment_method}-${row.payment_status}`}><span>{row.payment_method==='qris'?'QRIS':'COD'} · {paymentValues.find(([value])=>value===row.payment_status)?.[1]||row.payment_status}</span><strong>{row.total}</strong></div>)}</ReportList>
      <section className="form-card"><AdminSectionHeading eyebrow="SEBARAN LOKASI" title="Wilayah teratas"/><button type="button" className="analytics-link-button" onClick={()=>navigateSection('areas')}>Kelola tarif</button><div className="analytics-list">{report.areas?.slice(0,6).map((area,index)=><div className="analytics-row" key={area.district}><span><b>{index+1}.</b> {area.district}</span><strong>{area.total}</strong></div>)}</div></section>
    </div>
  </div>;
}

function RoyalAvatar({ user }) {
  const [failed, setFailed] = useState(false);
  const initials = String(user.full_name || user.username || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return user.profile_photo && !failed
    ? <img className="royal-avatar" src={assetUrl(user.profile_photo)} alt={`Foto ${user.full_name}`} loading="lazy" onError={() => setFailed(true)}/>
    : <span className="royal-avatar royal-avatar-empty" aria-label={`Avatar ${user.full_name}`}>{initials}</span>;
}

function AdminUserAvatar({ user }) {
  const [failed, setFailed] = useState(false);
  const initials = String(user.full_name || user.username || 'U').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('id-ID');
  return user.profile_photo && !failed
    ? <img className="admin-user-avatar" src={assetUrl(user.profile_photo)} alt={`Foto profil ${user.full_name}`} loading="lazy" onError={() => setFailed(true)}/>
    : <span className="admin-user-avatar admin-user-avatar-empty" aria-label={`Avatar ${user.full_name}`}>{initials}</span>;
}

function ReportList({ title, eyebrow, children }) { return <section className="form-card"><AdminSectionHeading eyebrow={eyebrow} title={title}/><div className="analytics-list">{React.Children.count(children)?children:<div className="empty-inline">Belum ada data untuk dianalisis.</div>}</div></section>; }

export default AdminPageView;

