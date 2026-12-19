import * as runtime from '../runtime.jsx';
import '../account-settings.css';

const { React, useState, routeHref, SiteShell } = runtime;

export default function SystemSettingsPage() {
  const [savedNotice, setSavedNotice] = useState('');
  const [prefs, setPrefs] = useState(() => {
    try { return { theme: 'default', lang: 'id', notif: true, compact: false, ...JSON.parse(localStorage.getItem('igadget_prefs') || '{}') }; }
    catch { return { theme: 'default', lang: 'id', notif: true, compact: false }; }
  });
  function save(next) {
    const value = { ...prefs, ...next }; setPrefs(value);
    try { localStorage.setItem('igadget_prefs', JSON.stringify(value)); } catch {}
    document.documentElement.dataset.theme = value.theme;
    document.documentElement.style.colorScheme = value.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.lang = value.lang;
    document.documentElement.dataset.reduceMotion = value.compact ? '1' : '0';
    document.documentElement.dataset.hidePromoDot = value.notif ? '0' : '1';
    if (typeof window.igadgetApplyLanguage === 'function') window.igadgetApplyLanguage(value.lang);
    setSavedNotice(value.lang === 'en' ? 'Settings saved.' : 'Pengaturan sistem disimpan.');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }
  return <SiteShell view="account"><main className="flow-page kyc-page account-settings-page"><section className="flow-card kyc-card account-settings-card">
    <div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('account')}><i className="fa-solid fa-arrow-left" />Kembali ke Akun</a><div className="kyc-card-title"><b>Pengaturan sistem</b><small>Preferensi aplikasi</small></div></div>
    <div className="account-settings-page-heading"><span><i className="fa-solid fa-sliders" /></span><div><h1>Pengaturan sistem</h1><p>Atur bahasa, tema, notifikasi, dan tampilan aplikasi pada perangkat ini.</p></div></div>
    <div className="account-settings-preferences">
      <article className="form-card account-form-card"><span className="account-card-icon"><i className="fa-solid fa-globe" /></span><h2>Bahasa &amp; tema</h2>
        <label>Bahasa aplikasi<select value={prefs.lang} onChange={(event) => save({ lang: event.target.value })}><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></label>
        <div className="sys-theme-group"><span className="sys-field-label">Tema tampilan</span><div className="sys-theme-options" role="radiogroup" aria-label="Pilih tema">{[['default','fa-circle-half-stroke','Default'],['light','fa-sun','Terang'],['dark','fa-moon','Gelap']].map(([theme, icon, label]) => <button key={theme} type="button" className={`sys-theme-btn ${prefs.theme === theme ? 'is-active' : ''}`} aria-checked={prefs.theme === theme} role="radio" onClick={() => save({ theme })}><i className={`fa-solid ${icon}`} /><span>{label}</span></button>)}</div></div>
      </article>
      <article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-solid fa-sliders" /></span><h2>Preferensi lainnya</h2>
        <label className="sys-toggle-row"><span><b>Notifikasi promo &amp; status</b><small>Tampilkan penanda info promo aktif di header</small></span><input type="checkbox" checked={prefs.notif} onChange={(event) => save({ notif: event.target.checked })} /></label>
        <label className="sys-toggle-row"><span><b>Mode hemat animasi</b><small>Kurangi efek transisi untuk perangkat lebih ringan</small></span><input type="checkbox" checked={prefs.compact} onChange={(event) => save({ compact: event.target.checked })} /></label>
        <p className="sys-save-status" aria-live="polite">{savedNotice}</p>
      </article>
    </div>
  </section></main></SiteShell>;
}
