/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function WhatsAppPage() {
  const [customer, setCustomer] = useState(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => { authApi.current().then((result) => { setCustomer(result.data); setPhone(result.data.phone || ''); }).catch((error) => setMessage(error.message)).finally(() => setLoading(false)); }, []);
  async function send(event) { event.preventDefault(); setBusy(true); setMessage(''); try { const result = await authApi.sendOtp(phone); setSent(true); setDevOtp(result.dev_otp || ''); setMessage(result.message); } catch (error) { setMessage(error.message); } finally { setBusy(false); } }
  async function verify(event) { event.preventDefault(); setBusy(true); setMessage(''); try { const result = await authApi.verifyOtp(otp); setCustomer(result.data); setSent(false); setDevOtp(''); setMessage('Nomor WhatsApp terverifikasi.'); } catch (error) { setMessage(error.message); } finally { setBusy(false); } }
  if (loading) return <SiteShell view="account"><main className="flow-page"><LoadingState label="Memuat verifikasi WhatsApp" variant="form" /></main></SiteShell>;
  if (!customer) return <SiteShell view="account"><main className="flow-page"><section className="flow-card"><h1>Masuk untuk verifikasi WhatsApp.</h1><a className="button button-dark" href={routeHref('login')}>Masuk</a><p>{message}</p></section></main></SiteShell>;
  return <SiteShell view="account"><main className="flow-page"><section className="flow-card"><p className="eyebrow">KEAMANAN KONTAK</p><h1>Verifikasi WhatsApp.</h1><p className="flow-lead">Kode OTP berlaku selama lima menit. Nomor lama akan dilepas saat meminta nomor baru.</p>{customer.wa_verified && <div className="notice-box">Nomor {customer.phone} sudah terverifikasi.</div>}<form className="flow-form" onSubmit={send}><label>Nomor WhatsApp<input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="081234567890" /></label><button className="button button-dark" disabled={busy}>Kirim OTP</button></form>{sent && <form className="flow-form" onSubmit={verify}><label>Kode OTP<input required inputMode="numeric" maxLength="6" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} /></label><button className="button button-dark" disabled={busy}>Verifikasi nomor</button></form>}{devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}{message && <p className="notice-box" role="status">{message}</p>}</section></main></SiteShell>;
}


export default WhatsAppPage;
