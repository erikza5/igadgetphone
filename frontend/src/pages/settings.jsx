import * as runtime from '../runtime.jsx';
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

function Preferences({ customer }) {
  const [savedNotice, setSavedNotice] = useState('');
  const [prefs, setPrefs] = useState(() => {
    try { return { theme: 'default', lang: 'id', notif: true, compact: false, ...JSON.parse(localStorage.getItem('igadget_prefs') || '{}') }; }
    catch { return { theme: 'default', lang: 'id', notif: true, compact: false }; }
  });

  function save(next) {
    const value = { ...prefs, ...next };
    setPrefs(value);
    try { localStorage.setItem('igadget_prefs', JSON.stringify(value)); } catch {}
    document.documentElement.dataset.theme = value.theme;
    document.documentElement.style.colorScheme = value.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.lang = value.lang;
    document.documentElement.dataset.reduceMotion = value.compact ? '1' : '0';
    document.documentElement.dataset.hidePromoDot = value.notif ? '0' : '1';
    if (typeof window.igadgetApplyLanguage === 'function') window.igadgetApplyLanguage(value.lang);
    setSavedNotice(value.lang === 'en' ? 'Settings saved.' : 'Pengaturan disimpan.');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }

  return <div className="account-settings-preferences">
    <article className="form-card account-form-card">
      <span className="account-card-icon"><i className="fa-solid fa-globe" /></span><h2>Bahasa &amp; tema</h2>
      <label>Bahasa aplikasi<select value={prefs.lang} onChange={(event) => save({ lang: event.target.value })}><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></label>
      <div className="sys-theme-group"><span className="sys-field-label">Tema tampilan</span><div className="sys-theme-options" role="radiogroup" aria-label="Pilih tema">{[['default','fa-circle-half-stroke','Default'],['light','fa-sun','Terang'],['dark','fa-moon','Gelap']].map(([theme, icon, label]) => <button key={theme} type="button" className={`sys-theme-btn ${prefs.theme === theme ? 'is-active' : ''}`} aria-checked={prefs.theme === theme} role="radio" onClick={() => save({ theme })}><i className={`fa-solid ${icon}`} /><span>{label}</span></button>)}</div></div>
    </article>
    <article className="form-card account-form-card">
      <span className="account-card-icon light"><i className="fa-solid fa-sliders" /></span><h2>Preferensi lainnya</h2>
      <label className="sys-toggle-row"><span><b>Notifikasi promo &amp; status</b><small>Tampilkan penanda info promo aktif di header</small></span><input type="checkbox" checked={prefs.notif} onChange={(event) => save({ notif: event.target.checked })} /></label>
      <label className="sys-toggle-row"><span><b>Mode hemat animasi</b><small>Kurangi efek transisi untuk perangkat lebih ringan</small></span><input type="checkbox" checked={prefs.compact} onChange={(event) => save({ compact: event.target.checked })} /></label>
      <p className="sys-save-status" aria-live="polite">{savedNotice}</p>
    </article>
  </div>;
}

export default function AccountSettingsPage() {
  const section = new URLSearchParams(window.location.search).get('view');
  if (section === 'account-info') return <AccountSettingsFrame title="Informasi Pribadi" subtitle="Perbarui nama dan foto profil Anda." icon="fa-user-pen">{(customer, save) => <ProfileEditor customer={customer} onSave={save} section="profile" />}</AccountSettingsFrame>;
  if (section === 'account-contact') return <AccountSettingsFrame title="Kontak" subtitle="Kelola nomor WhatsApp yang terhubung dengan akun." icon="fa-address-book">{(customer, save) => <ProfileEditor customer={customer} onSave={save} section="contact" />}</AccountSettingsFrame>;
  if (section === 'account-security') return <AccountSettingsFrame title="Keamanan Akun" subtitle="Periksa status keamanan dan jaga akses akun Anda." icon="fa-shield-halved">{(customer) => <div className="account-security-settings"><article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-solid fa-lock" /></span><h2>Status akun</h2><dl><div><dt>Username</dt><dd>@{customer.username}</dd></div><div><dt>WhatsApp</dt><dd>{customer.wa_verified ? 'Terverifikasi' : 'Belum diverifikasi'}</dd></div><div><dt>Status akses</dt><dd>{customer.account_status === 'active' ? 'Aktif' : customer.account_status || 'Aktif'}</dd></div></dl></article><article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-solid fa-shield-halved" /></span><h2>Lindungi akun Anda</h2><p>Jangan bagikan kata sandi atau kode OTP kepada siapa pun. Kode OTP hanya digunakan untuk memverifikasi nomor WhatsApp Anda.</p><p>Untuk bantuan pemulihan kata sandi, hubungi admin agar kepemilikan akun dapat diperiksa.</p><a className="button button-light-blue" href={routeHref('help')}>Buka pusat bantuan</a></article></div>}</AccountSettingsFrame>;
  if (section === 'account-preferences') return <AccountSettingsFrame title="Preferensi" subtitle="Atur bahasa, tema, dan tampilan aplikasi." icon="fa-sliders">{(customer) => <Preferences customer={customer} />}</AccountSettingsFrame>;
  return <AccountSettingsFrame title="Bantuan & lainnya" subtitle="Informasi layanan dan dukungan akun." icon="fa-circle-info">{() => <div className="account-security-settings"><article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-solid fa-mobile-screen-button" /></span><h2>Tentang iGadget Phone</h2><p>iGadget Phone membantu Anda menyewa iPhone untuk kebutuhan pribadi, pekerjaan, dan acara di Sumenep.</p><a className="button button-light-blue" href={routeHref('units')}>Lihat unit tersedia</a></article><article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-regular fa-circle-question" /></span><h2>Butuh bantuan?</h2><p>Temukan jawaban tentang booking dan akun, atau hubungi tim dukungan.</p><a className="button button-primary" href={routeHref('help')}>Pusat bantuan</a></article></div>}</AccountSettingsFrame>;
}
