import { Icon } from '../icons.jsx';
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function CurrentBookingCard({ booking, onRefresh }) {
  const { confirm, alert } = useAppDialog();
  const [busy, setBusy] = useState(false);
  const isApproved = booking.status === 'approved';
  const waitingQris = booking.payment_method === 'qris' && booking.payment_status !== 'paid';
  const waitingCod = booking.payment_method === 'cod' && booking.status === 'pending';
  async function perform(action) {
    setBusy(true);
    try { await action(booking.id); onRefresh(); }
    catch (error) { await alert({ title: 'Booking belum berhasil diperbarui', message: error.message, tone: 'error' }); }
    finally { setBusy(false); }
  }
  async function cancelBooking() { if (await confirm({ title: 'Batalkan booking?', message: 'Booking ini akan dibatalkan. QRIS yang masih aktif juga akan dibatalkan.', confirmLabel: 'Batalkan booking', tone: 'danger' })) perform(bookingApi.cancel); }
  return <section className={`booking-current-card form-card ${isApproved ? 'is-rental-active' : 'is-rental-pending'}`}><div className="co-card-title"><span><Icon className={`fa-solid ${isApproved ? 'fa-mobile-screen-button' : 'fa-clipboard-check'}`} /> {isApproved ? 'Rental aktif' : 'Status booking'}</span><span className={`status-pill ${isApproved ? 'status-approved' : 'status-pending'}`}>{isApproved ? (booking.return_requested_at ? 'Menunggu konfirmasi kembali' : 'Disetujui admin') : (waitingQris ? 'Menunggu pembayaran' : 'Menunggu persetujuan')}</span></div><div className={`booking-flow-message ${booking.return_requested_at ? 'return-requested' : ''}`}><span className="booking-flow-icon"><Icon className={`fa-solid ${isApproved ? 'fa-circle-check' : waitingQris ? 'fa-qrcode' : 'fa-clock'}`} /></span><div><h2>{isApproved ? (booking.return_requested_at ? 'Menunggu konfirmasi pengembalian' : 'Booking disetujui — unit siap disewa') : (waitingQris ? 'Selesaikan pembayaran Anda' : 'Pengajuan Anda menunggu persetujuan admin')}</h2><p>{isApproved ? 'Ajukan pengembalian setelah selesai menggunakan unit.' : waitingQris ? 'Setelah pembayaran QRIS terkonfirmasi, admin akan meninjau booking ini.' : 'Kami akan memberi kabar setelah admin menyetujui atau menolak booking.'}</p></div></div><div className="booking-current-unit"><div className="booking-current-thumb">{booking.unit_image ? <img src={assetUrl(booking.unit_image)} alt={booking.unit_name} /> : <Icon className="fa-solid fa-mobile-screen-button" />}</div><div className="booking-current-unit-copy"><small>UNIT YANG DISEWA</small><b>{booking.unit_name}</b><span>{booking.district}{booking.village ? ` · ${booking.village}` : ''}</span></div><div className="booking-current-price"><small>Total booking</small><b>{rupiah(booking.estimated_total)}</b></div></div>{!isApproved && <div className="booking-current-details"><span>Tanggal &amp; jam</span><b>{booking.start_date} {String(booking.start_time || '').slice(0,5)}</b><span>Durasi</span><b>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}{booking.bonus_duration_value ? ` + bonus ${booking.bonus_duration_value} ${booking.bonus_duration_unit === 'hour' ? 'jam' : 'hari'}` : ''}</b><span>Pembayaran</span><b>{booking.payment_method.toUpperCase()} · {booking.payment_status}</b></div>}{(waitingQris || waitingCod) && <a className="button button-primary booking-flow-action" href={routeHref('qris', { code: booking.booking_code })}>{waitingQris ? 'Lanjutkan pembayaran QRIS' : 'Lihat status booking'} <Icon className="fa-solid fa-arrow-right" /></a>}{isApproved && !booking.return_requested_at && <button className="button button-primary booking-flow-action" disabled={busy} onClick={() => perform(bookingApi.requestReturn)}>Ajukan pengembalian unit</button>}{!isApproved && booking.payment_status !== 'paid' && <button className="booking-cancel-button" disabled={busy} onClick={cancelBooking}>Batalkan booking</button>}</section>;
}


function BookingsPage() {
  const { confirm } = useAppDialog();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { bookingApi.list().then((result) => setItems(result.data)).catch((reason) => setError(reason.message)).finally(() => setLoading(false)); }, [refresh]);
  async function perform(id, action) {
    setBusyId(id); setError('');
    try { await action(id); setRefresh((value) => value + 1); }
    catch (reason) { setError(reason.message); }
    finally { setBusyId(null); }
  }
  async function cancelBooking(id) { if (await confirm({ title: 'Batalkan booking?', message: 'Booking ini akan dibatalkan. QRIS yang masih aktif juga akan dibatalkan.', confirmLabel: 'Batalkan booking', tone: 'danger' })) perform(id, bookingApi.cancel); }
  return <SiteShell view="bookings"><main className="flow-page"><div className="section-head"><div><p className="eyebrow">AKUN PELANGGAN</p><h1>Booking saya.</h1></div><a className="button button-dark" href={routeHref('booking')}>Booking baru <span>→</span></a></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading ? <LoadingState label="Memuat riwayat booking" variant="list" /> : items.length === 0 && !error && <p className="state-message">Belum ada booking. <a href={routeHref('booking')}>Pilih unit untuk mulai.</a></p>}
    <div className="booking-list">{items.map((booking) => <article className="booking-item" key={booking.id}>
      <div className="booking-item-main"><p className="eyebrow">{booking.booking_code}</p><h2>{booking.unit_name}</h2><p>{booking.start_date || 'Jadwal belum tersedia'} · {booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}</p><p>{booking_status(booking.status)} · {booking.payment_status === 'paid' ? 'Lunas' : booking.payment_method.toUpperCase()}</p><b>{rupiah(booking.estimated_total)}</b>{booking.admin_note && <p className="notice-box">Catatan admin: {booking.admin_note}</p>}{booking.status === 'approved' && booking.due_at && <RentalTimer booking={booking} />}</div>
      <div className="booking-actions">{booking.status === 'pending' && (booking.payment_method === 'qris' || booking.payment_method === 'cod') && <a className="text-action" href={routeHref('qris', { code: booking.booking_code })}>{booking.payment_method === 'qris' && booking.payment_status !== 'paid' ? 'Lihat QRIS / status' : 'Lihat status booking'}</a>}{booking.status === 'pending' && booking.payment_status !== 'paid' && <button className="button button-quiet" disabled={busyId === booking.id} onClick={() => cancelBooking(booking.id)}>Batalkan</button>}{booking.status === 'approved' && !booking.return_requested_at && <button className="button button-quiet" disabled={busyId === booking.id} onClick={() => perform(booking.id, bookingApi.requestReturn)}>Ajukan pengembalian</button>}{booking.return_requested_at && <span className="unit-stock">Menunggu konfirmasi pengembalian</span>}</div>
    </article>)}</div>
  </main></SiteShell>;
}


export default BookingsPage;
