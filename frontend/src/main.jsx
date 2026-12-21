import { Icon } from './icons.jsx';
import { MotionConfig, motion, useAnimationControls } from 'motion/react';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DialogProvider } from './dialogs.jsx';
import { installLanguageSupport } from './i18n.js';
import './tokens.css';
import './style.css';
import './legacy.css';
import './notifications.css';
import './legacy-cookie.css';
import './dark-surfaces.css';
import { AdminSessionProvider, DEV, LoadingState, SiteChrome, routeHref } from './runtime.jsx';

const HomePage = React.lazy(() => import('./pages/home.jsx'));
const CatalogPage = React.lazy(() => import('./pages/catalog.jsx'));
const PromosPage = React.lazy(() => import('./pages/promos.jsx'));
const AuthPage = React.lazy(() => import('./pages/auth.jsx'));
const BookingPage = React.lazy(() => import('./pages/booking.jsx'));
const BookingsPage = React.lazy(() => import('./pages/bookings.jsx'));
const QrisPage = React.lazy(() => import('./pages/qris.jsx'));
const AccountPage = React.lazy(() => import('./pages/account.jsx'));
const WhatsAppPage = React.lazy(() => import('./pages/whatsapp.jsx'));
const KycPage = React.lazy(() => import('./pages/kyc.jsx'));
const HelpPage = React.lazy(() => import('./pages/help.jsx'));
const AdminPage = React.lazy(() => import('./pages/admin-route.jsx'));
const AccountSettingsPage = React.lazy(() => import('./pages/settings.jsx'));

class PageErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, errorMessage: '' }; }
  static getDerivedStateFromError(error) { return { hasError: true, errorMessage: error?.message || 'Kesalahan tidak diketahui.' }; }
  componentDidCatch(error) { console.error('Halaman gagal dimuat:', error); }
  render() {
    if (this.state.hasError) return <main className="flow-page"><section className="flow-card"><h1>Halaman gagal dimuat</h1><p className="flow-lead">Aplikasi mengalami masalah saat menampilkan halaman. Ini belum tentu masalah koneksi.</p><details><summary>Detail masalah</summary><code className="page-error-detail">{this.state.errorMessage}</code></details><button className="button button-primary" type="button" onClick={() => window.location.reload()}>Muat ulang halaman</button></section></main>;
    return this.props.children;
  }
}

function RouteLoadingState({ view }) {
  const routeStates = {
    home: ['Memuat beranda', 'home'],
    units: ['Memuat katalog unit', 'cards'],
    promos: ['Memuat promo', 'promos'],
    login: ['Memuat halaman masuk', 'auth'],
    register: ['Memuat halaman pendaftaran', 'auth'],
    booking: ['Menyiapkan formulir booking', 'form'],
    bookings: ['Memuat riwayat booking', 'list'],
    qris: ['Memeriksa pembayaran QRIS', 'payment'],
    account: ['Memuat akun', 'profile'],
    whatsapp: ['Memuat verifikasi WhatsApp', 'verification'],
    kyc: ['Memuat verifikasi identitas', 'verification'],
    help: ['Memuat pusat bantuan', 'help'],
    admin: ['Memuat dashboard admin', 'dashboard'],
    'account-info': ['Memuat informasi akun', 'settings'],
    'account-security': ['Memuat keamanan akun', 'settings'],
    'account-more': ['Memuat pengaturan akun', 'settings'],
  };
  let [label, variant] = routeStates[view] || ['Menyiapkan halaman', 'cards'];
  if (view === 'admin') {
    const section = new URLSearchParams(window.location.search).get('section') || 'overview';
    const adminStates = {
      overview: ['Memuat ringkasan admin', 'dashboard'],
      bookings: ['Memuat daftar booking admin', 'list'],
      units: ['Memuat unit admin', 'cards'],
      promos: ['Memuat promo admin', 'promos'],
      users: ['Memuat pengguna admin', 'list'],
      areas: ['Memuat wilayah booking', 'dashboard'],
      analysis: ['Memuat analisis booking', 'dashboard'],
    };
    [label, variant] = adminStates[section] || adminStates.overview;
  }
  const flowView = ['login', 'register', 'qris', 'whatsapp', 'kyc', 'help'].includes(view);
  return <main className={flowView ? 'flow-page route-loading-page' : 'page-shell app-page route-loading-page'}>
    {flowView ? <section className="flow-card route-loading-card"><LoadingState label={label} variant={variant} /></section> : <LoadingState label={label} variant={variant} />}
  </main>;
}




























function CookieConsent() {
  const key = 'igadget_cookie_consent_v1';
  const [consent, setConsent] = useState(() => { try { return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || 'null'); } catch { return null; } });
  const [manage, setManage] = useState(false);
  const [personalization, setPersonalization] = useState(Boolean(consent?.personalization));
  const [analytics, setAnalytics] = useState(Boolean(consent?.analytics));
  function save(allowPersonalization, allowAnalytics) {
    const value = { version: 1, necessary: true, personalization: allowPersonalization, analytics: allowAnalytics, savedAt: new Date().toISOString() };
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { sessionStorage.setItem(key, JSON.stringify(value)); }
    if (!allowPersonalization) localStorage.removeItem('igadget_prefs');
    setConsent(value);
  }
  if (consent?.version === 1 && consent?.necessary === true && typeof consent?.personalization === 'boolean') return null;
  return <div className={`cookie-consent is-visible ${manage ? 'has-preferences' : ''}`}><div className="cookie-consent-backdrop" /><section className="cookie-dialog" role="dialog" aria-modal="true" aria-labelledby="cookie-title"><div className="cookie-dialog-content"><p className="cookie-eyebrow"><Icon className="fa-solid fa-shield-halved" /> Preferensi privasi</p><h2 id="cookie-title">Privasi Anda penting bagi kami</h2><p className="cookie-description">Penyimpanan yang diperlukan menjaga fitur utama website tetap berfungsi. Dengan izin Anda, kami dapat menyimpan preferensi seperti bahasa dan tampilan agar tetap sama saat Anda kembali.</p>{manage && <div className="cookie-preferences"><div className="cookie-preference-row"><span><strong>Cookie wajib</strong><small>Diperlukan untuk fungsi dasar website.</small></span><label className="cookie-switch"><input type="checkbox" checked disabled /><span /></label></div><div className="cookie-preference-row"><span><strong>Personalisasi</strong><small>Mengingat preferensi dan pengaturan Anda.</small></span><label className="cookie-switch"><input type="checkbox" checked={personalization} onChange={(event) => setPersonalization(event.target.checked)} /><span /></label></div><div className="cookie-preference-row"><span><strong>Analitik</strong><small>Mengizinkan analitik website saat fitur tersedia.</small></span><label className="cookie-switch"><input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} /><span /></label></div></div>}<div className="cookie-actions"><button className="cookie-button cookie-button-primary" onClick={() => save(true, true)}>Terima Semua</button><button className="cookie-button cookie-button-outline" onClick={() => manage ? save(personalization, analytics) : setManage(true)}>{manage ? 'Simpan Preferensi' : 'Kelola Preferensi'}</button><button className="cookie-button cookie-button-text" onClick={() => save(false, false)}>Tolak Non-Esensial</button></div></div></section></div>;
}

function App() {
  const [route, setRoute] = useState(() => `${window.location.pathname}${window.location.search}${window.location.hash}`);
  const pageAnimation = useAnimationControls();
  const previousRoute = React.useRef(route);
  React.useLayoutEffect(() => {
    if (previousRoute.current === route) return;
    previousRoute.current = route;
    const reduceMotion = document.documentElement.dataset.reduceMotion === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      pageAnimation.set({ opacity: 1, y: 0 });
      return;
    }
    pageAnimation.set({ opacity: 0, y: 7 });
    pageAnimation.start({ opacity: 1, y: 0, transition: { duration: 0.18, ease: 'easeOut' } });
  }, [route, pageAnimation]);
  useEffect(() => {
    const syncRoute = () => setRoute(`${window.location.pathname}${window.location.search}${window.location.hash}`);
    const onInternalLink = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.('a[href]');
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      const appPaths = new Set([window.location.pathname, new URL(DEV ? '/' : 'index.html', window.location.href).pathname]);
      if (!appPaths.has(destination.pathname)) return;
      if (destination.hash && destination.pathname === window.location.pathname && destination.search === window.location.search) return;
      event.preventDefault();
      if (destination.href !== window.location.href) window.history.pushState({}, '', destination.href);
      syncRoute();
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    document.addEventListener('click', onInternalLink);
    window.addEventListener('popstate', syncRoute);
    return () => {
      document.removeEventListener('click', onInternalLink);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);
  const params = new URL(route, window.location.href).searchParams;
  const legacyTab = params.get('tab');
  const requestedView = params.get('view') || ({ beranda: 'home', unit: 'units', promo: 'promos', akun: 'account', 'verifikasi-wa': 'whatsapp', verifikasi: 'kyc', 'bayar-qris': 'qris', bantuan: 'help', admin: 'admin' }[legacyTab] || legacyTab) || 'home';
  const view = requestedView === 'account-contact' ? 'account-info' : requestedView === 'account-preferences' || requestedView === 'system-settings' ? 'account' : requestedView;
  useEffect(() => { try { const prefs = JSON.parse(localStorage.getItem('igadget_prefs') || '{}'); document.documentElement.dataset.theme = prefs.theme || 'default'; document.documentElement.style.colorScheme = prefs.theme === 'dark' ? 'dark' : 'light'; document.documentElement.dataset.lang = prefs.lang || 'id'; document.documentElement.dataset.reduceMotion = prefs.compact ? '1' : '0'; document.documentElement.dataset.hidePromoDot = prefs.notif === false ? '1' : '0'; if (typeof window.igadgetApplyLanguage === 'function') window.igadgetApplyLanguage(prefs.lang || 'id'); } catch {} }, []);
  const page = view === 'units' ? <CatalogPage />
    : view === 'promos' ? <PromosPage />
      : view === 'login' || view === 'register' ? <AuthPage />
        : view === 'booking' ? <BookingPage />
          : view === 'bookings' ? <BookingsPage />
            : view === 'qris' ? <QrisPage />
              : view === 'account' ? <AccountPage />
                : view === 'whatsapp' ? <WhatsAppPage />
                  : view === 'kyc' ? <KycPage />
                    : view === 'help' ? <HelpPage />
                      : view === 'admin' ? <AdminPage />
                        : ['account-info', 'account-security', 'account-more'].includes(view) ? <AccountSettingsPage />
                        : <HomePage />;
  const isAuthView = view === 'login' || view === 'register';
  const hideChrome = isAuthView || view.startsWith('account-');
  return <>
    {!hideChrome && <SiteChrome view={view} hideHeader={view === 'kyc'} />}
    <MotionConfig reducedMotion="user"><motion.div animate={pageAnimation} initial={false} style={{ minWidth: 0 }}><PageErrorBoundary key={route}><React.Suspense fallback={<RouteLoadingState view={view} />}><React.Fragment key={route}>{page}</React.Fragment></React.Suspense></PageErrorBoundary></motion.div></MotionConfig>
  </>;
}

installLanguageSupport();
createRoot(document.getElementById('root')).render(<DialogProvider><AdminSessionProvider><App /><CookieConsent /></AdminSessionProvider></DialogProvider>);
