import { Icon } from './icons.jsx';
import { motion } from 'motion/react';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah } from './api.js';
import { DialogProvider, useAppDialog } from './dialogs.jsx';
import logoLight from '../../assets/img/logo-light.png';
import logoDark from '../../assets/img/logo-dark.png';
const DEV = import.meta.env.DEV;
const routeHref = (view, query = {}) => {
  const url = new URL(DEV ? '/' : 'index.html', window.location.href);
  if (view && view !== 'home') url.searchParams.set('view', view);
  for (const [key, value] of Object.entries(query)) if (value) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
};
const AdminSessionContext = createContext({ isAdmin: false, customer: null, setCustomer: () => {} });

let kycFaceApiPromise;
function loadExternalScript({ selector, dataKey, globalName, urls, label }) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  const stale = document.querySelector(selector);
  if (stale && stale.dataset.loaded !== 'true') stale.remove();
  let lastError;
  const attempt = (index) => {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (index >= urls.length) return Promise.reject(lastError || new Error(`${label} tidak dapat dimuat.`));
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.dataset[dataKey] = 'true';
      script.src = urls[index];
      let timeout;
      const cleanup = () => { window.clearTimeout(timeout); script.onload = null; script.onerror = null; };
      script.onload = () => {
        cleanup();
        if (window[globalName]) { script.dataset.loaded = 'true'; resolve(window[globalName]); }
        else { script.remove(); lastError = new Error(`${label} tidak tersedia setelah dimuat.`); attempt(index + 1).then(resolve, reject); }
      };
      script.onerror = () => { cleanup(); script.remove(); lastError = new Error(`${label} gagal dimuat dari CDN.`); attempt(index + 1).then(resolve, reject); };
      timeout = window.setTimeout(() => { cleanup(); script.remove(); lastError = new Error(`${label} terlalu lama dimuat.`); attempt(index + 1).then(resolve, reject); }, 20000);
      document.head.appendChild(script);
    });
  };
  return attempt(0);
}

async function loadKycFaceApi(withRecognition = false, withSsdDetector = false) {
  if (!window.faceapi) {
    if (!kycFaceApiPromise) kycFaceApiPromise = loadExternalScript({ selector: 'script[data-ig-face-api]', dataKey: 'igFaceApi', globalName: 'faceapi', urls: ['/assets/react/face-api/face-api.min.js', 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js'], label: 'Library pemeriksaan wajah' });
    try { await kycFaceApiPromise; } catch (error) { kycFaceApiPromise = null; throw error; }
  }
  const api = window.faceapi;
  const modelPaths = ['/assets/react/face-api/weights', 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights'];
  let modelError;
  for (const modelPath of modelPaths) {
    try {
      const loading = Promise.all([
        api.nets.tinyFaceDetector.isLoaded ? Promise.resolve() : api.nets.tinyFaceDetector.loadFromUri(modelPath),
        api.nets.faceLandmark68Net.isLoaded ? Promise.resolve() : api.nets.faceLandmark68Net.loadFromUri(modelPath),
        ...(withSsdDetector ? [api.nets.ssdMobilenetv1.isLoaded ? Promise.resolve() : api.nets.ssdMobilenetv1.loadFromUri(modelPath)] : []),
        ...(withRecognition ? [api.nets.ssdMobilenetv1.isLoaded ? Promise.resolve() : api.nets.ssdMobilenetv1.loadFromUri(modelPath)] : []),
        ...(withRecognition ? [api.nets.faceRecognitionNet.isLoaded ? Promise.resolve() : api.nets.faceRecognitionNet.loadFromUri(modelPath)] : []),
      ]);
      let timeout;
      const timeoutMs = withSsdDetector || withRecognition ? 30000 : 12000;
      await Promise.race([loading, new Promise((_, reject) => { timeout = window.setTimeout(() => reject(new Error('Pemuatan model wajah melewati batas waktu.')), timeoutMs); })]).finally(() => window.clearTimeout(timeout));
      modelError = null;
      break;
    } catch (error) { modelError = error; }
  }
  if (modelError) throw new Error(`Model wajah gagal dimuat: ${modelError.message || 'jaringan tidak tersedia.'}`);
  return api;
}

let kycOcrPromise;
async function loadKycOcr() {
  if (!window.Tesseract) {
    if (!kycOcrPromise) kycOcrPromise = loadExternalScript({ selector: 'script[data-ig-tesseract]', dataKey: 'igTesseract', globalName: 'Tesseract', urls: ['https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js', 'https://unpkg.com/tesseract.js@6.0.1/dist/tesseract.min.js'], label: 'Library OCR' });
    try { await kycOcrPromise; } catch (error) { kycOcrPromise = null; throw error; }
  }
  return window.Tesseract;
}

function CustomSelect({ value, defaultValue, onChange, children, name, className = '', disabled = false, required = false, ariaLabel }) {
  const optionGroups = React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement(child)) return [];
    const items = child.type === 'optgroup' ? React.Children.toArray(child.props.children) : [child];
    return [{ label: child.type === 'optgroup' ? child.props.label : '', items: items.filter((item) => React.isValidElement(item) && item.type === 'option').map((item) => ({ value: String(item.props.value ?? item.props.children ?? ''), label: item.props.children, disabled: Boolean(item.props.disabled) })) }];
  });
  const flatOptions = optionGroups.flatMap((group) => group.items);
  const [internalValue, setInternalValue] = useState(String(value ?? defaultValue ?? flatOptions.find((item) => !item.disabled)?.value ?? ''));
  const currentValue = String(value !== undefined ? value : internalValue);
  const current = flatOptions.find((item) => item.value === currentValue);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const closeTimer = useRef(null);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 260 });

  function positionMenu() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const edgeGap = 12;
    const nav = document.querySelector('.bottom-nav');
    const navRect = nav?.getBoundingClientRect();
    const navVisible = navRect && getComputedStyle(nav).display !== 'none' && navRect.top < window.innerHeight && navRect.bottom > 0;
    const safeBottom = navVisible ? Math.min(window.innerHeight - edgeGap, navRect.top - 28) : window.innerHeight - edgeGap;
    const desiredHeight = Math.min(260, Math.max(130, flatOptions.length * 42 + 12), Math.max(72, safeBottom - edgeGap));
    const below = Math.max(0, safeBottom - rect.bottom - 6);
    const above = Math.max(0, rect.top - edgeGap - 6);
    const openBelow = below >= Math.min(desiredHeight, 130) || below >= above;
    const available = openBelow ? below : above;
    const maxHeight = Math.max(72, Math.min(desiredHeight, available));
    const top = openBelow
      ? Math.min(rect.bottom + 6, safeBottom - maxHeight)
      : Math.max(edgeGap, rect.top - maxHeight - 6);
    setPosition({ top, left: Math.max(edgeGap, Math.min(rect.left, window.innerWidth - Math.min(rect.width, window.innerWidth - edgeGap * 2) - edgeGap)), width: Math.min(rect.width, window.innerWidth - edgeGap * 2), maxHeight });
  }
  function closeMenu() {
    if (!visible || closing) return;
    setOpen(false); setClosing(true);
    closeTimer.current = window.setTimeout(() => { setVisible(false); setClosing(false); }, 150);
  }
  function toggleMenu() {
    if (disabled) return;
    if (open) { closeMenu(); return; }
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setClosing(false); setVisible(true); setOpen(true);
  }
  useEffect(() => {
    if (!open) return undefined;
    positionMenu();
    const frame = window.requestAnimationFrame(positionMenu);
    const outside = (event) => { if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) closeMenu(); };
    const keydown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeMenu(); triggerRef.current?.focus(); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const buttons = Array.from(menuRef.current?.querySelectorAll('button:not(:disabled)') || []);
        const index = buttons.indexOf(document.activeElement);
        buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keydown);
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keydown); window.removeEventListener('resize', positionMenu); window.removeEventListener('scroll', positionMenu, true); };
  }, [open]);
  useEffect(() => () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); }, []);
  function choose(option) {
    if (option.disabled) return;
    if (value === undefined) setInternalValue(option.value);
    onChange?.({ target: { value: option.value } });
    closeMenu();
  }
  return <span className={`co-custom-select ${className} ${open ? 'is-open' : ''}`} ref={rootRef}>
    <select className="co-native-select" name={name} value={currentValue} tabIndex={-1} aria-hidden="true" disabled={disabled} onChange={(event) => { if (value === undefined) setInternalValue(event.target.value); onChange?.(event); }}>
      {optionGroups.map((group, groupIndex) => group.label ? <optgroup key={`${group.label}-${groupIndex}`} label={group.label}>{group.items.map((item) => <option key={`${item.value}-${String(item.label)}`} value={item.value} disabled={item.disabled}>{item.label}</option>)}</optgroup> : group.items.map((item) => <option key={`${item.value}-${String(item.label)}`} value={item.value} disabled={item.disabled}>{item.label}</option>))}
    </select>
    <button ref={triggerRef} type="button" className={`co-select-trigger ${current ? '' : 'is-placeholder'}`} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-required={required || undefined} disabled={disabled} onClick={toggleMenu} onKeyDown={(event) => { if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!open) toggleMenu(); else menuRef.current?.querySelector('button:not(:disabled)')?.focus(); } }}><span className="co-select-value">{current?.label ?? flatOptions[0]?.label ?? 'Pilih...'}</span><Icon className="fa-solid fa-chevron-down" aria-hidden="true" /></button>
    {visible && createPortal(<div ref={menuRef} className={`co-select-menu is-portal ${open ? 'is-opening' : ''} ${closing ? 'is-closing' : ''}`} role="listbox" aria-label={ariaLabel || 'Pilihan'} style={position}>{optionGroups.map((group, groupIndex) => <React.Fragment key={`${group.label}-${groupIndex}`}>{group.label && <span className="co-select-group-title">{group.label}</span>}{group.items.map((item) => <button type="button" key={`${item.value}-${String(item.label)}`} className="co-select-option" role="option" aria-selected={currentValue === item.value} disabled={item.disabled} onClick={() => choose(item)}>{item.label}</button>)}</React.Fragment>)}</div>, document.body)}
  </span>;
}

function DisclosureMotion() {
  useEffect(() => {
    const onClick = (event) => {
      const summary = event.target.closest('summary');
      const details = summary?.parentElement;
      if (!summary || !details?.matches('details.account-settings-dropdown,details.account-history-dropdown,details.account-logout-dropdown,details.co-voucher-dropdown,details.account-help-faq,details.unit-editor')) return;
      const panel = summary.nextElementSibling;
      if (!panel || details.dataset.animating === 'true') { event.preventDefault(); return; }
      event.preventDefault();
      details.dataset.animating = 'true';
      const opening = !details.open;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion === '1';
      const duration = reduced ? 0 : opening ? 520 : 390;
      if (opening) {
        details.open = true;
        panel.style.height = '0px'; panel.style.opacity = '0'; panel.style.overflow = 'hidden';
        panel.animate([{ height: '0px', opacity: 0 }, { height: `${panel.scrollHeight}px`, opacity: 1 }], { duration, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => {
          panel.style.height = ''; panel.style.opacity = ''; panel.style.overflow = ''; details.dataset.animating = 'false';
        };
      } else {
        details.classList.add('is-closing');
        const height = panel.getBoundingClientRect().height;
        panel.style.height = `${height}px`; panel.style.opacity = '1'; panel.style.overflow = 'hidden';
        panel.animate([{ height: `${height}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => {
          details.open = false; details.classList.remove('is-closing'); panel.style.height = ''; panel.style.opacity = ''; panel.style.overflow = ''; details.dataset.animating = 'false';
        };
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

function Brand() {
  return <motion.a className="ig-brand" href={routeHref('home')} aria-label="Beranda iGadget Phone" whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 440, damping: 32 }}><span className="ig-brand-logo"><img className="ig-logo-light" src={logoLight} alt="" /><img className="ig-logo-dark" src={logoDark} alt="" /></span><span className="ig-wordmark">iGadget<span>Phone</span></span></motion.a>;
}

function AdminSessionProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(() => {
    try { return sessionStorage.getItem('igadget_admin_nav') === '1'; } catch { return false; }
  });
  const [customer, setCustomer] = useState(null);
  useEffect(() => {
    let active = true;
    authApi.current().then(({ data }) => {
      if (!active) return;
      setCustomer(data || null);
      const admin = data?.role === 'admin';
      setIsAdmin(admin);
      try { if (admin) sessionStorage.setItem('igadget_admin_nav', '1'); else sessionStorage.removeItem('igadget_admin_nav'); } catch {}
    }).catch(() => {
      if (!active) return;
      setCustomer(null);
      setIsAdmin(false);
      try { sessionStorage.removeItem('igadget_admin_nav'); } catch {}
    });
    return () => { active = false; };
  }, []);
  const session = useMemo(() => ({ isAdmin, customer, setCustomer }), [isAdmin, customer]);
  return <AdminSessionContext.Provider value={session}>{children}</AdminSessionContext.Provider>;
}

function SiteChrome({ view = 'home', isAdmin = false, visible = true, hideHeader = false }) {
  const session = useContext(AdminSessionContext);
  const sessionIsAdmin = session.isAdmin;
  const customer = session.customer;
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => { setAvatarFailed(false); }, [customer?.profile_photo]);
  // The legacy PHP navbar was selected from the signed-in role, so keep the
  // admin destinations visible while an administrator moves between pages.
  const adminView = isAdmin || sessionIsAdmin;
  const adminSection = new URLSearchParams(window.location.search).get('section') || 'overview';
  const active = adminView
    ? (view === 'admin' ? adminSection : ({ booking: 'bookings', bookings: 'bookings', units: 'units', promos: 'promos' }[view] || ''))
    : view === 'booking' || view === 'bookings' ? 'booking' : view === 'account' || view === 'login' || view === 'register' ? 'account' : view === 'home' ? 'home' : view;
  const adminNav = [['overview','Ringkasan','fa-grip-vertical'],['bookings','Booking','fa-calendar-check'],['units','Unit','fa-mobile-screen-button'],['promos','Promo','fa-ticket'],['areas','Wilayah','fa-map-location-dot'],['analysis','Analisis','fa-chart-line'],['users','Pengguna','fa-users']];
  return <div className="site-chrome" style={visible ? undefined : { display: 'none' }}>
    {!hideHeader && <><header className="site-header ig-header">
      <div className="header-inner ig-header-inner"><Brand /><div className="ig-header-actions"><NotificationCenter isAdmin={adminView}/><motion.a className="ig-avatar-link" href={routeHref('account')} aria-label={customer?.full_name ? 'Buka akun ' + customer.full_name : 'Buka akun'} whileTap={{ scale: 0.93 }} transition={{ type: 'spring', stiffness: 460, damping: 30 }}><span className="ig-story-ring"><span className={'ig-avatar-inner ' + (customer?.profile_photo && !avatarFailed ? 'has-photo' : '')}>{customer?.profile_photo && !avatarFailed ? <img src={assetUrl(customer.profile_photo)} alt="" onError={() => setAvatarFailed(true)} /> : <Icon className="fa-regular fa-user" aria-hidden="true" />}</span></span></motion.a></div></div>
    </header>
    <div className="ig-header-spacer" aria-hidden="true" /></>}
    {adminView ? <nav className="bottom-nav has-admin" aria-label="Navigasi admin">
      {adminNav.map(([section, label, icon]) => <motion.a key={section} className={`bottom-nav-item ${active === section ? 'is-active' : ''}`} href={routeHref('admin', { section })} aria-current={active === section ? 'page' : undefined} whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><Icon className={`fa-solid ${icon}`} /><span>{label}</span></motion.a>)}
    </nav> : <nav className="bottom-nav" aria-label="Navigasi utama">
      <motion.a className={`bottom-nav-item ${active === 'home' ? 'is-active' : ''}`} href={routeHref('home')} whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><Icon className="fa-solid fa-house" /><span>Beranda</span></motion.a>
      <motion.a className={`bottom-nav-item ${active === 'units' ? 'is-active' : ''}`} href={routeHref('units')} whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><Icon className="fa-solid fa-mobile-screen-button" /><span>Unit</span></motion.a>
      <motion.a className={`bottom-nav-item nav-center ${active === 'booking' ? 'is-active' : ''}`} href={routeHref('booking')} aria-label="Mulai booking" whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><span className="nav-center-icon"><Icon className="fa-solid fa-calendar-plus" /></span><span>Booking</span></motion.a>
      <motion.a className={`bottom-nav-item ${active === 'promos' ? 'is-active' : ''}`} href={routeHref('promos')} whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><Icon className="fa-solid fa-ticket" /><span>Promo</span></motion.a>
      <motion.a className={`bottom-nav-item ${active === 'account' ? 'is-active' : ''}`} href={routeHref('account')} whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}><Icon className="fa-regular fa-user" /><span>Akun</span></motion.a>
    </nav>}
  </div>;
}

function SiteShell({ children }) { return children; }

function NotificationCenter({ isAdmin }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [toast, setToast] = useState(null);
  const [pushConfig, setPushConfig] = useState(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const rootRef = useRef(null);
  const knownIds = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    let alive = true;
    let interval;
    async function refreshInbox(showNew = true) {
      try {
        const result = await notificationApi.list();
        if (!alive) return;
        const nextItems = result.data?.items || [];
        if (showNew && knownIds.current) {
          const newest = nextItems.find((item) => !knownIds.current.has(item.id));
          if (newest) {
            setToast(newest);
            window.clearTimeout(toastTimer.current);
            toastTimer.current = window.setTimeout(() => setToast(null), 7000);
          }
        }
        knownIds.current = new Set(nextItems.map((item) => item.id));
        setItems(nextItems);
        setUnreadCount(Number(result.data?.unread_count) || 0);
      } catch { /* Notifications remain optional if the API is temporarily unavailable. */ }
    }
    authApi.current().then(({ data: customer }) => {
      if (!alive || !customer) return;
      setEnabled(true);
      refreshInbox(false);
      notificationApi.pushConfig().then((result) => { if (alive) setPushConfig(result.data); }).catch(() => { if (alive) setPushConfig({ configured: false }); });
      if (window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window) {
        const workerUrl = new URL(import.meta.env.DEV ? '/sw.js' : 'sw.js', window.location.href).href;
        navigator.serviceWorker.getRegistration(workerUrl).then((registration) => registration?.pushManager.getSubscription()).then((subscription) => { if (alive) setPushEnabled(Boolean(subscription)); }).catch(() => {});
      }
      interval = window.setInterval(() => {
        if (document.visibilityState === 'visible') refreshInbox(true);
      }, 20000);
    }).catch(() => {});
    return () => { alive = false; window.clearInterval(interval); window.clearTimeout(toastTimer.current); };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKeyDown = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [open]);

  if (!enabled) return null;
  async function markAllRead() {
    try {
      await notificationApi.markAllRead();
      setUnreadCount(0);
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
    } catch { }
  }
  async function togglePush() {
    setPushBusy(true); setPushMessage('');
    try {
      if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        throw new Error('Notifikasi langsung memerlukan HTTPS dan browser yang mendukung push.');
      }
      if (!pushConfig?.configured || !pushConfig.public_key) throw new Error('Push belum dikonfigurasi di server.');
      const permissionPromise = !pushEnabled && Notification.permission !== 'granted' ? Notification.requestPermission() : Promise.resolve(Notification.permission);
      const permission = await permissionPromise;
      if (!pushEnabled && permission !== 'granted') throw new Error(permission === 'denied' ? 'Izin notifikasi diblokir. Ubah izin situs di pengaturan browser HP.' : 'Izin notifikasi belum diberikan.');
      const workerUrl = new URL(import.meta.env.DEV ? '/sw.js' : 'sw.js', window.location.href).href;
      const scope = new URL('.', document.baseURI).pathname;
      const registration = await navigator.serviceWorker.register(workerUrl, { scope });
        await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (pushEnabled && subscription) {
        await notificationApi.removePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
        setPushEnabled(false); setPushMessage('Notifikasi langsung dimatikan di perangkat ini.');
        return;
      }
      if (!subscription) {
        const padding = '='.repeat((4 - pushConfig.public_key.length % 4) % 4);
        const raw = atob(pushConfig.public_key.replace(/-/g, '+').replace(/_/g, '/') + padding);
        const applicationServerKey = Uint8Array.from(raw, (character) => character.charCodeAt(0));
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      }
      await notificationApi.savePushSubscription(subscription.toJSON());
      setPushEnabled(true); setPushMessage('Notifikasi langsung aktif di perangkat ini.');
    } catch (error) {
      setPushMessage(error.message || 'Notifikasi langsung belum dapat diaktifkan.');
    } finally { setPushBusy(false); }
  }
  async function followNotification(item) {
    if (!item.read_at) {
      try { await notificationApi.markRead([item.id]); } catch { }
    }
    setOpen(false); setToast(null);
    const destination = new URL(item.target_url || (isAdmin ? '?view=admin&section=bookings' : '?view=bookings'), document.baseURI);
    if (destination.origin === window.location.origin) {
      window.history.pushState({}, '', destination.href);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else window.location.href = destination.href;
  }
  const timeLabel = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  };
  const iosNeedsInstall = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches;
  const pushHint = pushMessage || (iosNeedsInstall ? 'Di iPhone, tambahkan situs ke Layar Utama sebelum mengaktifkan push.' : !window.isSecureContext ? 'Situs harus dibuka melalui koneksi HTTPS.' : pushEnabled ? 'Aktif di perangkat ini' : pushConfig?.configured ? 'Terima pembaruan saat website ditutup' : 'Push belum disiapkan di server');
  return <div className="ig-notification-center" ref={rootRef}>
    <motion.button type="button" className={`ig-notification-trigger ${open ? 'is-open' : ''}`} aria-label={`Notifikasi${unreadCount ? `, ${unreadCount} belum dibaca` : ''}`} aria-expanded={open} whileTap={{ scale: 0.92 }} transition={{ type: 'spring', stiffness: 480, damping: 28 }} onClick={() => { setOpen((value) => !value); setToast(null); }}><Icon className="fa-regular fa-bell"/>{unreadCount > 0 && <span className="ig-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}</motion.button>
    {open && <section className="ig-notification-panel" aria-label="Notifikasi terbaru"><header><div><b>Notifikasi</b><small>{unreadCount ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'}</small></div>{unreadCount > 0 && <button type="button" onClick={markAllRead}>Tandai dibaca</button>}</header><div className="ig-notification-list">{items.length ? items.map((item) => <button type="button" key={item.id} className={`ig-notification-item ${!item.read_at ? 'is-unread' : ''}`} onClick={() => followNotification(item)}><span className="ig-notification-item-icon"><Icon className={`fa-solid ${item.kind === 'booking_new' || item.kind === 'booking_status' ? 'fa-calendar-check' : item.kind === 'payment_status' ? 'fa-wallet' : item.kind === 'kyc_status' || item.kind === 'kyc_review' ? 'fa-user-shield' : item.kind === 'return_requested' || item.kind === 'booking_returned' ? 'fa-arrow-rotate-left' : 'fa-bell'}`}/></span><span className="ig-notification-item-copy"><b>{item.title}</b><small>{item.message}</small><time>{timeLabel(item.created_at)}</time></span>{!item.read_at && <Icon className="ig-notification-unread-dot"/>}</button>) : <div className="ig-notification-empty"><Icon className="fa-regular fa-bell-slash"/><b>Belum ada notifikasi</b><small>Pembaruan booking akan muncul di sini.</small></div>}</div><footer className="ig-push-settings"><div><b>Notifikasi di HP</b><small>{pushHint}</small></div><button type="button" disabled={pushBusy || !pushConfig?.configured} onClick={togglePush}>{pushBusy ? 'Memproses…' : pushEnabled ? 'Matikan' : 'Aktifkan'}</button></footer></section>}
    {toast && <button type="button" className="ig-notification-toast" onClick={() => followNotification(toast)}><span className="ig-notification-item-icon"><Icon className="fa-solid fa-bell"/></span><span><b>{toast.title}</b><small>{toast.message}</small></span><Icon className="fa-solid fa-xmark" onClick={(event) => { event.stopPropagation(); setToast(null); }}/></button>}
  </div>;
}

function LoadingState({ label = 'Menyiapkan halaman', variant = 'cards', compact = false }) {
  return <div className={`page-loading ${compact ? 'is-compact' : ''}`} role="status" aria-live="polite" aria-label={label}>
    <div className="loading-head"><span className="loading-brand-mark" aria-hidden="true"><Icon className="fa-solid fa-mobile-screen-button" /></span><span className="loading-caption"><b>{label}</b><small>Menyiapkan pengalaman iGadget Phone</small></span><span className="loading-orbit" aria-hidden="true"><i /></span></div>
    <div className="loading-progress" aria-hidden="true"><i /></div>
    {variant === 'cards' && <div className="loading-card-grid" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-unit-card" key={item}><div className="loading-block loading-unit-image"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-block loading-button"/></div>)}</div>}
    {variant === 'home' && <div className="loading-home" aria-hidden="true"><div className="loading-block loading-home-hero"><span/><i/><b/></div><div className="loading-home-shortcuts"><div className="loading-block"/><div className="loading-block"/></div><div className="loading-card-grid">{[0,1].map((item) => <div className="loading-unit-card" key={item}><div className="loading-block loading-unit-image"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/></div>)}</div></div>}
    {variant === 'list' && <div className="loading-list" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-row" key={item}><div className="loading-block loading-avatar"/><div className="loading-row-copy"><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/></div><div className="loading-block loading-action"/></div>)}</div>}
    {variant === 'promos' && <div className="loading-promos" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-promo-card" key={item}><div className="loading-block loading-promo-art"/><div className="loading-promo-copy"><div className="loading-block loading-line medium"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-block loading-button"/></div></div>)}</div>}
    {variant === 'form' && <div className="loading-form" aria-hidden="true"><div className="loading-block loading-line wide"/><div className="loading-block loading-field"/><div className="loading-block loading-line medium"/><div className="loading-block loading-field"/><div className="loading-block loading-button"/></div>}
    {variant === 'profile' && <div className="loading-profile" aria-hidden="true"><div className="loading-block loading-profile-avatar"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-stat-grid">{[0,1,2].map((item) => <div className="loading-block loading-stat" key={item}/>)}</div><div className="loading-block loading-panel"/></div>}
    {variant === 'auth' && <div className="loading-auth" aria-hidden="true"><div className="loading-block loading-auth-logo"/><div className="loading-block loading-line medium"/><div className="loading-block loading-line wide"/><div className="loading-block loading-field"/><div className="loading-block loading-field"/><div className="loading-auth-options"><div className="loading-block"/><div className="loading-block"/></div><div className="loading-block loading-button"/></div>}
    {variant === 'payment' && <div className="loading-payment" aria-hidden="true"><div className="loading-block loading-line medium"/><div className="loading-block loading-payment-qr"/><div className="loading-block loading-line wide"/><div className="loading-block loading-field"/><div className="loading-block loading-button"/></div>}
    {variant === 'verification' && <div className="loading-verification" aria-hidden="true"><div className="loading-verification-steps">{[0,1,2].map((item) => <div className="loading-block loading-verification-step" key={item}/>)}</div><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-block loading-field"/><div className="loading-block loading-field"/><div className="loading-block loading-button"/></div>}
    {variant === 'help' && <div className="loading-help" aria-hidden="true">{[0,1,2,3].map((item) => <div className="loading-help-row" key={item}><div className="loading-block loading-help-icon"/><div className="loading-block loading-line wide"/><div className="loading-block loading-help-chevron"/></div>)}</div>}
    {variant === 'settings' && <div className="loading-settings" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-settings-row" key={item}><div className="loading-block loading-settings-icon"/><div className="loading-settings-copy"><div className="loading-block loading-line medium"/><div className="loading-block loading-line wide"/></div><div className="loading-block loading-settings-control"/></div>)}</div>}
    {variant === 'dashboard' && <div className="loading-dashboard" aria-hidden="true"><div className="loading-stat-grid">{[0,1,2].map((item) => <div className="loading-block loading-stat" key={item}/>)}</div><div className="loading-block loading-dashboard-chart"/><div className="loading-list">{[0,1].map((item) => <div className="loading-row" key={item}><div className="loading-block loading-avatar"/><div className="loading-row-copy"><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/></div></div>)}</div></div>}
  </div>;
}

function RentalTimer({ booking }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const starts = booking.rental_started_at ? new Date(booking.rental_started_at).getTime() : new Date(`${booking.start_date}T${booking.start_time || '09:00'}:00+07:00`).getTime();
  const due = new Date(booking.due_at).getTime();
  const target = now < starts ? starts : due;
  const seconds = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = String(Math.floor((seconds % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  return <div className={`rental-timer-card ${now >= due ? 'is-overdue' : ''}`}><small>{now < starts ? 'Dimulai dalam' : 'Sisa waktu sewa'}</small><strong>{days} hari {hours} jam {minutes} menit {remainder} detik</strong><small>Batas sewa: {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(due)}</small></div>;
}

function booking_status(status) {
  return ({ pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', completed: 'Selesai', cancelled: 'Dibatalkan' })[status] || status;
}

function UnitEditor({ unit, onSave }) {
  const [busy, setBusy] = useState(false);
  return <details className="unit-editor"><summary>{unit ? 'Ubah data' : 'Tambah unit baru'}</summary><form className="flow-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget); form.set('kind','unit'); if (unit) form.set('id',String(unit.id)); try { await onSave(form); } finally { setBusy(false); } }}><label>Nama<input name="name" defaultValue={unit?.name || ''} required maxLength="100" /></label><div className="form-grid"><label>Seri<select name="series" defaultValue={unit?.series || 'Basic'}><option>Basic</option><option>Pro</option></select></label><label>Warna<input name="color" defaultValue={unit?.color || ''} maxLength="50" /></label></div><div className="form-grid"><label>Penyimpanan<input name="storage" defaultValue={unit?.storage || ''} maxLength="30" /></label><label>Stok<input name="stock_quantity" type="number" min="0" defaultValue={unit?.stock_quantity ?? 1} /></label></div><div className="form-grid">{['rate_1h','rate_6h','rate_12h','daily_rate'].map((key) => <label key={key}>{key}<input name={key} type="number" min="0" defaultValue={unit?.[key] ?? 0} /></label>)}</div><label>Deskripsi<textarea name="description" maxLength="500" defaultValue={unit?.description || ''} /></label><label>Foto unit<input name="unit_image" type="file" accept="image/jpeg,image/png,image/webp" /></label><button className="button button-dark" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan unit'}</button></form></details>;
}

function PromoEditor({ promo, onSave }) {
  const [busy, setBusy] = useState(false);
  return <details className="unit-editor"><summary>{promo ? 'Ubah data' : 'Tambah promo baru'}</summary><form className="flow-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget); form.set('kind','promo'); if (promo) form.set('id',String(promo.id)); try { await onSave(form); } finally { setBusy(false); } }}><label>Judul<input name="title" defaultValue={promo?.title || ''} required maxLength="140" /></label><label>Deskripsi<textarea name="description" defaultValue={promo?.description || ''} required maxLength="3000" /></label><div className="form-grid"><label>Jenis<select name="promo_type" defaultValue={promo?.promo_type || 'special'}><option value="discount">Diskon</option><option value="bonus">Bonus</option><option value="special">Spesial</option></select></label><label>Nilai / kode<input name="promo_value" defaultValue={promo?.promo_value || ''} maxLength="80" /></label></div><div className="form-grid"><label>Mulai<input name="starts_on" type="date" defaultValue={promo?.starts_on || ''} /></label><label>Berakhir<input name="ends_on" type="date" defaultValue={promo?.ends_on || ''} /></label></div><button className="button button-dark" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan promo'}</button></form></details>;
}

export { React, createPortal, createContext, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, logoLight, logoDark, DEV, routeHref, AdminSessionContext, kycFaceApiPromise, loadKycFaceApi, kycOcrPromise, loadKycOcr, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor };
