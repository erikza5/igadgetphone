import { Icon } from '../icons.jsx';
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function formatBookingDate(value, style = 'long') {
  const raw = String(value || '').trim();
  if (!raw) return 'Jadwal belum tersedia';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00+07:00`) : new Date(raw);
  if (Number.isNaN(date.getTime())) return 'Jadwal belum tersedia';
  const options = style === 'long'
    ? { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
    : { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat('id-ID', options).format(date);
}

function paymentMethodLabel(booking) {
  const method = booking.payment_method === 'qris' ? 'QRIS' : 'COD';
  if (booking.payment_status === 'paid') return `${method} · Lunas`;
  if (booking.payment_method === 'cod') return `${method} · Bayar saat serah terima`;
  return `${method} · Belum dibayar`;
}

export function CurrentBookingCard({ booking, onRefresh }) {
  const { confirm, alert } = useAppDialog();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const isApproved = booking.status === 'approved';
  const isCod = booking.payment_method === 'cod';
  const waitingQris = booking.payment_method === 'qris' && booking.payment_status !== 'paid';
  const returnRequested = Boolean(booking.return_requested_at);
  async function perform(action) {
    setBusy(true);
    try { await action(booking.id); onRefresh(); }
    catch (error) { await alert({ title: 'Booking belum berhasil diperbarui', message: error.message, tone: 'error' }); }
    finally { setBusy(false); }
  }
  async function cancelBooking() { if (await confirm({ title: 'Batalkan booking?', message: 'Booking ini akan dibatalkan. QRIS yang masih aktif juga akan dibatalkan.', confirmLabel: 'Batalkan booking', tone: 'danger' })) perform(bookingApi.cancel); }
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  }
  const startTime = String(booking.start_time || '').slice(0, 5);
  const formattedVillage = booking.village
    ? booking.village.toLocaleLowerCase('id-ID').replace(/\b\w/g, (c) => c.toUpperCase())
    : '';
  const locationText = booking.district
    ? (formattedVillage ? `${booking.district}, ${formattedVillage}` : /sumenep/i.test(booking.district) ? booking.district : `${booking.district}, Sumenep`)
    : 'Sumenep';
  const statusTone = isApproved ? (returnRequested ? 'warning' : 'success') : (waitingQris ? 'info' : 'warning');
  const statusText = isApproved ? (returnRequested ? 'Menunggu konfirmasi kembali' : 'Disetujui admin') : (waitingQris ? 'Menunggu pembayaran' : 'Menunggu persetujuan');
  const steps = isApproved
    ? [
        { label: 'Diajukan', state: 'done' },
        { label: 'Disetujui', state: 'done' },
        { label: returnRequested ? 'Konfirmasi kembali' : 'Sedang disewa', state: 'active' },
      ]
    : [
        { label: 'Diajukan', state: 'done' },
        { label: waitingQris ? 'Bayar QRIS' : 'Konfirmasi admin', state: 'active' },
        { label: 'Siap disewa', state: 'upcoming' },
      ];
  return <section className={`booking-current-card form-card is-tone-${statusTone} ${isApproved ? 'is-rental-active' : 'is-rental-pending'}`}>
    <header className="booking-current-head">
      <div className="booking-current-title">
        <span className="booking-current-title-icon"><Icon className={`fa-solid ${isApproved ? 'fa-mobile-screen-button' : 'fa-calendar-check'}`} /></span>
        <span>{isApproved ? 'Rental aktif' : 'Status booking'}</span>
      </div>
      <span className={`booking-current-badge is-${statusTone}`}><i aria-hidden="true" />{statusText}</span>
    </header>

    <div className={`booking-flow-message is-${statusTone} ${returnRequested ? 'return-requested' : ''}`}>
      <div className="booking-flow-top">
        <span className="booking-flow-icon"><Icon className={`fa-solid ${isApproved ? (returnRequested ? 'fa-arrow-rotate-left' : 'fa-circle-check') : waitingQris ? 'fa-qrcode' : 'fa-clock'}`} /></span>
        <div>
          <h2>{isApproved ? (returnRequested ? 'Menunggu konfirmasi pengembalian' : 'Booking disetujui — unit siap disewa') : (waitingQris ? 'Selesaikan pembayaran Anda' : 'Booking menunggu konfirmasi')}</h2>
          <p>{isApproved ? (returnRequested ? 'Admin sedang memeriksa pengajuan pengembalian unit Anda.' : 'Ajukan pengembalian setelah selesai menggunakan unit.') : waitingQris ? 'Setelah pembayaran QRIS terkonfirmasi, admin akan meninjau booking ini.' : isCod ? 'Pesanan COD Anda sudah diterima. Admin akan mengonfirmasi booking dan menghubungi Anda melalui WhatsApp.' : 'Kami akan memberi kabar setelah admin menyetujui atau menolak booking.'}</p>
        </div>
      </div>
      <ol className="booking-stepper" aria-label="Tahapan booking">
        {steps.map((step, index) => <li key={step.label} className={`booking-step is-${step.state}`}>
          <span className="booking-step-dot">{step.state === 'done' ? <Icon className="fa-solid fa-check" /> : index + 1}</span>
          <span className="booking-step-label">{step.label}</span>
        </li>)}
      </ol>
    </div>

    <div className="booking-current-unit">
      <div className="booking-current-thumb">{booking.unit_image ? <img src={assetUrl(booking.unit_image)} alt={booking.unit_name} /> : <Icon className="fa-solid fa-mobile-screen-button" />}</div>
      <div className="booking-current-unit-copy">
        <small>UNIT YANG DISEWA</small>
        <b>{booking.unit_name}</b>
        <span><Icon className="fa-solid fa-location-dot" /> {locationText}</span>
      </div>
      <div className="booking-current-price">
        <small>Total booking</small>
        <b>{rupiah(booking.estimated_total)}</b>
      </div>
    </div>

    {isApproved && booking.due_at && <RentalTimer booking={booking} />}

    <dl className="booking-current-details">
      <div className="booking-detail-row">
        <dt>Kode booking</dt>
        <dd className="booking-code-value">
          <b>{booking.booking_code}</b>
          <button type="button" className={`booking-copy-btn ${copied ? 'is-copied' : ''}`} onClick={copyCode} aria-label="Salin kode booking">
            <Icon className={copied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} />
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </dd>
      </div>
      <div className="booking-detail-row">
        <dt>Jadwal</dt>
        <dd><b>{formatBookingDate(booking.start_date, 'long')}{startTime ? ` · ${startTime} WIB` : ''}</b></dd>
      </div>
      <div className="booking-detail-row">
        <dt>Durasi</dt>
        <dd><b>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}{booking.bonus_duration_value ? ` + bonus ${booking.bonus_duration_value} ${booking.bonus_duration_unit === 'hour' ? 'jam' : 'hari'}` : ''}</b></dd>
      </div>
      <div className="booking-detail-row">
        <dt>Pembayaran</dt>
        <dd><b>{paymentMethodLabel(booking)}</b></dd>
      </div>
    </dl>

    {(waitingQris || (isApproved && !returnRequested) || (!isApproved && booking.payment_status !== 'paid')) && <div className="booking-current-actions">
      {waitingQris && <a className="button button-primary booking-flow-action" href={routeHref('qris', { code: booking.booking_code })}>Lanjutkan pembayaran QRIS <Icon className="fa-solid fa-arrow-right" /></a>}
      {isApproved && !returnRequested && <button className="button button-primary booking-flow-action" disabled={busy} onClick={() => perform(bookingApi.requestReturn)}>{busy ? 'Mengirim...' : 'Ajukan pengembalian unit'}</button>}
      {!isApproved && booking.payment_status !== 'paid' && <button className="booking-cancel-button" type="button" disabled={busy} onClick={cancelBooking}><Icon className="fa-solid fa-trash-can" /> Batalkan booking</button>}
    </div>}
  </section>;
}


function BookingsPage() {
  const { confirm } = useAppDialog();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  useEffect(() => { bookingApi.list().then((result) => setItems(result.data)).catch((reason) => setError(reason.message)).finally(() => setLoading(false)); }, [refresh]);
  async function perform(id, action) {
    setBusyId(id); setError('');
    try { await action(id); setRefresh((value) => value + 1); }
    catch (reason) { setError(reason.message); }
    finally { setBusyId(null); }
  }
  async function cancelBooking(id) { if (await confirm({ title: 'Batalkan booking?', message: 'Booking ini akan dibatalkan. QRIS yang masih aktif juga akan dibatalkan.', confirmLabel: 'Batalkan booking', tone: 'danger' })) perform(id, bookingApi.cancel); }
  const statusTabs = [['all', 'Semua'], ['pending', 'Menunggu'], ['approved', 'Disetujui'], ['completed', 'Selesai'], ['cancelled', 'Dibatalkan']];
  const statusLabels = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', completed: 'Selesai', cancelled: 'Dibatalkan' };
  const dateLabel = (value) => formatBookingDate(value, 'short');
  const filteredItems = items.filter((booking) => {
    const matchesStatus = statusFilter === 'all' || booking.status === statusFilter || (statusFilter === 'cancelled' && booking.status === 'rejected');
    const term = search.trim().toLocaleLowerCase('id-ID');
    const matchesSearch = !term || `${booking.booking_code} ${booking.unit_name} ${booking.payment_method}`.toLocaleLowerCase('id-ID').includes(term);
    return matchesStatus && matchesSearch;
  });
  return <SiteShell view="bookings"><main className="flow-page transaction-page"><div className="section-head"><div><p className="eyebrow">AKUN PELANGGAN</p><h1>Booking saya</h1></div><a className="button button-dark" href={routeHref('booking')}>Booking baru <span>→</span></a></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!loading && items.length > 0 && <div className="transaction-tools"><label className="transaction-search"><Icon className="fa-solid fa-magnifying-glass"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kode atau unit" aria-label="Cari transaksi" /></label><div className="transaction-filters" role="tablist" aria-label="Filter status booking">{statusTabs.map(([value, label]) => <button type="button" role="tab" aria-selected={statusFilter === value} className={statusFilter === value ? 'is-active' : ''} key={value} onClick={() => setStatusFilter(value)}>{label}</button>)}</div></div>}
    {loading ? <LoadingState label="Memuat riwayat booking" variant="list" /> : items.length === 0 && !error ? <p className="state-message">Belum ada booking. <a href={routeHref('booking')}>Pilih unit untuk mulai.</a></p> : null}
    {!loading && items.length > 0 && filteredItems.length === 0 && <p className="state-message">Transaksi tidak ditemukan.</p>}
    <div className="transaction-list">{filteredItems.map((booking) => <article className="transaction-card" key={booking.id}>
      <header className="transaction-card-head"><span className="transaction-icon"><Icon className="fa-solid fa-calendar-check"/></span><div className="transaction-code"><b>{booking.booking_code}</b><small>{dateLabel(booking.created_at)}</small></div><span className={`status-pill status-${booking.status}`}>{statusLabels[booking.status] || booking_status(booking.status)}</span></header>
      <div className="transaction-product"><div className="transaction-product-image">{booking.unit_image ? <img src={assetUrl(booking.unit_image)} alt={booking.unit_name}/> : <Icon className="fa-solid fa-mobile-screen-button"/>}</div><div><h2>{booking.unit_name}</h2><p>{dateLabel(booking.start_date)} · {String(booking.start_time || '').slice(0, 5)} WIB</p><small>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'} · {booking.payment_method.toUpperCase()}</small></div></div>
      {booking.admin_note && <p className="transaction-admin-note">Catatan admin: {booking.admin_note}</p>}
      {booking.status === 'approved' && booking.due_at && <RentalTimer booking={booking}/>}
      <footer className="transaction-card-foot"><div className="transaction-total"><small>Total transaksi</small><b>{rupiah(booking.estimated_total)}</b></div><div className="transaction-actions">{booking.payment_method === 'qris' && booking.payment_status !== 'paid' && <a className="button button-quiet" href={routeHref('qris', { code: booking.booking_code })}>Lihat QRIS</a>}{booking.status === 'pending' && booking.payment_status !== 'paid' && <button className="button button-quiet" disabled={busyId === booking.id} onClick={() => cancelBooking(booking.id)}>Batalkan</button>}{booking.status === 'approved' && !booking.return_requested_at && <button className="button button-primary" disabled={busyId === booking.id} onClick={() => perform(booking.id, bookingApi.requestReturn)}>Ajukan pengembalian</button>}{booking.return_requested_at && <span className="unit-stock">Menunggu konfirmasi pengembalian</span>}</div></footer>
    </article>)}</div>
  </main></SiteShell>;
}


export default BookingsPage;
