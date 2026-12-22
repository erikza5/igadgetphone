import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function QrisPage() {
  const code = new URLSearchParams(window.location.search).get('code') || '';
  const [booking, setBooking] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const list = await bookingApi.list();
        const record = list.data.find((item) => item.booking_code === code);
        if (!record) throw new Error('Booking tidak ditemukan.');
        if (!cancelled) setBooking(record);
        if (record.payment_method !== 'qris') {
          if (!cancelled) { setPaymentStatus(record.payment_status); setError(''); }
          return;
        }
        const result = await paymentApi.qrisStatus(code);
        if (!cancelled) { setPaymentStatus(result.payment_status); setError(''); }
      } catch (reason) { if (!cancelled) setError(reason.message); }
      finally { if (!cancelled) setInitialLoading(false); }
    }
    refresh();
    const timer = window.setInterval(() => setTick((value) => value + 1), 10000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [code, tick]);
  const isCod = booking?.payment_method === 'cod';
  return <SiteShell view="bookings"><main className="flow-page">{initialLoading ? <LoadingState label={isCod ? 'Memeriksa status booking' : 'Memeriksa pembayaran QRIS'} variant="form" /> : <section className="flow-card payment-card"><p className="eyebrow">{isCod ? 'STATUS BOOKING' : 'PEMBAYARAN QRIS'}</p><h1>{isCod ? 'Booking menunggu konfirmasi.' : paymentStatus === 'paid' ? 'Pembayaran diterima.' : 'Selesaikan pembayaran.'}</h1>{booking && <p className="flow-lead">{booking.booking_code} · {booking.unit_name} · {rupiah(booking.estimated_total)}</p>}{error && <p className="form-error" role="alert">{error}</p>}{isCod ? <><p className="notice-box">Pesanan COD Anda sudah diterima. Admin akan mengonfirmasi booking dan menghubungi Anda melalui WhatsApp.</p>{booking && <div className="booking-wait-details"><p><span>Jadwal</span><b>{new Date(`${String(booking.start_date).slice(0, 10)}T00:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {String(booking.start_time || '').slice(0, 5)} WIB</b></p><p><span>Durasi</span><b>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}</b></p><p><span>Metode pembayaran</span><b>COD · Bayar saat pengambilan/pengantaran</b></p><p><span>Total</span><b>{rupiah(booking.estimated_total)}</b></p></div>}</> : paymentStatus === 'paid' ? <p className="notice-box">Status lunas dikonfirmasi oleh Midtrans.</p> : booking?.qris_qr_url ? <img className="qris-image" src={booking.qris_qr_url} alt="Kode QRIS pembayaran" /> : booking?.qris_qr_string ? <p className="qris-string">{booking.qris_qr_string}</p> : <p className="state-message">QRIS belum tersedia. Buka booking untuk memeriksa status terbaru.</p>}{!isCod && <p>Status: <b>{paymentStatus || booking?.payment_status || 'memuat'}</b></p>}<a className="button button-dark" href={routeHref('bookings')}>Kembali ke booking <span>→</span></a></section>}</main></SiteShell>;
}


export default QrisPage;
