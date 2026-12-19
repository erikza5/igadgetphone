import * as runtime from '../runtime.jsx';
import '../account-settings.css';
import ProfileEditor from './profile-editor.jsx';

const { React, useContext, useEffect, useState, authApi, routeHref, AdminSessionContext, LoadingState } = runtime;

function AccountSettingsFrame({ title, subtitle, icon, children }) {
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

  return <main className="flow-page kyc-page account-settings-page">
    <section className="flow-card kyc-card account-settings-card">
      <div className="kyc-card-top">
        <a className="kyc-back-link" href={routeHref('account')}><i className="fa-solid fa-arrow-left" />Kembali ke Akun</a>
        <div className="kyc-card-title"><b>{title}</b><small>Pengaturan akun</small></div>
      </div>
      <div className="account-settings-page-heading"><span><i className={`fa-solid ${icon}`} /></span><div><h1>{title}</h1><p>{subtitle}</p></div></div>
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
  return <article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-solid fa-key" /></span><h2>Ganti password dengan OTP</h2><p>Kode verifikasi dikirim ke WhatsApp terverifikasi{customer.phone ? ` ${customer.phone}` : ''} dan berlaku 5 menit.</p>
    {!sent ? <button className="button button-primary" type="button" disabled={busy || !customer.wa_verified} onClick={send}>{busy ? 'Mengirim...' : 'Kirim OTP ke WhatsApp'}</button> : <form className="flow-form" onSubmit={change}><label>Kode OTP<input required inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digit" /></label><label>Password baru<input required type="password" autoComplete="new-password" minLength="8" maxLength="128" value={password} onChange={(event) => setPassword(event.target.value)} /></label><label>Ulangi password baru<input required type="password" autoComplete="new-password" minLength="8" maxLength="128" value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label><button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Verifikasi OTP dan ganti password'}</button><button className="button button-quiet" type="button" disabled={busy} onClick={send}>Kirim ulang OTP</button></form>}
    {!customer.wa_verified && <p className="notice-box">Verifikasi nomor WhatsApp terlebih dahulu di Keamanan Akun.</p>}{devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}{notice && <p className={notice.includes('berhasil') || notice.includes('dikirim') ? 'notice notice-success' : 'form-error'} role="status">{notice}</p>}
  </article>;
}

export default function AccountSettingsPage() {
  const section = new URLSearchParams(window.location.search).get('view');
  if (section === 'account-info') return <AccountSettingsFrame title="Informasi Pribadi" subtitle="Nomor WhatsApp yang terhubung dengan akun Anda." icon="fa-user-pen">{(customer) => <article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-brands fa-whatsapp" /></span><h2>Nomor WhatsApp</h2><p>Nomor ini digunakan untuk komunikasi dan verifikasi akun.</p><label>Nomor terdaftar<input value={customer.phone || 'Belum ditambahkan'} readOnly disabled /></label><p className={customer.wa_verified ? 'notice notice-success' : 'notice-box'}>{customer.wa_verified ? 'Nomor WhatsApp terverifikasi.' : 'Nomor WhatsApp belum diverifikasi.'}</p></article>}</AccountSettingsFrame>;
  if (section === 'account-security') return <AccountSettingsFrame title="Keamanan Akun" subtitle="Kelola nomor WhatsApp dan keamanan masuk Anda." icon="fa-shield-halved">{(customer, save) => <div className="account-security-settings"><article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-solid fa-lock" /></span><h2>Status akun</h2><dl><div><dt>Username</dt><dd>@{customer.username}</dd></div><div><dt>WhatsApp</dt><dd>{customer.wa_verified ? 'Terverifikasi' : 'Belum diverifikasi'}</dd></div><div><dt>Status akses</dt><dd>{customer.account_status === 'active' ? 'Aktif' : customer.account_status || 'Aktif'}</dd></div></dl></article><ProfileEditor customer={customer} onSave={save} section="contact" /><PasswordChange customer={customer} /></div>}</AccountSettingsFrame>;
  return <AccountSettingsFrame title="Bantuan & lainnya" subtitle="Informasi layanan dan dukungan akun." icon="fa-circle-info">{() => <div className="account-security-settings"><article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-solid fa-mobile-screen-button" /></span><h2>Tentang iGadget Phone</h2><p>iGadget Phone membantu Anda menyewa iPhone untuk kebutuhan pribadi, pekerjaan, dan acara di Sumenep.</p><a className="button button-light-blue" href={routeHref('units')}>Lihat unit tersedia</a></article><article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-regular fa-circle-question" /></span><h2>Butuh bantuan?</h2><p>Temukan jawaban tentang booking dan akun, atau hubungi tim dukungan.</p><a className="button button-primary" href={routeHref('help')}>Pusat bantuan</a></article></div>}</AccountSettingsFrame>;
}
