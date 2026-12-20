import { Icon } from '../icons.jsx';
import * as runtime from '../runtime.jsx';
import '../account-settings.css';
import ProfileEditor from './profile-editor.jsx';

const { React, useContext, useEffect, useState, authApi, routeHref, AdminSessionContext, LoadingState } = runtime;

function AccountSettingsFrame({ title, subtitle, icon, children, hideHeading = false }) {
  const { setCustomer: setSessionCustomer } = useContext(AdminSessionContext);
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authApi.current().then(({ data }) => {
      if (!active) return;
      setCustomer(data);
      setSessionCustomer(data);
    }).catch((reason) => {
      if (active && reason.status !== 401 && reason.status !== 403) setError(reason.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [setSessionCustomer]);

  function saveCustomer(updated) {
    setCustomer(updated);
    setSessionCustomer(updated);
  }

  return <main className="flow-page account-settings-page">
    <section className="account-settings-card">
      <div className="account-settings-top">
        <a className="account-settings-back" href={routeHref('account')}><Icon className="fa-solid fa-arrow-left" />Kembali ke Akun</a>
      </div>
      {!hideHeading && <div className="account-settings-page-heading"><span><Icon className={`fa-solid ${icon}`} /></span><div><h1>{title}</h1><p>{subtitle}</p></div></div>}
      {loading && <LoadingState label="Memuat pengaturan akun" variant="form" />}
      {!loading && !customer && <div className="form-card account-settings-login"><p>{error || 'Masuk untuk membuka pengaturan akun.'}</p><a className="button button-primary" href={routeHref('login')}>Masuk</a></div>}
      {!loading && customer && children(customer, saveCustomer)}
    </section>
  </main>;
}

function PasswordChange({ customer }) {
  const [sent, setSent] = useState(false); const [otp, setOtp] = useState(''); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('');
  const [devOtp, setDevOtp] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  async function send(event) { event.preventDefault(); setBusy(true); setNotice(''); try { const result = await authApi.sendPasswordOtp(); setSent(true); setDevOtp(result.dev_otp || ''); setNotice(result.message || 'Kode OTP dikirim.'); } catch (error) { setNotice(error.message); } finally { setBusy(false); } }
  async function change(event) { event.preventDefault(); setNotice(''); if (password !== confirm) { setNotice('Konfirmasi password belum sama.'); return; } setBusy(true); try { const result = await authApi.changePasswordWithOtp(otp, password); setNotice(result.message || 'Password berhasil diperbarui.'); setOtp(''); setPassword(''); setConfirm(''); setSent(false); setDevOtp(''); } catch (error) { setNotice(error.message); } finally { setBusy(false); } }
  return <details className="form-card account-form-card security-password-card password-change-dropdown"><summary><span className="account-card-icon light"><Icon className="fa-solid fa-key" /></span><span className="password-change-summary-copy"><b>Ganti password dengan OTP</b><small>Gunakan kode OTP WhatsApp untuk mengganti password.</small></span><Icon className="fa-solid fa-chevron-down password-change-chevron" /></summary><div className="password-change-content">
    <p className="password-change-description">Kode dikirim ke WhatsApp terverifikasi{customer.phone ? ` ${customer.phone}` : ''} dan berlaku 5 menit.</p>
    {!sent ? <button className="button button-primary" type="button" disabled={busy || !customer.wa_verified} onClick={send}>{busy ? 'Mengirim...' : 'Kirim OTP ke WhatsApp'}</button> : <form className="flow-form" onSubmit={change}><label>Kode OTP<input required inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digit" /></label><label>Password baru<input required type="password" autoComplete="new-password" minLength="8" maxLength="128" value={password} onChange={(event) => setPassword(event.target.value)} /></label><label>Ulangi password baru<input required type="password" autoComplete="new-password" minLength="8" maxLength="128" value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label><button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Verifikasi OTP dan ganti password'}</button><button className="button button-quiet" type="button" disabled={busy} onClick={send}>Kirim ulang OTP</button></form>}
    {!customer.wa_verified && <p className="notice-box">Verifikasi nomor WhatsApp terlebih dahulu di Keamanan Akun.</p>}{devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}{notice && <p className={notice.includes('berhasil') || notice.includes('dikirim') ? 'notice notice-success' : 'form-error'} role="status">{notice}</p>}
  </div></details>;
}

export default function AccountSettingsPage() {
  const section = new URLSearchParams(window.location.search).get('view');
  if (section === 'account-info') return <AccountSettingsFrame hideHeading title="Informasi Pribadi" subtitle="Perbarui data profil Anda. Nomor WhatsApp ditampilkan sebagai informasi." icon="fa-user-pen">{(customer, save) => <ProfileEditor customer={customer} onSave={save} section="personal" />}</AccountSettingsFrame>;
  if (section === 'account-security') return <AccountSettingsFrame hideHeading title="Keamanan Akun" subtitle="Kelola nomor WhatsApp dan keamanan masuk Anda." icon="fa-shield-halved">{(customer, save) => <div className="account-security-settings"><article className="form-card account-form-card security-status-card"><div className="security-card-heading"><span className="account-card-icon"><Icon className="fa-solid fa-shield-halved" /></span><div><h2>Status akun</h2><p>Ringkasan keamanan dan kontak akun Anda.</p></div></div><dl><div><dt>Username</dt><dd>@{customer.username}</dd></div><div><dt>WhatsApp</dt><dd><span className={`security-state ${customer.wa_verified ? 'is-good' : 'is-pending'}`}><Icon className={`fa-solid ${customer.wa_verified ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />{customer.wa_verified ? 'Terverifikasi' : 'Belum diverifikasi'}</span></dd></div><div><dt>Status akses</dt><dd><span className="security-state is-good"><Icon className="fa-solid fa-circle-check" />{customer.account_status === 'active' ? 'Aktif' : customer.account_status || 'Aktif'}</span></dd></div></dl></article><ProfileEditor customer={customer} onSave={save} section="contact" /><PasswordChange customer={customer} /></div>}</AccountSettingsFrame>;
  return <AccountSettingsFrame title="Bantuan & lainnya" subtitle="Informasi layanan dan dukungan akun." icon="fa-circle-info">{() => <div className="account-security-settings account-more-settings"><article className="form-card account-form-card account-about-card"><div className="account-about-hero-icon"><Icon className="fa-solid fa-mobile-screen-button" /></div><p className="eyebrow">RENTAL IPHONE SUMENEP</p><h2>Lebih mudah, dari pilih unit sampai booking.</h2><p>iGadget Phone membantu Anda menyewa iPhone untuk kebutuhan pribadi, pekerjaan, dan acara di Sumenep.</p><div className="account-about-highlights"><span><Icon className="fa-solid fa-mobile-screen-button" /> Pilihan unit</span><span><Icon className="fa-solid fa-calendar-check" /> Jadwal fleksibel</span><span><Icon className="fa-solid fa-location-dot" /> Layanan Sumenep</span></div><a className="button button-light-blue" href={routeHref('units')}>Jelajahi unit <Icon className="fa-solid fa-arrow-right" /></a></article><article className="form-card account-form-card account-help-card"><span className="account-card-icon light"><Icon className="fa-regular fa-circle-question" /></span><div><h2>Perlu bantuan?</h2><p>Buka pusat bantuan untuk melihat panduan booking dan informasi akun.</p></div><a className="button button-primary" href={routeHref('help')}>Buka pusat bantuan <Icon className="fa-solid fa-arrow-right" /></a></article></div>}</AccountSettingsFrame>;
}
