import { Icon } from '../icons.jsx';
import { AnimatePresence, motion } from 'motion/react';
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function BookingPage() {
  const [catalog, setCatalog] = useState({ units: [], promos: [] });
  const [options, setOptions] = useState({ villages: {}, shipping_rates: [] });
  const [customer, setCustomer] = useState(null);
  const [currentBooking, setCurrentBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [bookedPeriods, setBookedPeriods] = useState([]);
  const [visibleMonth, setVisibleMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const calendarRef = useRef(null);
  const [unitId, setUnitId] = useState(new URLSearchParams(window.location.search).get('unit') || '');
  const [voucherMessage, setVoucherMessage] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [form, setForm] = useState({ district: '', village: '', start_date: new Date().toLocaleDateString('en-CA'), start_time: '09:00', duration_package: '1_hour', delivery_method: 'outlet', delivery_address: '', promo_id: new URLSearchParams(window.location.search).get('promo_id') || '', voucher_code: '', payment_method: 'cod', notes: '' });
  const set = (key) => (event) => { if (['promo_id','duration_package','district'].includes(key)) { setAppliedVoucher(null); setVoucherMessage('Terapkan kembali voucher setelah mengubah pilihan.'); } setForm((current) => ({ ...current, [key]: event.target.value, ...(key === 'district' ? { village: '' } : {}) })); };

  useEffect(() => {
    Promise.all([getCatalog(), bookingApi.options(), authApi.current().catch(() => null)])
      .then(async ([data, bookingOptions, me]) => {
        setCatalog(data); setOptions(bookingOptions.data);
        if (!me) return;
        setCustomer(me.data);
        if (me.data.role === 'customer') {
          const bookings = await bookingApi.list();
          const active = bookings.data.find((item) => ['pending', 'approved'].includes(item.status) && !item.returned_at);
          setCurrentBooking(active || null);
        }
        const requested = new URLSearchParams(window.location.search).get('unit');
        const preferred = data.units.find((item) => String(item.id) === String(requested) && Number(item.stock_quantity) > 0 && (Number(item.rate_1h) > 0 || Number(item.daily_rate) > 0));
        const firstAvailable = data.units.find((item) => Number(item.stock_quantity) > 0 && (Number(item.rate_1h) > 0 || Number(item.daily_rate) > 0));
        setUnitId(String((preferred || firstAvailable)?.id || ''));
        if (me.data.kecamatan && bookingOptions.data.shipping_rates.some((rate) => rate.district === me.data.kecamatan)) setForm((current) => ({ ...current, district: me.data.kecamatan }));
      })
      .catch((reason) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!unitId) { setBookedPeriods([]); return undefined; }
    let active = true;
    setBookedPeriods([]);
    bookingApi.availability(unitId)
      .then(({ data }) => { if (active) setBookedPeriods(data.booked_periods || []); })
      .catch(() => { if (active) setBookedPeriods([]); });
    return () => { active = false; };
  }, [unitId]);

  useEffect(() => {
    if (!calendarOpen) return undefined;
    const closeOutside = (event) => { if (!calendarRef.current?.contains(event.target)) setCalendarOpen(false); };
    const closeEscape = (event) => { if (event.key === 'Escape') setCalendarOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [calendarOpen]);

  const selectedUnit = useMemo(() => catalog.units.find((unit) => String(unit.id) === String(unitId)), [catalog.units, unitId]);
  const villages = options.villages[form.district] || [];
  const price = useMemo(() => {
    if (!selectedUnit) return null;
    const [amountText, period] = form.duration_package.split('_');
    const amount = Number(amountText) || 1;
    const unitPrice = period === 'hour'
      ? Number(({ 1: selectedUnit.rate_1h, 6: selectedUnit.rate_6h, 12: selectedUnit.rate_12h, 24: selectedUnit.daily_rate })[amount] || 0)
      : Number(selectedUnit.daily_rate || 0) * amount;
    const promo = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
    const voucherMatches = appliedVoucher && String(appliedVoucher.promo?.id) === String(promo?.id) && String(appliedVoucher.unit_id) === String(unitId) && appliedVoucher.duration_package === form.duration_package && appliedVoucher.delivery_method === form.delivery_method && appliedVoucher.district === form.district;
    const discount = voucherMatches ? Number(appliedVoucher.discount || 0) : 0;
    const shippingDiscount = voucherMatches ? Number(appliedVoucher.shipping_discount || 0) : 0;
    const bonus = voucherMatches ? appliedVoucher.bonus : null;
    const shipping = form.delivery_method === 'delivery' ? Number(options.shipping_rates?.find((rate) => rate.district === form.district)?.shipping_fee || 0) : 0;
    return { unitPrice, discount, shippingDiscount, bonus, shipping, total: Math.max(0, unitPrice - discount) + Math.max(0, shipping - shippingDiscount) };
  }, [selectedUnit, form.duration_package, form.promo_id, form.delivery_method, form.district, catalog.promos, options.shipping_rates, appliedVoucher]);
  async function submit(event) {
    event.preventDefault();
    if (!unitId || !form.district || !form.village || !form.start_date || (form.delivery_method === 'delivery' && !form.delivery_address.trim())) {
      setError('Lengkapi unit, tanggal, kecamatan, desa, dan alamat pengantaran sebelum membuat booking.');
      return;
    }
    if (form.promo_id && (!appliedVoucher || String(appliedVoucher.promo?.id) !== String(form.promo_id) || String(appliedVoucher.unit_id) !== String(unitId) || appliedVoucher.duration_package !== form.duration_package || appliedVoucher.delivery_method !== form.delivery_method || appliedVoucher.district !== form.district)) { setError('Terapkan ulang voucher setelah mengubah unit, durasi, kecamatan, atau metode pengantaran.'); return; }
    setBusy(true); setError('');
    try {
      const result = await bookingApi.create({ ...form, unit_id: Number(unitId), promo_id: form.promo_id ? Number(form.promo_id) : '' });
      window.location.href = form.payment_method === 'qris' ? routeHref('qris', { code: result.data.booking_code }) : routeHref('bookings');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  if (loading) return <SiteShell view="booking"><main className="page-shell app-page"><LoadingState label="Menyiapkan formulir booking" variant="form" /></main></SiteShell>;
  if (!customer) return <SiteShell view="booking"><main className="page-shell app-page"><div className="empty-state"><Icon className="fa-regular fa-user" /><h2>Masuk untuk mengajukan rental</h2><p>Pengajuan dan status booking tersimpan di akun Anda.</p><a className="button button-primary" href={routeHref('login')}>Masuk atau daftar</a></div></main></SiteShell>;
  if (currentBooking) return <SiteShell view="booking"><main className="page-shell app-page"><CurrentBookingCard booking={currentBooking} onRefresh={async () => { const result = await bookingApi.list(); setCurrentBooking(result.data.find((item) => ['pending', 'approved'].includes(item.status) && !item.returned_at) || null); }} /></main></SiteShell>;
  if (customer.role !== 'admin' && (!customer.wa_verified || customer.status_kyc !== 'terverifikasi')) return <SiteShell view="booking"><main className="page-shell app-page"><div className="booking-verification-gates">
    {!customer.wa_verified && <section className="empty-state"><Icon className="fa-brands fa-whatsapp"/><h2>Verifikasi Nomor WhatsApp Diperlukan</h2><p>Verifikasi nomor WhatsApp melalui kode OTP untuk mengajukan booking.</p><a className="button button-primary" href={routeHref('whatsapp')}>Verifikasi Nomor WA <Icon className="fa-solid fa-arrow-right"/></a></section>}
    {customer.status_kyc !== 'terverifikasi' && <section className="empty-state"><Icon className="fa-solid fa-user-shield"/><h2>{customer.status_kyc === 'menunggu' ? 'Verifikasi e-KYC Sedang Ditinjau' : customer.status_kyc === 'ditolak' ? 'Perbaiki Verifikasi e-KYC' : 'Verifikasi e-KTP & Wajah Diperlukan'}</h2><p>{customer.status_kyc === 'menunggu' ? 'Pengajuan e-KTP dan wajah Anda sedang ditinjau. Booking tersedia setelah verifikasi disetujui.' : customer.status_kyc === 'ditolak' ? <>Pengajuan e-KYC perlu diperbaiki. {customer.catatan_kyc && <><b>Catatan admin:</b> {customer.catatan_kyc}</>}</> : <>Verifikasi e-KTP dan wajah untuk mengaktifkan pengajuan booking.</>}</p><a className="button button-primary" href={routeHref('kyc')}>{customer.status_kyc === 'menunggu' ? 'Lihat status e-KYC' : customer.status_kyc === 'ditolak' ? 'Perbaiki e-KYC' : 'Verifikasi e-KYC'} <Icon className="fa-solid fa-arrow-right"/></a></section>}
  </div></main></SiteShell>;

  const timeOptions = Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);
  const setDelivery = (method) => { setAppliedVoucher(null); if (form.promo_id) setVoucherMessage('Metode pengantaran berubah. Terapkan kembali voucher.'); setForm((current) => ({ ...current, delivery_method: method })); };
  const changeUnit = (value) => { setUnitId(value); setAppliedVoucher(null); if (form.promo_id) setVoucherMessage('Unit berubah. Terapkan kembali voucher.'); };
  const applyVoucher = async () => {
    const code = form.voucher_code.trim();
    const selected = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
    if (!code && !selected) { setForm((current) => ({ ...current, promo_id: '' })); setAppliedVoucher(null); setVoucherMessage(''); return; }
    setVoucherBusy(true); setVoucherMessage('Memeriksa syarat voucher...');
    try {
      const result = await bookingApi.validateVoucher({ code: code || selected?.voucher_code || selected?.promo_value || selected?.title, promo_id: selected?.id || '', unit_id: Number(unitId), duration_package: form.duration_package, delivery_method: form.delivery_method, district: form.district });
      setForm((current) => ({ ...current, promo_id: String(result.data.promo.id) })); setAppliedVoucher({ ...result.data, unit_id: Number(unitId), duration_package: form.duration_package, delivery_method: form.delivery_method, district: form.district });
      setVoucherMessage(`${result.message}${result.data.shipping_discount ? ' Gratis ongkir diterapkan.' : result.data.discount ? ` Potongan ${rupiah(result.data.discount)}.` : result.data.bonus ? ` Bonus durasi ${result.data.bonus.value} ${result.data.bonus.unit === 'hour' ? 'jam' : 'hari'}.` : ' Promo tercatat pada booking.'}`);
    } catch (reason) { setAppliedVoucher(null); setVoucherMessage(reason.message); }
    finally { setVoucherBusy(false); }
  };
  const selectedPromo = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
  const voucherPromos = catalog.promos.filter((item) => ['discount', 'bonus', 'shipping'].includes(item.promo_type));
  const eligibleUnits = catalog.units.filter((unit) => Number(unit.stock_quantity) > 0 && (Number(unit.rate_1h) > 0 || Number(unit.daily_rate) > 0));
  const rateFor = (pkg) => {
    if (!selectedUnit) return 0;
    const [amount, period] = pkg.split('_');
    if (period === 'hour') return Number(({ 1: selectedUnit.rate_1h, 6: selectedUnit.rate_6h, 12: selectedUnit.rate_12h, 24: selectedUnit.daily_rate })[amount] || 0);
    return Number(selectedUnit.daily_rate || 0) * Number(amount);
  };
  const durationLabel = form.duration_package.endsWith('_hour') ? `${form.duration_package.split('_')[0]} Jam` : `${form.duration_package.split('_')[0]} Hari`;
  const districtRate = options.shipping_rates.find((rate) => rate.district === form.district);
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(visibleMonth);
  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const selectedDate = form.start_date ? new Date(`${form.start_date}T00:00:00`) : null;
  const dateHasBooking = (iso) => bookedPeriods.some((period) => iso >= period.start_date && (!period.end_date || iso <= period.end_date));
  const dateLabel = selectedDate ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(selectedDate) : '';
  const dateIso = (day) => `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return <SiteShell view="booking"><main className="page-shell app-page"><form className="co-layout" onSubmit={submit}>
    <section className="form-card co-product-card">
      <div className="co-card-title"><span><Icon className="fa-solid fa-mobile-screen-button" /> Unit yang Disewa</span><span className="unit-tag" id="coUnitSeries">{selectedUnit?.series || 'iPhone'}</span></div>
      <div className="co-product-row"><div className="co-product-thumb">{selectedUnit?.image_path ? <img src={assetUrl(selectedUnit.image_path)} alt={`Foto ${selectedUnit.name}`} /> : <span className="co-thumb-empty"><Icon className="fa-solid fa-mobile-screen" /></span>}</div><div className="co-product-info"><h2>{selectedUnit?.name || 'Pilih unit iPhone'}</h2><p>{selectedUnit ? [selectedUnit.color, selectedUnit.storage].filter(Boolean).join(' · ') : 'Unit tersedia akan muncul di pilihan berikut.'}</p><div className="co-product-price-row"><strong>{rupiah(price?.unitPrice || 0)}</strong><span>{durationLabel}</span></div></div></div>
      <div className="co-price-chips">{[['1_hour','1 Jam','rate_1h'],['6_hour','6 Jam','rate_6h'],['12_hour','12 Jam','rate_12h'],['24_hour','24 Jam','daily_rate']].map(([pkg,label,key]) => <button type="button" key={pkg} className={`co-price-chip ${form.duration_package === pkg ? 'is-active' : ''}`} data-pkg={pkg} onClick={() => setForm((current) => ({ ...current, duration_package: pkg }))}><small>{label}</small><b>{selectedUnit && Number(selectedUnit[key]) > 0 ? rupiah(selectedUnit[key]) : '-'}</b></button>)}</div>
      <label className="co-unit-switcher">Ganti / Pilih Unit iPhone<CustomSelect required name="unit_id" ariaLabel="Ganti atau pilih unit iPhone" value={unitId} onChange={(event) => setUnitId(event.target.value)}><option value="">Pilih unit</option>{catalog.units.map((unit) => { const available = Number(unit.stock_quantity) > 0; const bookable = available && (Number(unit.rate_1h) > 0 || Number(unit.daily_rate) > 0); return <option key={unit.id} value={unit.id} disabled={!bookable}>{unit.name}{!available ? ' · stok habis' : !bookable ? ' · hubungi admin' : ` · ${unit.stock_quantity} unit`}</option>; })}</CustomSelect></label>
    </section>

    <section className="form-card co-section-card"><div className="co-card-title"><span><Icon className="fa-solid fa-truck-fast" /> Opsi Pengambilan &amp; Lokasi</span></div>
      <div className="payment-methods-grid co-delivery-grid"><label className="payment-option-card"><input type="radio" name="delivery_method" checked={form.delivery_method === 'outlet'} onChange={() => setDelivery('outlet')} /><span className="payment-option-body"><span className="payment-option-icon cod"><Icon className="fa-solid fa-store" /></span><span><b>Ambil di Outlet</b><small>Gratis ongkir · Ambil langsung di toko</small></span></span></label><label className="payment-option-card"><input type="radio" name="delivery_method" checked={form.delivery_method === 'delivery'} onChange={() => setDelivery('delivery')} /><span className="payment-option-body"><span className="payment-option-icon qris"><Icon className="fa-solid fa-motorcycle" /></span><span><b>Antar ke Tempat</b><small>{districtRate ? `Ongkir ${rupiah(districtRate.shipping_fee)} (~${districtRate.distance_km} km)` : 'Ongkir sesuai jarak kecamatan'}</small></span></span></label></div>
      <div className="form-grid"><label>Nama penyewa<input value={customer.full_name} disabled /></label><label>Nomor WhatsApp<input value={customer.phone || ''} disabled /></label><label className="form-span">Kecamatan (Kabupaten Sumenep)<CustomSelect required ariaLabel="Pilih kecamatan di Sumenep" value={form.district} onChange={set('district')}><option value="">Pilih kecamatan di Sumenep</option>{options.shipping_rates.map((rate) => <option key={rate.district} value={rate.district}>{rate.district}</option>)}</CustomSelect></label><label className="form-span">Desa<CustomSelect required ariaLabel="Pilih desa" disabled={!form.district} value={form.village} onChange={set('village')}><option value="">{form.district ? 'Pilih desa' : 'Pilih kecamatan terlebih dahulu'}</option>{villages.map((village) => <option key={village} value={village}>{village}</option>)}</CustomSelect></label>
        {form.delivery_method === 'delivery' && <label className="form-span">Alamat lengkap pengantaran<textarea required maxLength="255" rows="2" placeholder="Nama jalan, nomor rumah, dusun/desa, atau patokan lokasi" value={form.delivery_address} onChange={set('delivery_address')} /></label>}
        <label className="form-span co-field-last">Catatan untuk admin (opsional)<textarea maxLength="500" rows="2" placeholder="Keperluan, waktu serah terima, atau pertanyaan" value={form.notes} onChange={set('notes')} /></label>
      </div>
    </section>

    <section className="form-card co-section-card"><div className="co-card-title"><span><Icon className="fa-regular fa-calendar-days" /> Jadwal &amp; Durasi Sewa</span></div><div className="form-grid"><label>Tanggal mulai<span className="co-date-control" ref={calendarRef}><input type="hidden" name="start_date" value={form.start_date} /><input type="text" value={dateLabel} placeholder="Pilih tanggal" readOnly required aria-haspopup="dialog" aria-expanded={calendarOpen} aria-controls="bookingCalendar" onClick={() => setCalendarOpen((open) => !open)} /><Icon className="fa-regular fa-calendar co-date-icon" aria-hidden="true" /><AnimatePresence>{calendarOpen && <motion.span className="co-calendar-panel" id="bookingCalendar" role="dialog" aria-label="Pilih tanggal booking" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -5, scale: 0.985 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }} style={{ transformOrigin: 'top left' }}><span className="co-calendar-header"><button type="button" aria-label="Bulan sebelumnya" disabled={visibleMonth.getFullYear() === today.getFullYear() && visibleMonth.getMonth() <= today.getMonth()} onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon className="fa-solid fa-chevron-left" /></button><b>{monthLabel}</b><button type="button" aria-label="Bulan berikutnya" onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon className="fa-solid fa-chevron-right" /></button></span><span className="co-calendar-weekdays">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map((day) => <span key={day}>{day}</span>)}</span><span className="co-calendar-days">{Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: daysInMonth }, (_, index) => { const day = index + 1; const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day); const iso = dateIso(day); const isToday = date.getTime() === today.getTime(); return <motion.button type="button" key={iso} disabled={date < today} className={`co-calendar-day ${isToday ? 'is-today' : ''} ${form.start_date === iso ? 'is-selected' : ''} ${dateHasBooking(iso) ? 'has-booking' : ''}`} title={dateHasBooking(iso) ? 'Ada booking aktif atau jeda pengembalian' : undefined} aria-label={`${day}${dateHasBooking(iso) ? ', ada booking aktif atau jeda pengembalian' : ''}`} whileHover={date < today ? undefined : { scale: 1.08 }} whileTap={date < today ? undefined : { scale: 0.92 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }} onClick={() => { setForm((current) => ({ ...current, start_date: iso })); setCalendarOpen(false); }}>{day}</motion.button>; })}</span><small className="co-calendar-legend"><span aria-hidden="true" /> Ada booking aktif / jeda pengembalian H-1</small></motion.span>}</AnimatePresence></span></label><label>Jam mulai<CustomSelect required ariaLabel="Jam mulai" value={form.start_time} onChange={set('start_time')}>{timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}</CustomSelect></label><label className="form-span co-field-last">Paket / Durasi sewa<CustomSelect required ariaLabel="Paket atau durasi sewa" value={form.duration_package} onChange={set('duration_package')}><optgroup label="Sewa Per Jam"><option value="1_hour">1 Jam</option><option value="6_hour">6 Jam</option><option value="12_hour">12 Jam</option><option value="24_hour">24 Jam (1 Hari)</option></optgroup><optgroup label="Sewa Harian">{Array.from({ length: 29 }, (_, index) => <option key={index + 2} value={`${index + 2}_day`}>{index + 2} Hari</option>)}</optgroup></CustomSelect></label></div></section>

    <details className="form-card co-voucher-dropdown" open={Boolean(form.promo_id)}><summary className="co-voucher-summary"><span className="co-voucher-summary-left"><Icon className="fa-solid fa-ticket" /><span><b>Voucher &amp; Promo</b><small>{selectedPromo ? `${selectedPromo.title}${price?.discount ? ` (-${rupiah(price.discount)})` : ''}` : 'Pilih promo atau masukkan kode voucher'}</small></span></span><Icon className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="co-voucher-content"><div className="form-grid"><label className="form-span">Pilih promo tersedia<select value={form.promo_id} onChange={(event) => {setAppliedVoucher(null);setVoucherMessage('');setForm((current) => ({ ...current, promo_id: event.target.value, voucher_code: '' }));}}><option value="">Tidak menggunakan voucher</option>{voucherPromos.map((promo) => <option key={promo.id} value={promo.id}>{promo.title}{promo.voucher_code ? ` · ${promo.voucher_code}` : ''}{promo.promo_value ? ` (${promo.promo_value})` : ''}</option>)}</select></label><label className="form-span co-field-last">Atau masukkan kode voucher<div className="co-voucher-input-row"><input value={form.voucher_code} onChange={(event) => {setAppliedVoucher(null);setVoucherMessage('');setForm((current) => ({ ...current, voucher_code: event.target.value.toUpperCase(), promo_id: '' }));}} maxLength="40" placeholder="Contoh: HEMAT20" /><button type="button" className="small-button primary-small co-voucher-apply-btn" disabled={voucherBusy || !unitId} onClick={applyVoucher}>{voucherBusy ? 'Cek...' : 'Pakai'}</button></div><small className={`co-voucher-msg ${appliedVoucher ? 'is-applied' : ''}`}>{voucherMessage}</small>{selectedPromo && <small className="co-voucher-terms">Minimal Rp {Number(selectedPromo.min_booking_amount || 0).toLocaleString('id-ID')} · {selectedPromo.per_user_limit} kali per akun{selectedPromo.eligible_series?.length ? ` · Seri ${selectedPromo.eligible_series.join('/')}` : ' · Semua seri'}{selectedPromo.first_booking_only ? ' · Booking pertama' : ''}</small>}</label></div></div></details>

      <section className="form-card co-section-card"><div className="co-card-title"><span><Icon className="fa-solid fa-wallet" /> Metode Pembayaran</span></div><div className="payment-methods-grid"><label className="payment-option-card"><input type="radio" name="payment_method" value="qris" checked={form.payment_method === 'qris'} onChange={set('payment_method')} /><span className="payment-option-body"><span className="payment-option-icon qris"><Icon className="fa-solid fa-qrcode" /></span><span><b>QRIS</b><small>QRIS Dinamis Midtrans · Otomatis terverifikasi</small></span></span></label><label className="payment-option-card"><input type="radio" name="payment_method" value="cod" checked={form.payment_method === 'cod'} onChange={set('payment_method')} /><span className="payment-option-body"><span className="payment-option-icon cod"><Icon className="fa-solid fa-hand-holding-dollar" /></span><span><b>COD (Bayar di Tempat)</b><small>Bayar tunai saat serah terima unit</small></span></span></label></div></section>

    <section className="form-card co-summary-card"><div className="co-summary-rows"><div><span>Subtotal Sewa (<span>{durationLabel}</span>)</span><b>{rupiah(price?.unitPrice || 0)}</b></div><div><span>Pengiriman (<span>{form.delivery_method === 'delivery' ? 'Antar ke Tempat' : 'Ambil di Outlet'}</span>)</span><b>{price?.shipping ? rupiah(Math.max(0, price.shipping - (price.shippingDiscount || 0))) : 'Gratis'}</b></div>{(price?.discount || 0) > 0 && <div className="co-summary-discount"><span>Potongan Voucher</span><b>- {rupiah(price.discount)}</b></div>}{price?.bonus && <div className="co-summary-discount"><span>Bonus durasi voucher</span><b>+ {price.bonus.value} {price.bonus.unit === 'hour' ? 'jam' : 'hari'}</b></div>}<div><span>Metode Pembayaran</span><b>{form.payment_method === 'qris' ? 'QRIS' : 'COD'}</b></div><div className="co-summary-total"><span>Total Pembayaran</span><strong>{rupiah(price?.total || 0)}</strong></div></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary co-submit-btn" type="submit" id="coSubmitBtn" disabled={busy || !unitId || !eligibleUnits.length || !price?.unitPrice}>{busy ? 'Mengirim booking...' : 'Buat Booking Sekarang'} <Icon className="fa-solid fa-arrow-right" /></button></section>
  </form></main></SiteShell>;
}


export default BookingPage;
