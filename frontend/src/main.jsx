import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah } from './api.js';
import './style.css';
import AdminPageView from './admin.jsx';
import { DialogProvider, useAppDialog } from './dialogs.jsx';
import './legacy.css';
import './notifications.css';
import './legacy-cookie.css';
import './auth.css';
import './kyc-camera.css';
import './dark-surfaces.css';
import './home-carousel.css';
import { installLanguageSupport } from './i18n.js';
import logoLight from '../../assets/img/logo-light.png';
import logoDark from '../../assets/img/logo-dark.png';
import ktpExampleWrong from '../../assets/img/contoh-ektp-salah.png';
import ktpExampleCorrect from '../../assets/img/contoh-ektp-benar.png';
import homeBanner from '../../assets/img/home-banner.webp';
import homeBannerTwo from '../../assets/img/banner 2.png';
import homeBannerThree from '../../assets/img/banner 3.png';
const heroFrames = Object.entries(import.meta.glob('../../assets/img/hero-frames/frame_*.webp', { eager: true, query: '?url', import: 'default' })).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url);

const DEV = import.meta.env.DEV;
const routeHref = (view, query = {}) => {
  const url = new URL(DEV ? '/' : 'index.html', window.location.href);
  if (view && view !== 'home') url.searchParams.set('view', view);
  for (const [key, value] of Object.entries(query)) if (value) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
};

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
    <button ref={triggerRef} type="button" className={`co-select-trigger ${current ? '' : 'is-placeholder'}`} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-required={required || undefined} disabled={disabled} onClick={toggleMenu} onKeyDown={(event) => { if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!open) toggleMenu(); else menuRef.current?.querySelector('button:not(:disabled)')?.focus(); } }}><span className="co-select-value">{current?.label ?? flatOptions[0]?.label ?? 'Pilih...'}</span><i className="fa-solid fa-chevron-down" aria-hidden="true" /></button>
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
  return <a className="ig-brand" href={routeHref('home')} aria-label="Beranda iGadget Phone"><span className="ig-brand-logo"><img className="ig-logo-light" src={logoLight} alt="" /><img className="ig-logo-dark" src={logoDark} alt="" /></span><span className="ig-wordmark">iGadget<span>Phone</span></span></a>;
}

const AdminSessionContext = createContext({ isAdmin: false, customer: null, setCustomer: () => {} });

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
      <div className="header-inner ig-header-inner"><Brand /><div className="ig-header-actions"><NotificationCenter isAdmin={adminView}/><a className="ig-avatar-link" href={routeHref('account')} aria-label={customer?.full_name ? 'Buka akun ' + customer.full_name : 'Buka akun'}><span className="ig-story-ring"><span className={'ig-avatar-inner ' + (customer?.profile_photo && !avatarFailed ? 'has-photo' : '')}>{customer?.profile_photo && !avatarFailed ? <img src={assetUrl(customer.profile_photo)} alt="" onError={() => setAvatarFailed(true)} /> : <i className="fa-regular fa-user" aria-hidden="true" />}</span></span></a></div></div>
    </header>
    <div className="ig-header-spacer" aria-hidden="true" /></>}
    {adminView ? <nav className="bottom-nav has-admin" aria-label="Navigasi admin">
      {adminNav.map(([section, label, icon]) => <a key={section} className={`bottom-nav-item ${active === section ? 'is-active' : ''}`} href={routeHref('admin', { section })} aria-current={active === section ? 'page' : undefined}><i className={`fa-solid ${icon}`} /><span>{label}</span></a>)}
    </nav> : <nav className="bottom-nav" aria-label="Navigasi utama">
      <a className={`bottom-nav-item ${active === 'home' ? 'is-active' : ''}`} href={routeHref('home')}><i className="fa-solid fa-house" /><span>Beranda</span></a>
      <a className={`bottom-nav-item ${active === 'units' ? 'is-active' : ''}`} href={routeHref('units')}><i className="fa-solid fa-mobile-screen-button" /><span>Unit</span></a>
      <a className={`bottom-nav-item nav-center ${active === 'booking' ? 'is-active' : ''}`} href={routeHref('booking')} aria-label="Mulai booking"><span className="nav-center-icon"><i className="fa-solid fa-calendar-plus" /></span><span>Booking</span></a>
      <a className={`bottom-nav-item ${active === 'promos' ? 'is-active' : ''}`} href={routeHref('promos')}><i className="fa-solid fa-ticket" /><span>Promo</span></a>
      <a className={`bottom-nav-item ${active === 'account' ? 'is-active' : ''}`} href={routeHref('account')}><i className="fa-regular fa-user" /><span>Akun</span></a>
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
    <button type="button" className={`ig-notification-trigger ${open ? 'is-open' : ''}`} aria-label={`Notifikasi${unreadCount ? `, ${unreadCount} belum dibaca` : ''}`} aria-expanded={open} onClick={() => { setOpen((value) => !value); setToast(null); }}><i className="fa-regular fa-bell"/>{unreadCount > 0 && <span className="ig-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>
    {open && <section className="ig-notification-panel" aria-label="Notifikasi terbaru"><header><div><b>Notifikasi</b><small>{unreadCount ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'}</small></div>{unreadCount > 0 && <button type="button" onClick={markAllRead}>Tandai dibaca</button>}</header><div className="ig-notification-list">{items.length ? items.map((item) => <button type="button" key={item.id} className={`ig-notification-item ${!item.read_at ? 'is-unread' : ''}`} onClick={() => followNotification(item)}><span className="ig-notification-item-icon"><i className={`fa-solid ${item.kind === 'booking_new' || item.kind === 'booking_status' ? 'fa-calendar-check' : item.kind === 'payment_status' ? 'fa-wallet' : item.kind === 'kyc_status' || item.kind === 'kyc_review' ? 'fa-user-shield' : item.kind === 'return_requested' || item.kind === 'booking_returned' ? 'fa-arrow-rotate-left' : 'fa-bell'}`}/></span><span className="ig-notification-item-copy"><b>{item.title}</b><small>{item.message}</small><time>{timeLabel(item.created_at)}</time></span>{!item.read_at && <i className="ig-notification-unread-dot"/>}</button>) : <div className="ig-notification-empty"><i className="fa-regular fa-bell-slash"/><b>Belum ada notifikasi</b><small>Pembaruan booking akan muncul di sini.</small></div>}</div><footer className="ig-push-settings"><div><b>Notifikasi di HP</b><small>{pushHint}</small></div><button type="button" disabled={pushBusy || !pushConfig?.configured} onClick={togglePush}>{pushBusy ? 'Memproses…' : pushEnabled ? 'Matikan' : 'Aktifkan'}</button></footer></section>}
    {toast && <button type="button" className="ig-notification-toast" onClick={() => followNotification(toast)}><span className="ig-notification-item-icon"><i className="fa-solid fa-bell"/></span><span><b>{toast.title}</b><small>{toast.message}</small></span><i className="fa-solid fa-xmark" onClick={(event) => { event.stopPropagation(); setToast(null); }}/></button>}
  </div>;
}

function LoadingState({ label = 'Menyiapkan halaman', variant = 'cards', compact = false }) {
  return <div className={`page-loading ${compact ? 'is-compact' : ''}`} role="status" aria-live="polite" aria-label={label}>
    <div className="loading-head"><span className="loading-brand-mark" aria-hidden="true"><i className="fa-solid fa-mobile-screen-button" /></span><span className="loading-caption"><b>{label}</b><small>Menyiapkan pengalaman iGadget Phone</small></span><span className="loading-orbit" aria-hidden="true"><i /></span></div>
    <div className="loading-progress" aria-hidden="true"><i /></div>
    {variant === 'cards' && <div className="loading-card-grid" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-unit-card" key={item}><div className="loading-block loading-unit-image"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-block loading-button"/></div>)}</div>}
    {variant === 'list' && <div className="loading-list" aria-hidden="true">{[0,1,2].map((item) => <div className="loading-row" key={item}><div className="loading-block loading-avatar"/><div className="loading-row-copy"><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/></div><div className="loading-block loading-action"/></div>)}</div>}
    {variant === 'form' && <div className="loading-form" aria-hidden="true"><div className="loading-block loading-line wide"/><div className="loading-block loading-field"/><div className="loading-block loading-line medium"/><div className="loading-block loading-field"/><div className="loading-block loading-button"/></div>}
    {variant === 'profile' && <div className="loading-profile" aria-hidden="true"><div className="loading-block loading-profile-avatar"/><div className="loading-block loading-line wide"/><div className="loading-block loading-line short"/><div className="loading-stat-grid">{[0,1,2].map((item) => <div className="loading-block loading-stat" key={item}/>)}</div><div className="loading-block loading-panel"/></div>}
  </div>;
}

function HomePage() {
  const [catalog, setCatalog] = useState({ units: [], promos: [] });
  const [status, setStatus] = useState('loading');
  const heroRef = useRef(null);
  const [activeBanner, setActiveBanner] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getCatalog(controller.signal).then((result) => { setCatalog(result); setStatus('ready'); })
      .catch((error) => { if (error.name !== 'AbortError') setStatus('error'); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setActiveBanner((current) => (current + 1) % 3), 9000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const image = heroRef.current;
    if (!image || !heroFrames.length) return undefined;
    let rafId = 0;
    const renderFrame = () => {
      const maxScroll = Math.max(480, Math.min(document.documentElement.scrollHeight - window.innerHeight, 900));
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const index = Math.round(progress * (heroFrames.length - 1));
      if (image.src !== new URL(heroFrames[index], window.location.href).href) image.src = heroFrames[index];
      rafId = 0;
    };
    const onScroll = () => { if (!rafId) rafId = window.requestAnimationFrame(renderFrame); };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    renderFrame();
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', onScroll, true);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return <SiteShell view="home"><main className="page-shell app-page">
    <div className="home-hero-carousel" aria-label="Promosi iGadget Phone">
      <div className="home-hero-track" style={{ transform: `translate3d(-${activeBanner * 100}%, 0, 0)` }}>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Jelajahi unit iPhone">
          <img className="home-hero-banner-image" src={homeBanner} alt="Rental iPhone Sumenep — Sewa iPhone Impian Tanpa Ribet. Jelajahi Unit." width="2688" height="1512" fetchPriority="high" decoding="async" />
          <img ref={heroRef} className="home-hero-product-webp" src={heroFrames[0]} alt="" aria-hidden="true" />
        </a>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Cek jadwal sewa iPhone">
          <img className="home-hero-banner-image" src={homeBannerTwo} alt="Sewa cepat, unit terjamin. Verifikasi mudah dan pilihan durasi fleksibel di Sumenep." width="1344" height="756" loading="lazy" decoding="async" />
        </a>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Lihat promo dan pilihan unit iPhone">
          <img className="home-hero-banner-image" src={homeBannerThree} alt="Pilihan rental iPhone iGadget Phone di Sumenep." width="1344" height="756" loading="lazy" decoding="async" />
        </a>
      </div>
      <div className="home-hero-dots" role="group" aria-label="Pilih banner">
        {[0, 1, 2].map((index) => <button key={index} type="button" className={`home-hero-dot ${activeBanner === index ? 'is-active' : ''}`} aria-label={`Tampilkan banner ${index + 1}`} aria-pressed={activeBanner === index} onClick={() => setActiveBanner(index)} />)}
      </div>
    </div>
    <section className="quick-links" aria-label="Akses cepat">
      <a className="quick-card" href={routeHref('units')}><span className="quick-icon blue"><i className="fa-solid fa-mobile-screen-button" /></span><span><b>Lihat unit</b><small>{catalog.units.length} model iPhone</small></span><i className="fa-solid fa-chevron-right quick-arrow" /></a>
      <a className="quick-card" href={routeHref('promos')}><span className="quick-icon violet"><i className="fa-solid fa-ticket" /></span><span><b>Promo</b><small>{catalog.promos.length ? `${catalog.promos.length} promo aktif` : 'Cek penawaran'}</small></span><i className="fa-solid fa-chevron-right quick-arrow" /></a>
    </section>
    <section className="content-section" id="unit"><div className="section-heading"><div><p className="eyebrow">PILIHAN UNTUKMU</p><h2>Unit favorit</h2></div><a className="text-link" href={routeHref('units')}>Lihat semua <i className="fa-solid fa-arrow-right" /></a></div>
      {status === 'loading' && <LoadingState label="Memuat unit favorit" compact />}
      {status === 'error' && <div className="empty-inline">Katalog belum dapat dimuat. Coba muat ulang halaman.</div>}
      {status === 'ready' && !catalog.units.length && <div className="empty-inline">Belum ada unit dengan stok tersedia.</div>}
      {status === 'ready' && catalog.units.length > 0 && <div className="unit-grid">{catalog.units.slice(0, 3).map((unit, index) => <article className="unit-card catalog-unit" key={unit.id}>
        <div className={`unit-visual ${unit.series === 'Pro' ? 'phone-purple' : ''} ${unit.image_path ? 'has-photo' : ''}`}>{unit.image_path ? <img className="unit-photo" src={assetUrl(unit.image_path)} alt={`Foto ${unit.name}`} loading={index < 2 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" /> : <div className="no-unit-photo"><i className="fa-regular fa-image" /><span>Foto belum diunggah</span></div>}<span className="unit-tag">{unit.series || 'iPhone'}</span></div>
        <div className="unit-details"><div><h3>{unit.name}</h3><p>{[unit.color, unit.storage].filter(Boolean).join(' · ')}</p></div>{Number(unit.available_stock) < 1 && <span className="unit-stock-empty">Stok habis</span>}</div>
        <div className="unit-price"><div className="unit-price-main"><strong>{unit.rate_1h ? rupiah(unit.rate_1h) : rupiah(unit.daily_rate)}</strong><span>/ {unit.rate_1h ? 'jam' : '24 jam'}</span></div></div>
        {Number(unit.available_stock) < 1 ? <span className="button button-light-blue unit-cta" aria-disabled="true">Stok habis</span> : <a className="button button-primary unit-cta" href={routeHref('booking', { unit: unit.id })}>Pilih unit <i className="fa-solid fa-arrow-right" /></a>}
      </article>)}</div>}
    </section>
    {catalog.promos.length > 0 && <section className="promo-mini-list" id="promo"><div className="section-heading"><div><p className="eyebrow">PENAWARAN</p><h2>Promo aktif</h2></div><a className="text-link" href={routeHref('promos')}>Lihat promo</a></div>{catalog.promos.slice(0, 2).map((promo) => <article className="promo-strip" key={promo.id}><span className="promo-icon"><i className="fa-solid fa-gift" /></span><div><b>{promo.title}</b><p>{promo.description}</p></div></article>)}</section>}
    <section className="booking-banner"><span className="booking-symbol"><i className="fa-solid fa-calendar-check" /></span><div><p className="eyebrow">LANGKAH BERIKUTNYA</p><h2>Siap memilih iPhone?</h2><p>Admin akan membantu mengonfirmasi unit, harga, dan jadwal sewa.</p></div><a className="button button-primary" href={routeHref('units')}>Mulai sewa <i className="fa-solid fa-arrow-right" /></a></section>
  </main></SiteShell>;
}
function CatalogPage() {
  const params = new URLSearchParams(window.location.search);
  const initialQuery = params.get('q') || '';
  const initialSeries = params.get('series') || '';
  const [catalog, setCatalog] = useState({ units: [], promos: [] });
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [series, setSeries] = useState(initialSeries);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [appliedSeries, setAppliedSeries] = useState(initialSeries);

  useEffect(() => {
    const controller = new AbortController();
    getCatalog(controller.signal)
      .then((data) => { setCatalog(data); setError(''); setStatus('ready'); })
      .catch((reason) => { if (reason.name !== 'AbortError') { setError(reason.message); setStatus('error'); } });
    return () => controller.abort();
  }, []);

  const units = catalog.units.filter((unit) => {
    const matchesSeries = !appliedSeries || unit.series === appliedSeries;
    const text = `${unit.name} ${unit.color || ''} ${unit.storage || ''}`.toLowerCase();
    return matchesSeries && (!appliedQuery || text.includes(appliedQuery.toLowerCase()));
  });

  function search(event) {
    event.preventDefault();
    const nextQuery = query.trim();
    setAppliedQuery(nextQuery);
    setAppliedSeries(series);
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'units');
    nextQuery ? url.searchParams.set('q', nextQuery) : url.searchParams.delete('q');
    series ? url.searchParams.set('series', series) : url.searchParams.delete('series');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  }

  return <SiteShell view="units"><main className="page-shell app-page">
    <form className="catalog-tools" method="get" onSubmit={search}>
      <label className="search-box"><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /><input name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari model iPhone..." /></label>
      <CustomSelect name="series" ariaLabel="Filter seri" value={series} onChange={(event) => setSeries(event.target.value)}><option value="">Semua seri</option><option value="Basic">Basic</option><option value="Pro">Pro</option></CustomSelect>
      <button className="button button-primary" type="submit">Cari</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {status === 'loading' ? <LoadingState label="Memuat katalog unit" /> : units.length ? <div className="unit-grid unit-grid-full">{units.map((unit, index) => {
      const rate1h = Number(unit.rate_1h || 0);
      const dailyRate = Number(unit.daily_rate || 0);
      const available = Number(unit.available_stock || 0);
      const canBook = rate1h > 0 || dailyRate > 0;
      return <article className="unit-card catalog-unit" key={unit.id}>
        <div className={`unit-visual ${unit.series === 'Pro' ? 'phone-purple' : ''} ${unit.image_path ? 'has-photo' : ''}`}>
          {unit.image_path ? <img className="unit-photo" src={assetUrl(unit.image_path)} alt={`Foto ${unit.name}`} loading={index < 3 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" /> : <div className="no-unit-photo"><i className="fa-regular fa-image" /><span>Foto belum diunggah</span></div>}
          <span className="unit-tag">{unit.series || 'iPhone'}</span>
        </div>
        <div className="unit-details"><div><h3>{unit.name}</h3><p>{[unit.color, unit.storage].filter(Boolean).join(' \u00b7 ')}</p></div>{available < 1 && <span className="unit-stock-empty">Stok habis</span>}</div>
        <div className="unit-price">
          {rate1h > 0 ? <><div className="unit-price-main"><strong>{rupiah(rate1h)}</strong><span>/ jam</span></div>{dailyRate > 0 && <small className="unit-price-sub">{rupiah(dailyRate)} / 24 jam</small>}</> : dailyRate > 0 ? <div className="unit-price-main"><strong>{rupiah(dailyRate)}</strong><span>/ 24 jam</span></div> : <div className="unit-price-main"><strong>Hubungi admin</strong></div>}
        </div>
        {available < 1 ? <span className="button button-light-blue unit-cta" aria-disabled="true">Stok habis</span> : canBook ? <a className="button button-primary unit-cta" href={routeHref('booking', { unit: unit.id })}>Pilih unit <i className="fa-solid fa-arrow-right" /></a> : <span className="button button-light-blue unit-cta">Hubungi admin</span>}
      </article>;
    })}</div> : status === 'ready' && <div className="empty-state"><i className="fa-solid fa-mobile-screen-button" /><h2>Belum ada unit tersedia</h2><p>Silakan cek kembali nanti.</p></div>}
  </main></SiteShell>;
}

function PromosPage() {
  const [promos, setPromos] = useState([]);
  const [promoFilter, setPromoFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    getCatalog()
      .then((data) => setPromos(data.promos || []))
      .catch((reason) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);
  const promoDate = (value, fallback) => {
    if (!value) return fallback;
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  };
  const visiblePromos = promos.filter((promo) => promoFilter === 'all' || promo.promo_type === promoFilter);
  return <SiteShell view="promos">
    <main className="page-shell app-page">
      <section className="page-heading">
        <p className="eyebrow">PENAWARAN SPESIAL</p>
        <h1>Promo iGadget Phone</h1>
        <p className="welcome-copy">Pilih promo yang cocok untuk booking iPhone Anda.</p>
      </section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && promos.length > 0 && <nav className="voucher-tabs" aria-label="Kategori voucher">
        {[["all", "Semua"], ["shipping", "Gratis ongkir"], ["discount", "Diskon"], ["bonus", "Bonus durasi"], ["special", "Spesial"]].map(([value, label]) => <button type="button" key={value} className={promoFilter === value ? 'is-active' : ''} aria-pressed={promoFilter === value} onClick={() => setPromoFilter(value)}>{label}</button>)}
      </nav>}
      {loading ? <LoadingState label="Memuat promo" variant="list" /> : visiblePromos.length ? <div className="promo-list">
        {visiblePromos.map((promo) => {
          const remaining = promo.usage_limit == null ? null : Math.max(0, Number(promo.usage_limit) - Number(promo.usage_count || 0));
          const discountIsPercent = String(promo.promo_value || '').trim().endsWith('%');
          const discountAmount = Number.parseFloat(String(promo.promo_value || '').replace(/[^\d.]/g, '')) || 0;
          const valueLabel = promo.promo_type === 'shipping' ? 'Gratis Ongkir' : promo.promo_type === 'discount' ? (discountIsPercent ? `${discountAmount}%` : new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(discountAmount)) : promo.promo_type === 'bonus' ? promo.promo_value : 'Spesial';
          const valuePrefix = promo.promo_type === 'discount' && !discountIsPercent ? 'Rp' : '';
          const terms = [
            Number(promo.min_booking_amount || 0) > 0 ? `Min. sewa Rp ${new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(promo.min_booking_amount))}` : 'Tanpa min. sewa',
            remaining != null ? (remaining ? `Sisa ${remaining} voucher` : 'Kuota habis') : 'Kuota tersedia',
            promo.first_booking_only && 'Pelanggan baru',
            promo.eligible_series?.length > 0 && `Seri ${promo.eligible_series.join('/')}`,
          ].filter(Boolean);
          return <article className="promo-card voucher-promo-card" key={promo.id} style={{ background: 'transparent', border: 0, boxShadow: 'none', padding: 0 }}>
            <div className={`voucher-ticket voucher-${promo.promo_type}`} style={['shipping', 'discount'].includes(promo.promo_type) ? { backgroundColor: 'transparent', border: 0, outline: 'none', boxShadow: 'none' } : undefined}>
              <div className="voucher-ticket-value"><small>{promo.promo_type === 'shipping' ? 'Voucher' : promo.promo_type === 'bonus' ? 'Bonus' : promo.promo_type === 'discount' ? 'Diskon' : 'Promo'}</small><span className="voucher-value-prefix">{valuePrefix}</span><strong>{valueLabel}</strong>{promo.max_discount && discountIsPercent && <small className="voucher-value-cap">s.d. Rp {new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(promo.max_discount))}</small>}</div>
              <div className="voucher-ticket-info"><b>{promo.title}</b><p>{promo.description}</p>{promo.voucher_code && <code>{promo.voucher_code}</code>}<div className="voucher-ticket-terms">{terms.slice(0, 2).map((term) => <span key={term}>{term}</span>)}</div><small>Berlaku {promoDate(promo.ends_on, 'selama tersedia')}</small></div>
              {['shipping', 'discount', 'bonus'].includes(promo.promo_type) ? <a className="voucher-use-button" href={routeHref('booking', { promo_id: promo.id })}>Pakai</a> : <span className="voucher-use-button is-info">Info</span>}
            </div>
          </article>;
        })}
      </div> : !error && <div className="empty-state"><i className="fa-solid fa-ticket" /><h2>{promos.length ? 'Tidak ada voucher di kategori ini' : 'Belum ada promo aktif'}</h2><p>{promos.length ? 'Pilih kategori lain untuk melihat promo.' : 'Promo baru akan muncul di sini.'}</p></div>}
    </main>
  </SiteShell>;
}

function AuthPage() {
  // Always start from the auth choice sheet, including when the browser reloads
  // a legacy /register URL. The registration form opens only after the user
  // chooses it from this screen.
  const [view, setView] = useState('intro');
  // FontFaceSet.check() may say "ready" before the Google font has actually
  // been fetched. Keep the auth copy hidden until load() confirms the face.
  const [authFontReady, setAuthFontReady] = useState(() => !document.fonts);
  // Keep the choice sheet open on initial page load so a refresh immediately
  // shows both auth actions instead of leaving the sheet half-hidden.
  const [expanded, setExpanded] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const panelDragStart = useRef(null);
  const dragStart = useRef(null);
  const pointerHandled = useRef(false);
  const closeResetTimer = useRef(null);
  const closeResetGeneration = useRef(0);
  const closeAnimation = useRef(null);
  const panelRef = useRef(null);
  const [closingHeight, setClosingHeight] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const emptyForm = { full_name: '', username: '', phone: '', identifier: '', password: '' };
  const [form, setForm] = useState(emptyForm);
  const videoRefs = useRef([]);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  useEffect(() => {
    if (!document.fonts || authFontReady) return undefined;
    let active = true;
    const reveal = () => { if (active) setAuthFontReady(true); };
    document.fonts.ready
      .then(() => Promise.all([
        document.fonts.load('400 15px "Plus Jakarta Sans"'),
        document.fonts.load('800 15px "Plus Jakarta Sans"'),
      ]))
      .then(reveal, reveal);
    return () => { active = false; };
  }, [authFontReady]);

  useEffect(() => {
    const videos = videoRefs.current.filter(Boolean);
    if (videos.length !== 3) return undefined;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const panel = videos[0].closest('.brand-panel');
    let currentIndex = 0;
    let preparedIndex = -1;
    let wasHidden = false;
    let pauseTimer = 0;
    const waitForVideoFrame = (video) => new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallbackTimer);
        resolve();
      };
      const fallbackTimer = window.setTimeout(finish, 180);
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(finish);
      else requestAnimationFrame(() => requestAnimationFrame(finish));
    });
    const revealFirstFrame = (video, index) => {
      if (index !== currentIndex) return;
      video.classList.add('is-active');
      if (panel) panel.classList.add('has-active-video');
    };
    const playCurrent = async () => {
      if (motionPreference.matches || document.visibilityState === 'hidden') return;
      const index = currentIndex;
      const video = videos[index];
      try {
        await video.play();
        await waitForVideoFrame(video);
        revealFirstFrame(video, index);
      } catch {}
    };
    const warmNext = () => {
      const nextIndex = (currentIndex + 1) % videos.length;
      if (preparedIndex === nextIndex) return;
      preparedIndex = nextIndex;
      videos[nextIndex].preload = 'auto';
      videos[nextIndex].load();
    };
    const timeHandlers = videos.map((video, index) => () => {
      if (index === currentIndex && Number.isFinite(video.duration) && video.duration - video.currentTime < 4) warmNext();
    });
    const endHandlers = videos.map((video, index) => async () => {
      if (index !== currentIndex || motionPreference.matches) return;
      const nextIndex = (currentIndex + 1) % videos.length;
      const next = videos[nextIndex];
      try {
        next.currentTime = 0;
        await next.play();
        await waitForVideoFrame(next);
        next.classList.add('is-active');
        video.classList.remove('is-active');
        currentIndex = nextIndex;
        if (panel) panel.classList.toggle('has-matching-grade', currentIndex > 0);
        preparedIndex = -1;
        window.clearTimeout(pauseTimer);
        pauseTimer = window.setTimeout(() => video.pause(), 1250);
      } catch {
        // Retry the current clip if the next source cannot start; never reload the page.
        if (document.visibilityState !== 'hidden' && !motionPreference.matches) {
          video.currentTime = 0;
          video.play().catch(() => {});
        }
      }
    });
    videos.forEach((video, index) => {
      video.addEventListener('timeupdate', timeHandlers[index]);
      video.addEventListener('ended', endHandlers[index]);
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        videos.forEach((video) => video.pause());
      } else if (wasHidden) {
        wasHidden = false;
        playCurrent();
      }
    };
    const onMotionChange = () => {
      if (motionPreference.matches) videos.forEach((video) => video.pause());
      else playCurrent();
    };
    document.addEventListener('visibilitychange', onVisibility);
    motionPreference.addEventListener?.('change', onMotionChange);
    if (!motionPreference.addEventListener) motionPreference.addListener?.(onMotionChange);
    playCurrent();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      motionPreference.removeEventListener?.('change', onMotionChange);
      if (!motionPreference.removeEventListener) motionPreference.removeListener?.(onMotionChange);
      window.clearTimeout(pauseTimer);
      videos.forEach((video, index) => {
        video.removeEventListener('timeupdate', timeHandlers[index]);
        video.removeEventListener('ended', endHandlers[index]);
        video.pause();
      });
    };
  }, []);

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (view === 'register') await authApi.register(form);
      else if (view === 'forgot') throw new Error('Untuk reset password, silakan hubungi admin iGadget Phone agar akun dapat diverifikasi.');
      else await authApi.login(form.identifier, form.password);
      window.location.href = routeHref('home');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  function clearCloseReset() {
    closeResetGeneration.current += 1;
    if (closeResetTimer.current) window.clearTimeout(closeResetTimer.current);
    closeResetTimer.current = null;
    const wasAnimating = Boolean(closeAnimation.current);
    closeAnimation.current?.cancel();
    closeAnimation.current = null;
    if (wasAnimating) panelRef.current?.style.removeProperty('translate');
  }
  function finishCloseReset() {
    clearCloseReset();
    panelDragStart.current = null;
    dragStart.current = null;
    pointerHandled.current = false;
    setDragging(false);
    setDragOffset(0);
    setMaximized(false);
    setClosingHeight(null);
  }
  function openPanel() { clearCloseReset(); setClosingHeight(null); setExpanded(true); setMaximized(false); }
  const choose = (next) => { clearCloseReset(); setClosingHeight(null); setView(next); setExpanded(true); setMaximized(false); setError(''); };
  function closePanelToStart() {
    const currentHeight = Math.max(222, Math.round(panelRef.current?.getBoundingClientRect().height || 222));
    clearCloseReset();
    const generation = closeResetGeneration.current;
    const panel = panelRef.current;
    panelDragStart.current = null;
    dragStart.current = null;
    pointerHandled.current = false;
    setDragging(false);
    setDragOffset(0);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const useCompositorAnimation = panel?.animate && window.matchMedia('(max-width: 700px)').matches && !reduceMotion && currentHeight > 222;
    if (useCompositorAnimation) {
      // Preserve any drag displacement while React clears the drag styles, then
      // animate only the compositor-backed translate property (no layout work).
      let startY = 0;
      try { startY = new DOMMatrix(getComputedStyle(panel).transform).m42; } catch {}
      panel.style.translate = `0px ${startY}px`;
      const distance = currentHeight - 222;
      const finish = () => {
        if (generation !== closeResetGeneration.current) return;
        closeAnimation.current = null;
        panel.style.height = '222px';
        panel.style.translate = 'none';
        panel.scrollTop = 0;
        setView('intro');
        setError('');
        setShowPassword(false);
        setForm(emptyForm);
        setExpanded(false);
        setMaximized(false);
        setClosingHeight(null);
      };
      closeAnimation.current = panel.animate([
        { translate: `0px ${startY}px`, offset: 0 },
        { translate: `0px ${distance + 7}px`, offset: 0.78 },
        { translate: `0px ${Math.max(0, distance - 2)}px`, offset: 0.92 },
        { translate: `0px ${distance}px`, offset: 1 },
      ], { duration: 500, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      closeAnimation.current.onfinish = () => {
        const animation = closeAnimation.current;
        finish();
        animation?.cancel();
      };
      closeAnimation.current.oncancel = () => {};
      return;
    }
    setView('intro');
    setError('');
    setShowPassword(false);
    setForm(emptyForm);
    setExpanded(false);
    setMaximized(false);
    if (reduceMotion) {
      setClosingHeight(null);
      return;
    }
    setClosingHeight(currentHeight);
    window.requestAnimationFrame(() => {
      if (generation === closeResetGeneration.current) setClosingHeight(222);
    });
    closeResetTimer.current = window.setTimeout(() => {
      if (generation === closeResetGeneration.current) finishCloseReset();
    }, 650);
  }
  function beginPanelDrag(event) {
    if (window.matchMedia('(min-width: 701px)').matches || event.target.closest('.sheet-handle-btn,input,select,textarea,[contenteditable="true"]')) return;
    panelDragStart.current = { y: event.clientY, height: panelRef.current?.getBoundingClientRect().height || 0, maxHeight: Math.min(window.innerHeight * .88, 760), captured: false, pointerId: event.pointerId };
    setDragOffset(0);
  }
  function movePanelDrag(event) {
    if (panelDragStart.current === null) return;
    const distance = event.clientY - panelDragStart.current.y;
    if (!panelDragStart.current.captured && Math.abs(distance) < 6) return;
    if (!panelDragStart.current.captured) {
      panelDragStart.current.captured = true;
      event.currentTarget.setPointerCapture(panelDragStart.current.pointerId);
      setDragging(true);
    }
    setDragOffset(distance);
  }
  function endPanelDrag(event) {
    if (panelDragStart.current === null) return;
    const distance = event.clientY - panelDragStart.current.y;
    const didDrag = panelDragStart.current.captured;
    panelDragStart.current = null;
    if (!didDrag) return;
    setDragOffset(0);
    setDragging(false);
    if (distance > 55) closePanelToStart();
    else if (distance < -55) setMaximized(true);
  }
  function moveHandleDrag(event) {
    if (dragStart.current === null) return;
    setDragOffset(event.clientY - dragStart.current.y);
  }
  const activeDrag = dragging && (panelDragStart.current?.captured || dragStart.current !== null);
  const dragMetrics = panelDragStart.current || dragStart.current;
  const panelStyle = {
    height: closingHeight !== null ? `${closingHeight}px` : maximized ? 'min(88dvh, 760px)' : expanded ? undefined : '222px',
    transform: `translate3d(-50%, ${activeDrag ? `${expanded ? Math.max(0, dragOffset) : dragOffset}px` : '0px'}, 0)`,
    ...(activeDrag && expanded && dragOffset < 0 && dragMetrics ? {
      height: `${Math.min(dragMetrics.maxHeight, Math.max(dragMetrics.height, dragMetrics.height - dragOffset))}px`,
    } : {}),
  };
  return <main className={`auth-shell ${authFontReady ? 'auth-font-ready' : ''}`}>
    <section className="brand-panel" aria-label="Ringkasan iGadget Phone">
      <div className="auth-video-poster" aria-hidden="true" />
      <video ref={(element) => { videoRefs.current[0] = element; }} className="auth-background-video" muted playsInline preload="auto" poster="assets/img/login-video-poster.jpg" aria-hidden="true" tabIndex="-1"><source src="assets/video/login-background.mp4" type="video/mp4" /></video>
      <video ref={(element) => { videoRefs.current[1] = element; }} className="auth-background-video auth-video-soft" muted playsInline preload="none" poster="assets/img/login-video-poster-2.jpg" aria-hidden="true" tabIndex="-1"><source src="assets/video/login-background-2.mp4" type="video/mp4" /></video>
      <video ref={(element) => { videoRefs.current[2] = element; }} className="auth-background-video auth-video-soft auth-video-phone" muted playsInline preload="none" poster="assets/img/login-video-poster-3.jpg" aria-hidden="true" tabIndex="-1"><source src="assets/video/login-background-3.mp4" type="video/mp4" /></video>
      <div className="auth-video-grade" aria-hidden="true" /><div className="auth-video-wash" aria-hidden="true" /><div className="auth-video-grain" aria-hidden="true" />
      <a className="brand-mark" href={routeHref('home')}><span className="brand-logo-icon"><img src={logoDark} alt="Logo iGadget Phone" /></span><span className="brand-name">iGadget<span>Phone</span></span></a>
      <div className="hero-copy"><h1>Sewa iPhone impianmu <span>tanpa ribet.</span></h1><p>Pilih unit favorit, ajukan booking, lalu pantau status penyewaanmu dalam satu tempat.</p></div>
    </section>
    <section ref={panelRef} style={panelStyle} className={`auth-panel ${expanded ? 'is-expanded' : ''} ${maximized ? 'is-maximized' : ''} ${closingHeight !== null ? 'is-closing-to-start' : ''} ${view === 'intro' ? 'is-choice-screen' : ''} ${dragging ? 'is-dragging' : ''}`} data-auth-panel onPointerDown={beginPanelDrag} onPointerMove={movePanelDrag} onPointerUp={endPanelDrag} onPointerCancel={endPanelDrag} onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === 'height' && !expanded) finishCloseReset(); }}>
      <button type="button" className="sheet-handle-btn" aria-label="Tarik panel ke atas atau ke bawah" onPointerDown={(event) => { dragStart.current = { y: event.clientY, height: panelRef.current?.getBoundingClientRect().height || 0, maxHeight: Math.min(window.innerHeight * .88, 760) }; pointerHandled.current = true; setDragOffset(0); setDragging(true); event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={moveHandleDrag} onPointerUp={(event) => { if (dragStart.current !== null) { const delta = event.clientY - dragStart.current.y; dragStart.current = null; setDragOffset(0); setDragging(false); if (delta < -18) { setExpanded(true); setMaximized(true); } else if (delta > 18 || expanded) closePanelToStart(); else openPanel(); } }} onPointerCancel={() => { dragStart.current = null; pointerHandled.current = false; setDragOffset(0); setDragging(false); }} onClick={() => { if (pointerHandled.current) { pointerHandled.current = false; return; } if (expanded) closePanelToStart(); else openPanel(); }}><span className="sheet-handle-bar" /></button>
      {error && <div className="gf-alert danger"><i className="fas fa-circle-exclamation" /><span>{error}</span></div>}
      <div className="desktop-auth-kicker"><div><strong>Masuk ke akun iGadget Anda</strong><span>Booking unit, konfirmasi admin, dan riwayat sewa dalam satu sistem.</span></div><i className="fas fa-mobile-screen" /></div>
      {view === 'intro' && <div className="auth-view active" data-auth-view="intro"><div className="auth-choice-stack"><button className="choice-btn primary" onClick={() => choose('register')}>Daftar iGadget Phone</button><button className="choice-btn" onClick={() => choose('login')}>Saya sudah punya akun</button></div><div className="desktop-auth-benefits"><span><i className="fas fa-camera-retro" />Unit Siap Pakai</span><span><i className="fas fa-id-card-clip" />Verifikasi Admin</span><span><i className="fas fa-clock-rotate-left" />Pantau Sewa</span></div></div>}
      {view !== 'intro' && <div className="auth-view active">
        <div className="auth-header"><h2>{view === 'register' ? 'Buat Akun Baru' : view === 'forgot' ? 'Lupa Password' : 'Selamat Datang Kembali'}</h2><p>{view === 'register' ? 'Daftar sebagai pelanggan untuk mulai menyewa iPhone.' : view === 'forgot' ? 'Hubungi admin agar akun dapat diverifikasi untuk pemulihan.' : 'Masuk untuk melanjutkan penyewaan iPhone Anda.'}</p></div>
        {view === 'forgot' ? <div className="notice-box">Untuk reset password, silakan hubungi admin iGadget Phone agar akun dapat diverifikasi.</div> : <form onSubmit={submit}>
          {view === 'register' ? <>
            <div className="field-group"><label className="field-label">Nama Lengkap</label><div className="field-wrap"><i className="fas fa-id-card field-icon" /><input className="field-input" value={form.full_name} onChange={set('full_name')} placeholder="Nama lengkap Anda" required autoComplete="name" /></div></div>
            <div className="field-group"><label className="field-label">Username</label><div className="field-wrap"><i className="fas fa-at field-icon" /><input className="field-input" value={form.username} onChange={set('username')} placeholder="Buat username" minLength="3" required autoComplete="username" /></div></div>
            <div className="field-group"><label className="field-label">Nomor WhatsApp</label><div className="field-wrap"><i className="fab fa-whatsapp field-icon" /><input className="field-input" type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="08xxxxxxxxxx" required autoComplete="tel" /></div><small className="field-hint">Nomor ini akan dipakai untuk verifikasi dan masuk ke akun.</small></div>
          </> : <div className="field-group"><label className="field-label">Username atau Nomor WhatsApp</label><div className="field-wrap"><i className="fas fa-user field-icon" /><input className="field-input" value={form.identifier} onChange={set('identifier')} placeholder="Masukkan username atau nomor WA" required autoComplete="username" /></div></div>}
          <div className="field-group"><label className="field-label">Password</label><div className="field-wrap"><i className="fas fa-lock field-icon" /><input className="field-input" type={showPassword ? 'text' : 'password'} minLength={view === 'register' ? 8 : undefined} value={form.password} onChange={set('password')} placeholder={view === 'register' ? 'Minimal 8 karakter' : 'Masukkan password'} required autoComplete={view === 'register' ? 'new-password' : 'current-password'} /><button type="button" className="toggle-pw" onClick={() => setShowPassword((value) => !value)} aria-label="Tampilkan atau sembunyikan password"><i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} /></button></div></div>
          {view === 'login' && <div className="forgot-link-row"><button className="forgot-password-link" type="button" onClick={() => choose('forgot')}><i className="fas fa-key" />Lupa password?</button></div>}
          <button className="btn-auth" disabled={busy}>{busy ? 'Memproses…' : view === 'register' ? 'Daftar Sekarang' : 'Masuk'}</button>
        </form>}
        <p className="auth-link">{view === 'register' ? <>Sudah punya akun? <button onClick={() => choose('login')}>Masuk</button></> : <>Baru di iGadget Phone? <button onClick={() => choose('register')}>Daftar</button></>}</p>
      </div>}
    </section>
  </main>;
}

function BookingPage() {
  const [catalog, setCatalog] = useState({ units: [], promos: [] });
  const [options, setOptions] = useState({ villages: {}, shipping_rates: [] });
  const [customer, setCustomer] = useState(null);
  const [currentBooking, setCurrentBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const calendarRef = useRef(null);
  const [unitId, setUnitId] = useState(new URLSearchParams(window.location.search).get('unit') || '');
  const [voucherMessage, setVoucherMessage] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [form, setForm] = useState({ district: '', village: '', start_date: new Date().toLocaleDateString('en-CA'), start_time: '09:00', duration_package: '1_hour', delivery_method: 'outlet', delivery_address: '', promo_id: new URLSearchParams(window.location.search).get('promo_id') || '', voucher_code: '', payment_method: 'cod', notes: '' });
  const set = (key) => (event) => { if (['promo_id','duration_package','district'].includes(key)) { setAppliedVoucher(null); setVoucherMessage('Terapkan kembali voucher setelah mengubah pilihan.'); } setForm((current) => ({ ...current, [key]: event.target.value, ...(key === 'district' ? { village: '' } : {}) })); };

  useEffect(() => {
    Promise.all([getCatalog(), bookingApi.options(), authApi.current().catch(() => null)])
      .then(async ([data, bookingOptions, me]) => {
        setCatalog(data); setOptions(bookingOptions.data);
        if (!me) return;
        setCustomer(me.data);
        if (me.data.role === 'customer') {
          const bookings = await bookingApi.list();
          const active = bookings.data.find((item) => ['pending', 'approved'].includes(item.status) && !item.returned_at);
          setCurrentBooking(active || null);
        }
        const requested = new URLSearchParams(window.location.search).get('unit');
        const preferred = data.units.find((item) => String(item.id) === String(requested) && Number(item.available_stock) > 0 && (Number(item.rate_1h) > 0 || Number(item.daily_rate) > 0));
        const firstAvailable = data.units.find((item) => Number(item.available_stock) > 0 && (Number(item.rate_1h) > 0 || Number(item.daily_rate) > 0));
        setUnitId(String((preferred || firstAvailable)?.id || ''));
        if (me.data.kecamatan && bookingOptions.data.shipping_rates.some((rate) => rate.district === me.data.kecamatan)) setForm((current) => ({ ...current, district: me.data.kecamatan }));
      })
      .catch((reason) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!calendarOpen) return undefined;
    const closeOutside = (event) => { if (!calendarRef.current?.contains(event.target)) setCalendarOpen(false); };
    const closeEscape = (event) => { if (event.key === 'Escape') setCalendarOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [calendarOpen]);

  const selectedUnit = useMemo(() => catalog.units.find((unit) => String(unit.id) === String(unitId)), [catalog.units, unitId]);
  const villages = options.villages[form.district] || [];
  const price = useMemo(() => {
    if (!selectedUnit) return null;
    const [amountText, period] = form.duration_package.split('_');
    const amount = Number(amountText) || 1;
    const unitPrice = period === 'hour'
      ? Number(({ 1: selectedUnit.rate_1h, 6: selectedUnit.rate_6h, 12: selectedUnit.rate_12h, 24: selectedUnit.daily_rate })[amount] || 0)
      : Number(selectedUnit.daily_rate || 0) * amount;
    const promo = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
    const voucherMatches = appliedVoucher && String(appliedVoucher.promo?.id) === String(promo?.id) && String(appliedVoucher.unit_id) === String(unitId) && appliedVoucher.duration_package === form.duration_package && appliedVoucher.delivery_method === form.delivery_method && appliedVoucher.district === form.district;
    const discount = voucherMatches ? Number(appliedVoucher.discount || 0) : 0;
    const shippingDiscount = voucherMatches ? Number(appliedVoucher.shipping_discount || 0) : 0;
    const bonus = voucherMatches ? appliedVoucher.bonus : null;
    const shipping = form.delivery_method === 'delivery' ? Number(options.shipping_rates?.find((rate) => rate.district === form.district)?.shipping_fee || 0) : 0;
    return { unitPrice, discount, shippingDiscount, bonus, shipping, total: Math.max(0, unitPrice - discount) + Math.max(0, shipping - shippingDiscount) };
  }, [selectedUnit, form.duration_package, form.promo_id, form.delivery_method, form.district, catalog.promos, options.shipping_rates, appliedVoucher]);
  async function submit(event) {
    event.preventDefault();
    if (!unitId || !form.district || !form.village || !form.start_date || (form.delivery_method === 'delivery' && !form.delivery_address.trim())) {
      setError('Lengkapi unit, tanggal, kecamatan, desa, dan alamat pengantaran sebelum membuat booking.');
      return;
    }
    if (form.promo_id && (!appliedVoucher || String(appliedVoucher.promo?.id) !== String(form.promo_id) || String(appliedVoucher.unit_id) !== String(unitId) || appliedVoucher.duration_package !== form.duration_package || appliedVoucher.delivery_method !== form.delivery_method || appliedVoucher.district !== form.district)) { setError('Terapkan ulang voucher setelah mengubah unit, durasi, kecamatan, atau metode pengantaran.'); return; }
    setBusy(true); setError('');
    try {
      const result = await bookingApi.create({ ...form, unit_id: Number(unitId), promo_id: form.promo_id ? Number(form.promo_id) : '' });
      window.location.href = form.payment_method === 'qris' ? routeHref('qris', { code: result.data.booking_code }) : routeHref('bookings');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  if (loading) return <SiteShell view="booking"><main className="page-shell app-page"><LoadingState label="Menyiapkan formulir booking" variant="form" /></main></SiteShell>;
  if (!customer) return <SiteShell view="booking"><main className="page-shell app-page"><div className="empty-state"><i className="fa-regular fa-user" /><h2>Masuk untuk mengajukan rental</h2><p>Pengajuan dan status booking tersimpan di akun Anda.</p><a className="button button-primary" href={routeHref('login')}>Masuk atau daftar</a></div></main></SiteShell>;
  if (currentBooking) return <SiteShell view="booking"><main className="page-shell app-page"><CurrentBookingCard booking={currentBooking} onRefresh={async () => { const result = await bookingApi.list(); setCurrentBooking(result.data.find((item) => ['pending', 'approved'].includes(item.status) && !item.returned_at) || null); }} /></main></SiteShell>;
  if (customer.role !== 'admin' && (!customer.wa_verified || customer.status_kyc !== 'terverifikasi')) return <SiteShell view="booking"><main className="page-shell app-page"><div className="booking-verification-gates">
    {!customer.wa_verified && <section className="empty-state"><i className="fa-brands fa-whatsapp"/><h2>Verifikasi Nomor WhatsApp Diperlukan</h2><p>Verifikasi nomor WhatsApp melalui kode OTP untuk mengajukan booking.</p><a className="button button-primary" href={routeHref('whatsapp')}>Verifikasi Nomor WA <i className="fa-solid fa-arrow-right"/></a></section>}
    {customer.status_kyc !== 'terverifikasi' && <section className="empty-state"><i className="fa-solid fa-user-shield"/><h2>{customer.status_kyc === 'menunggu' ? 'Verifikasi e-KYC Sedang Ditinjau' : customer.status_kyc === 'ditolak' ? 'Perbaiki Verifikasi e-KYC' : 'Verifikasi e-KTP & Wajah Diperlukan'}</h2><p>{customer.status_kyc === 'menunggu' ? 'Pengajuan e-KTP dan wajah Anda sedang ditinjau. Booking tersedia setelah verifikasi disetujui.' : customer.status_kyc === 'ditolak' ? <>Pengajuan e-KYC perlu diperbaiki. {customer.catatan_kyc && <><b>Catatan admin:</b> {customer.catatan_kyc}</>}</> : <>Verifikasi e-KTP dan wajah untuk mengaktifkan pengajuan booking.</>}</p><a className="button button-primary" href={routeHref('kyc')}>{customer.status_kyc === 'menunggu' ? 'Lihat status e-KYC' : customer.status_kyc === 'ditolak' ? 'Perbaiki e-KYC' : 'Verifikasi e-KYC'} <i className="fa-solid fa-arrow-right"/></a></section>}
  </div></main></SiteShell>;

  const timeOptions = Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);
  const setDelivery = (method) => { setAppliedVoucher(null); if (form.promo_id) setVoucherMessage('Metode pengantaran berubah. Terapkan kembali voucher.'); setForm((current) => ({ ...current, delivery_method: method })); };
  const changeUnit = (value) => { setUnitId(value); setAppliedVoucher(null); if (form.promo_id) setVoucherMessage('Unit berubah. Terapkan kembali voucher.'); };
  const applyVoucher = async () => {
    const code = form.voucher_code.trim();
    const selected = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
    if (!code && !selected) { setForm((current) => ({ ...current, promo_id: '' })); setAppliedVoucher(null); setVoucherMessage(''); return; }
    setVoucherBusy(true); setVoucherMessage('Memeriksa syarat voucher...');
    try {
      const result = await bookingApi.validateVoucher({ code: code || selected?.voucher_code || selected?.promo_value || selected?.title, promo_id: selected?.id || '', unit_id: Number(unitId), duration_package: form.duration_package, delivery_method: form.delivery_method, district: form.district });
      setForm((current) => ({ ...current, promo_id: String(result.data.promo.id) })); setAppliedVoucher({ ...result.data, unit_id: Number(unitId), duration_package: form.duration_package, delivery_method: form.delivery_method, district: form.district });
      setVoucherMessage(`${result.message}${result.data.shipping_discount ? ' Gratis ongkir diterapkan.' : result.data.discount ? ` Potongan ${rupiah(result.data.discount)}.` : result.data.bonus ? ` Bonus durasi ${result.data.bonus.value} ${result.data.bonus.unit === 'hour' ? 'jam' : 'hari'}.` : ' Promo tercatat pada booking.'}`);
    } catch (reason) { setAppliedVoucher(null); setVoucherMessage(reason.message); }
    finally { setVoucherBusy(false); }
  };
  const selectedPromo = catalog.promos.find((item) => String(item.id) === String(form.promo_id));
  const voucherPromos = catalog.promos.filter((item) => ['discount', 'bonus', 'shipping'].includes(item.promo_type));
  const eligibleUnits = catalog.units.filter((unit) => Number(unit.available_stock) > 0 && (Number(unit.rate_1h) > 0 || Number(unit.daily_rate) > 0));
  const rateFor = (pkg) => {
    if (!selectedUnit) return 0;
    const [amount, period] = pkg.split('_');
    if (period === 'hour') return Number(({ 1: selectedUnit.rate_1h, 6: selectedUnit.rate_6h, 12: selectedUnit.rate_12h, 24: selectedUnit.daily_rate })[amount] || 0);
    return Number(selectedUnit.daily_rate || 0) * Number(amount);
  };
  const durationLabel = form.duration_package.endsWith('_hour') ? `${form.duration_package.split('_')[0]} Jam` : `${form.duration_package.split('_')[0]} Hari`;
  const districtRate = options.shipping_rates.find((rate) => rate.district === form.district);
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(visibleMonth);
  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const selectedDate = form.start_date ? new Date(`${form.start_date}T00:00:00`) : null;
  const dateLabel = selectedDate ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(selectedDate) : '';
  const dateIso = (day) => `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return <SiteShell view="booking"><main className="page-shell app-page"><form className="co-layout" onSubmit={submit}>
    <section className="form-card co-product-card">
      <div className="co-card-title"><span><i className="fa-solid fa-mobile-screen-button" /> Unit yang Disewa</span><span className="unit-tag" id="coUnitSeries">{selectedUnit?.series || 'iPhone'}</span></div>
      <div className="co-product-row"><div className="co-product-thumb">{selectedUnit?.image_path ? <img src={assetUrl(selectedUnit.image_path)} alt={`Foto ${selectedUnit.name}`} /> : <span className="co-thumb-empty"><i className="fa-solid fa-mobile-screen" /></span>}</div><div className="co-product-info"><h2>{selectedUnit?.name || 'Pilih unit iPhone'}</h2><p>{selectedUnit ? [selectedUnit.color, selectedUnit.storage].filter(Boolean).join(' · ') : 'Unit tersedia akan muncul di pilihan berikut.'}</p><div className="co-product-price-row"><strong>{rupiah(price?.unitPrice || 0)}</strong><span>{durationLabel}</span></div></div></div>
      <div className="co-price-chips">{[['1_hour','1 Jam','rate_1h'],['6_hour','6 Jam','rate_6h'],['12_hour','12 Jam','rate_12h'],['24_hour','24 Jam','daily_rate']].map(([pkg,label,key]) => <button type="button" key={pkg} className={`co-price-chip ${form.duration_package === pkg ? 'is-active' : ''}`} data-pkg={pkg} onClick={() => setForm((current) => ({ ...current, duration_package: pkg }))}><small>{label}</small><b>{selectedUnit && Number(selectedUnit[key]) > 0 ? rupiah(selectedUnit[key]) : '-'}</b></button>)}</div>
      <label className="co-unit-switcher">Ganti / Pilih Unit iPhone<CustomSelect required name="unit_id" ariaLabel="Ganti atau pilih unit iPhone" value={unitId} onChange={(event) => setUnitId(event.target.value)}><option value="">Pilih unit</option>{catalog.units.map((unit) => { const available = Number(unit.available_stock) > 0; const bookable = available && (Number(unit.rate_1h) > 0 || Number(unit.daily_rate) > 0); return <option key={unit.id} value={unit.id} disabled={!bookable}>{unit.name}{!available ? ' · stok habis' : !bookable ? ' · hubungi admin' : ` · ${unit.available_stock} tersedia`}</option>; })}</CustomSelect></label>
    </section>

    <section className="form-card co-section-card"><div className="co-card-title"><span><i className="fa-solid fa-truck-fast" /> Opsi Pengambilan &amp; Lokasi</span></div>
      <div className="payment-methods-grid" style={{ marginBottom: 14 }}><label className="payment-option-card"><input type="radio" name="delivery_method" checked={form.delivery_method === 'outlet'} onChange={() => setDelivery('outlet')} /><span className="payment-option-body"><span className="payment-option-icon cod"><i className="fa-solid fa-store" /></span><span><b>Ambil di Outlet</b><small>Gratis ongkir · Ambil langsung di toko</small></span></span></label><label className="payment-option-card"><input type="radio" name="delivery_method" checked={form.delivery_method === 'delivery'} onChange={() => setDelivery('delivery')} /><span className="payment-option-body"><span className="payment-option-icon qris"><i className="fa-solid fa-motorcycle" /></span><span><b>Antar ke Tempat</b><small>{districtRate ? `Ongkir ${rupiah(districtRate.shipping_fee)} (~${districtRate.distance_km} km)` : 'Ongkir sesuai jarak kecamatan'}</small></span></span></label></div>
      <div className="form-grid"><label>Nama penyewa<input value={customer.full_name} disabled /></label><label>Nomor WhatsApp<input value={customer.phone || ''} disabled /></label><label className="form-span">Kecamatan (Kabupaten Sumenep)<CustomSelect required ariaLabel="Pilih kecamatan di Sumenep" value={form.district} onChange={set('district')}><option value="">Pilih kecamatan di Sumenep</option>{options.shipping_rates.map((rate) => <option key={rate.district} value={rate.district}>{rate.district}</option>)}</CustomSelect></label><label className="form-span">Desa<CustomSelect required ariaLabel="Pilih desa" disabled={!form.district} value={form.village} onChange={set('village')}><option value="">{form.district ? 'Pilih desa' : 'Pilih kecamatan terlebih dahulu'}</option>{villages.map((village) => <option key={village} value={village}>{village}</option>)}</CustomSelect></label>
        {form.delivery_method === 'delivery' && <label className="form-span">Alamat lengkap pengantaran<textarea required maxLength="255" rows="2" placeholder="Nama jalan, nomor rumah, dusun/desa, atau patokan lokasi" value={form.delivery_address} onChange={set('delivery_address')} /></label>}
        <label className="form-span" style={{ marginBottom: 0 }}>Catatan untuk admin (opsional)<textarea maxLength="500" rows="2" placeholder="Keperluan, waktu serah terima, atau pertanyaan" value={form.notes} onChange={set('notes')} /></label>
      </div>
    </section>

    <section className="form-card co-section-card"><div className="co-card-title"><span><i className="fa-regular fa-calendar-days" /> Jadwal &amp; Durasi Sewa</span></div><div className="form-grid"><label>Tanggal mulai<span className="co-date-control" ref={calendarRef}><input type="hidden" name="start_date" value={form.start_date} /><input type="text" value={dateLabel} placeholder="Pilih tanggal" readOnly required aria-haspopup="dialog" aria-expanded={calendarOpen} aria-controls="bookingCalendar" onClick={() => setCalendarOpen((open) => !open)} /><i className="fa-regular fa-calendar co-date-icon" aria-hidden="true" />{calendarOpen && <span className="co-calendar-panel" id="bookingCalendar" role="dialog" aria-label="Pilih tanggal booking"><span className="co-calendar-header"><button type="button" aria-label="Bulan sebelumnya" disabled={visibleMonth.getFullYear() === today.getFullYear() && visibleMonth.getMonth() <= today.getMonth()} onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}><i className="fa-solid fa-chevron-left" /></button><b>{monthLabel}</b><button type="button" aria-label="Bulan berikutnya" onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}><i className="fa-solid fa-chevron-right" /></button></span><span className="co-calendar-weekdays">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map((day) => <span key={day}>{day}</span>)}</span><span className="co-calendar-days">{Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: daysInMonth }, (_, index) => { const day = index + 1; const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day); const iso = dateIso(day); const isToday = date.getTime() === today.getTime(); return <button type="button" key={iso} disabled={date < today} className={`co-calendar-day ${isToday ? 'is-today' : ''} ${form.start_date === iso ? 'is-selected' : ''}`} onClick={() => { setForm((current) => ({ ...current, start_date: iso })); setCalendarOpen(false); }}>{day}</button>; })}</span></span>}</span></label><label>Jam mulai<CustomSelect required ariaLabel="Jam mulai" value={form.start_time} onChange={set('start_time')}>{timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}</CustomSelect></label><label className="form-span" style={{ marginBottom: 0 }}>Paket / Durasi sewa<CustomSelect required ariaLabel="Paket atau durasi sewa" value={form.duration_package} onChange={set('duration_package')}><optgroup label="Sewa Per Jam"><option value="1_hour">1 Jam</option><option value="6_hour">6 Jam</option><option value="12_hour">12 Jam</option><option value="24_hour">24 Jam (1 Hari)</option></optgroup><optgroup label="Sewa Harian">{Array.from({ length: 29 }, (_, index) => <option key={index + 2} value={`${index + 2}_day`}>{index + 2} Hari</option>)}</optgroup></CustomSelect></label></div></section>

    <details className="form-card co-voucher-dropdown" open={Boolean(form.promo_id)}><summary className="co-voucher-summary"><span className="co-voucher-summary-left"><i className="fa-solid fa-ticket" /><span><b>Voucher &amp; Promo</b><small>{selectedPromo ? `${selectedPromo.title}${price?.discount ? ` (-${rupiah(price.discount)})` : ''}` : 'Pilih promo atau masukkan kode voucher'}</small></span></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="co-voucher-content"><div className="form-grid"><label className="form-span">Pilih promo tersedia<select value={form.promo_id} onChange={(event) => {setAppliedVoucher(null);setVoucherMessage('');setForm((current) => ({ ...current, promo_id: event.target.value, voucher_code: '' }));}}><option value="">Tidak menggunakan voucher</option>{voucherPromos.map((promo) => <option key={promo.id} value={promo.id}>{promo.title}{promo.voucher_code ? ` · ${promo.voucher_code}` : ''}{promo.promo_value ? ` (${promo.promo_value})` : ''}</option>)}</select></label><label className="form-span" style={{ marginBottom: 0 }}>Atau masukkan kode voucher<div style={{ display: 'flex', gap: 8 }}><input value={form.voucher_code} onChange={(event) => {setAppliedVoucher(null);setVoucherMessage('');setForm((current) => ({ ...current, voucher_code: event.target.value.toUpperCase(), promo_id: '' }));}} maxLength="40" placeholder="Contoh: HEMAT20" /><button type="button" className="small-button primary-small" style={{ minHeight: 42, padding: '0 14px' }} disabled={voucherBusy || !unitId} onClick={applyVoucher}>{voucherBusy ? 'Cek...' : 'Pakai'}</button></div><small style={{ marginTop: 4, display: 'block', color: appliedVoucher ? 'var(--success, #168353)' : 'var(--muted)' }}>{voucherMessage}</small>{selectedPromo && <small style={{ marginTop: 6, display: 'block', color: 'var(--muted)' }}>Minimal Rp {Number(selectedPromo.min_booking_amount || 0).toLocaleString('id-ID')} · {selectedPromo.per_user_limit} kali per akun{selectedPromo.eligible_series?.length ? ` · Seri ${selectedPromo.eligible_series.join('/')}` : ' · Semua seri'}{selectedPromo.first_booking_only ? ' · Booking pertama' : ''}</small>}</label></div></div></details>

      <section className="form-card co-section-card"><div className="co-card-title"><span><i className="fa-solid fa-wallet" /> Metode Pembayaran</span></div><div className="payment-methods-grid"><label className="payment-option-card"><input type="radio" name="payment_method" value="qris" checked={form.payment_method === 'qris'} onChange={set('payment_method')} /><span className="payment-option-body"><span className="payment-option-icon qris"><i className="fa-solid fa-qrcode" /></span><span><b>QRIS</b><small>QRIS Dinamis Midtrans · Otomatis terverifikasi</small></span></span></label><label className="payment-option-card"><input type="radio" name="payment_method" value="cod" checked={form.payment_method === 'cod'} onChange={set('payment_method')} /><span className="payment-option-body"><span className="payment-option-icon cod"><i className="fa-solid fa-hand-holding-dollar" /></span><span><b>COD (Bayar di Tempat)</b><small>Bayar tunai saat serah terima unit</small></span></span></label></div></section>

    <section className="form-card co-summary-card"><div className="co-summary-rows"><div><span>Subtotal Sewa (<span>{durationLabel}</span>)</span><b>{rupiah(price?.unitPrice || 0)}</b></div><div><span>Pengiriman (<span>{form.delivery_method === 'delivery' ? 'Antar ke Tempat' : 'Ambil di Outlet'}</span>)</span><b>{price?.shipping ? rupiah(Math.max(0, price.shipping - (price.shippingDiscount || 0))) : 'Gratis'}</b></div>{(price?.discount || 0) > 0 && <div style={{ color: '#177c4e' }}><span>Potongan Voucher</span><b style={{ color: '#177c4e' }}>- {rupiah(price.discount)}</b></div>}{price?.bonus && <div style={{ color: '#177c4e' }}><span>Bonus durasi voucher</span><b style={{ color: '#177c4e' }}>+ {price.bonus.value} {price.bonus.unit === 'hour' ? 'jam' : 'hari'}</b></div>}<div><span>Metode Pembayaran</span><b>{form.payment_method === 'qris' ? 'QRIS' : 'COD'}</b></div><div className="co-summary-total"><span>Total Pembayaran</span><strong>{rupiah(price?.total || 0)}</strong></div></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary co-submit-btn" type="submit" id="coSubmitBtn" disabled={busy || !unitId || !eligibleUnits.length || !price?.unitPrice}>{busy ? 'Mengirim booking...' : 'Buat Booking Sekarang'} <i className="fa-solid fa-arrow-right" /></button></section>
  </form></main></SiteShell>;
}

function CurrentBookingCard({ booking, onRefresh }) {
  const { confirm, alert } = useAppDialog();
  const [busy, setBusy] = useState(false);
  const isApproved = booking.status === 'approved';
  const waitingQris = booking.payment_method === 'qris' && booking.payment_status !== 'paid';
  async function perform(action) {
    setBusy(true);
    try { await action(booking.id); onRefresh(); }
    catch (error) { await alert({ title: 'Booking belum berhasil diperbarui', message: error.message, tone: 'error' }); }
    finally { setBusy(false); }
  }
  async function cancelBooking() { if (await confirm({ title: 'Batalkan booking?', message: 'Booking ini akan dibatalkan. QRIS yang masih aktif juga akan dibatalkan.', confirmLabel: 'Batalkan booking', tone: 'danger' })) perform(bookingApi.cancel); }
  return <section className={`booking-current-card form-card ${isApproved ? 'is-rental-active' : 'is-rental-pending'}`}><div className="co-card-title"><span><i className={`fa-solid ${isApproved ? 'fa-mobile-screen-button' : 'fa-clipboard-check'}`} /> {isApproved ? 'Rental aktif' : 'Status booking'}</span><span className={`status-pill ${isApproved ? 'status-approved' : 'status-pending'}`}>{isApproved ? (booking.return_requested_at ? 'Menunggu konfirmasi kembali' : 'Disetujui admin') : (waitingQris ? 'Menunggu pembayaran' : 'Menunggu persetujuan')}</span></div><div className={`booking-flow-message ${booking.return_requested_at ? 'return-requested' : ''}`}><span className="booking-flow-icon"><i className={`fa-solid ${isApproved ? 'fa-circle-check' : waitingQris ? 'fa-qrcode' : 'fa-clock'}`} /></span><div><h2>{isApproved ? (booking.return_requested_at ? 'Menunggu konfirmasi pengembalian' : 'Booking disetujui — unit siap disewa') : (waitingQris ? 'Selesaikan pembayaran Anda' : 'Pengajuan Anda menunggu persetujuan admin')}</h2><p>{isApproved ? 'Ajukan pengembalian setelah selesai menggunakan unit.' : waitingQris ? 'Setelah pembayaran QRIS terkonfirmasi, admin akan meninjau booking ini.' : 'Kami akan memberi kabar setelah admin menyetujui atau menolak booking.'}</p></div></div><div className="booking-current-unit"><div className="booking-current-thumb">{booking.unit_image ? <img src={assetUrl(booking.unit_image)} alt={booking.unit_name} /> : <i className="fa-solid fa-mobile-screen-button" />}</div><div className="booking-current-unit-copy"><small>UNIT YANG DISEWA</small><b>{booking.unit_name}</b><span>{booking.district}{booking.village ? ` · ${booking.village}` : ''}</span></div><div className="booking-current-price"><small>Total booking</small><b>{rupiah(booking.estimated_total)}</b></div></div>{!isApproved && <div className="booking-current-details"><span>Tanggal &amp; jam</span><b>{booking.start_date} {String(booking.start_time || '').slice(0,5)}</b><span>Durasi</span><b>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}{booking.bonus_duration_value ? ` + bonus ${booking.bonus_duration_value} ${booking.bonus_duration_unit === 'hour' ? 'jam' : 'hari'}` : ''}</b><span>Pembayaran</span><b>{booking.payment_method.toUpperCase()} · {booking.payment_status}</b></div>}{waitingQris && <a className="button button-primary booking-flow-action" href={routeHref('qris', { code: booking.booking_code })}>Lanjutkan pembayaran QRIS <i className="fa-solid fa-arrow-right" /></a>}{isApproved && !booking.return_requested_at && <button className="button button-primary booking-flow-action" disabled={busy} onClick={() => perform(bookingApi.requestReturn)}>Ajukan pengembalian unit</button>}{!isApproved && booking.payment_status !== 'paid' && <button className="booking-cancel-button" disabled={busy} onClick={cancelBooking}>Batalkan booking</button>}</section>;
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
      <div className="booking-actions">{booking.payment_method === 'qris' && booking.payment_status !== 'paid' && <a className="text-action" href={routeHref('qris', { code: booking.booking_code })}>Lihat QRIS / status</a>}{booking.status === 'pending' && booking.payment_status !== 'paid' && <button className="button button-quiet" disabled={busyId === booking.id} onClick={() => cancelBooking(booking.id)}>Batalkan</button>}{booking.status === 'approved' && !booking.return_requested_at && <button className="button button-quiet" disabled={busyId === booking.id} onClick={() => perform(booking.id, bookingApi.requestReturn)}>Ajukan pengembalian</button>}{booking.return_requested_at && <span className="unit-stock">Menunggu konfirmasi pengembalian</span>}</div>
    </article>)}</div>
  </main></SiteShell>;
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
        const result = await paymentApi.qrisStatus(code);
        if (!cancelled) { setPaymentStatus(result.payment_status); setError(''); }
      } catch (reason) { if (!cancelled) setError(reason.message); }
      finally { if (!cancelled) setInitialLoading(false); }
    }
    refresh();
    const timer = window.setInterval(() => setTick((value) => value + 1), 10000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [code, tick]);
  return <SiteShell view="bookings"><main className="flow-page">{initialLoading ? <LoadingState label="Memeriksa pembayaran QRIS" variant="form" /> : <section className="flow-card payment-card"><p className="eyebrow">PEMBAYARAN QRIS</p><h1>{paymentStatus === 'paid' ? 'Pembayaran diterima.' : 'Selesaikan pembayaran.'}</h1>{booking && <p className="flow-lead">{booking.booking_code} · {booking.unit_name} · {rupiah(booking.estimated_total)}</p>}{error && <p className="form-error" role="alert">{error}</p>}{paymentStatus === 'paid' ? <p className="notice-box">Status lunas dikonfirmasi oleh Midtrans.</p> : booking?.qris_qr_url ? <img className="qris-image" src={booking.qris_qr_url} alt="Kode QRIS pembayaran" /> : booking?.qris_qr_string ? <p className="qris-string">{booking.qris_qr_string}</p> : <p className="state-message">QRIS belum tersedia. Buka booking untuk memeriksa status terbaru.</p>}<p>Status: <b>{paymentStatus || booking?.payment_status || 'memuat'}</b></p><a className="button button-dark" href={routeHref('bookings')}>Kembali ke booking <span>→</span></a></section>}</main></SiteShell>;
}

function AccountPage() {
  const { setCustomer: setSessionCustomer } = useContext(AdminSessionContext);
  const [customer, setCustomer] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageVisible, setLanguageVisible] = useState(false);
  const [languageClosing, setLanguageClosing] = useState(false);
  const languageCloseTimer = useRef(null);
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('igadget_prefs') || '{}');
      return { theme: 'default', lang: 'id', notif: true, compact: false, ...saved };
    }
    catch { return { theme: 'default', lang: 'id', notif: true, compact: false }; }
  });
  useEffect(() => {
    authApi.current().then((result) => {
      setCustomer(result.data);
      setSessionCustomer(result.data);
      bookingApi.list().then((items) => setBookings(items.data)).catch(() => {});
    }).catch((reason) => { if (reason.status !== 401 && reason.status !== 403) setError(reason.message); }).finally(() => setLoading(false));
  }, []);
  function savePrefs(next) {
    const value = { ...prefs, ...next };
    setPrefs(value);
    try { localStorage.setItem('igadget_prefs', JSON.stringify(value)); } catch {}
    document.documentElement.setAttribute('data-theme', value.theme);
    document.documentElement.style.colorScheme = value.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-reduce-motion', value.compact ? '1' : '0');
    document.documentElement.setAttribute('data-hide-promo-dot', value.notif ? '0' : '1');
    document.documentElement.setAttribute('data-lang', value.lang);
    if (typeof window.igadgetApplyLanguage === 'function') window.igadgetApplyLanguage(value.lang);
    setSavedNotice(value.lang === 'en' ? 'Settings saved.' : 'Pengaturan sistem disimpan.');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }
  function toggleLanguageMenu() {
    if (languageOpen) {
      setLanguageOpen(false);
      setLanguageClosing(true);
      languageCloseTimer.current = window.setTimeout(() => { setLanguageVisible(false); setLanguageClosing(false); }, 150);
    } else {
      if (languageCloseTimer.current) window.clearTimeout(languageCloseTimer.current);
      setLanguageVisible(true);
      setLanguageClosing(false);
      setLanguageOpen(true);
    }
  }
  async function logout() {
    setBusy(true);
    try { await authApi.logout(); window.location.href = routeHref('home'); }
    catch (reason) { setError(reason.message); setBusy(false); }
  }
  const stats = { total: bookings.length, pending: bookings.filter((item) => item.status === 'pending').length, approved: bookings.filter((item) => item.status === 'approved').length };
  const verificationLabel = ({ belum: 'Belum diverifikasi', menunggu: 'Menunggu pemeriksaan', terverifikasi: 'Terverifikasi', ditolak: 'Perlu pemeriksaan ulang' })[customer?.status_kyc] || 'Belum diverifikasi';
  const initial = customer?.full_name?.trim()?.[0]?.toLocaleUpperCase('id-ID') || 'U';
  const dateText = (value) => value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value.slice(0,10)}T00:00:00`)) : 'Jadwal belum tersedia';
  const deliveryText = (value) => value === 'delivery' ? 'Diantar' : 'Ambil di outlet';
  const paymentText = (value) => value === 'qris' ? 'QRIS' : 'COD';
  return <SiteShell view="account" isAdmin={customer?.role === 'admin'}><main className="page-shell app-page">
    {loading ? <LoadingState label="Memuat akun" variant="profile" /> : null}
    {!loading && !customer ? <><div className="account-guest account-guest-rich"><article className="guest-welcome-card"><span className="guest-icon"><i className="fa-solid fa-mobile-screen-button" /></span><p className="eyebrow">SEWA LEBIH PRAKTIS</p><h2>Semua informasi akunmu dalam satu tempat.</h2><p>Perbarui kontak dan pantau pengajuan rental dari halaman akun.</p><a className="button button-primary" href={routeHref('login')}>Masuk atau daftar <i className="fa-solid fa-arrow-right" /></a></article><div className="guest-auth-cards"><article className="form-card"><span className="account-card-icon"><i className="fa-solid fa-right-to-bracket" /></span><h2>Sudah punya akun?</h2><p>Masuk untuk melanjutkan.</p><a className="button button-primary" href={routeHref('login')}>Masuk</a></article><article className="form-card"><span className="account-card-icon light"><i className="fa-solid fa-user-plus" /></span><h2>Belum terdaftar?</h2><p>Buat akun pelanggan iGadget Phone.</p><a className="button button-light-blue" href={routeHref('register')}>Daftar akun</a></article></div></div>{error && <p className="form-error" role="alert">{error}</p>}</> : null}
    {!loading && customer && <>
      <section className="account-profile-hero"><div className="account-avatar-large">{customer.profile_photo ? <img src={assetUrl(customer.profile_photo)} alt="" /> : initial}</div><div className="account-profile-copy"><span className="account-role-chip"><i className="fa-solid fa-circle-check" /> {customer.role === 'admin' ? 'Administrator' : 'Pelanggan iGadget'}</span><h2>{customer.full_name}</h2><p>{customer.phone || `@${customer.username}`} {customer.role !== 'admin' && (customer.wa_verified ? '· WhatsApp terverifikasi' : '· WhatsApp belum terverifikasi')}</p></div><button className="account-profile-action" type="button" onClick={() => { const panel = document.getElementById('pengaturan-akun'); if (panel) { panel.open = true; panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}>Pengaturan akun <i className="fa-solid fa-arrow-right" /></button></section>
      <section className="account-stat-grid" aria-label="Ringkasan booking"><article className="account-stat-card"><span className="account-stat-icon blue"><i className="fa-solid fa-calendar-days" /></span><div><small>Total booking</small><strong>{stats.total}</strong></div></article><article className="account-stat-card"><span className="account-stat-icon amber"><i className="fa-regular fa-clock" /></span><div><small>Menunggu</small><strong>{stats.pending}</strong></div></article><article className="account-stat-card"><span className="account-stat-icon green"><i className="fa-solid fa-circle-check" /></span><div><small>Disetujui</small><strong>{stats.approved}</strong></div></article></section>
      <section className="account-actions-grid" aria-label="Akses cepat">{customer.role === 'admin' ? <><a className="account-action-card" href={routeHref('admin')}><span className="account-action-icon"><i className="fa-solid fa-gauge-high" /></span><span><b>Dashboard admin</b><small>Buka ringkasan dan pengelolaan</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={`${routeHref('admin')}#bookingList`}><span className="account-action-icon purple"><i className="fa-solid fa-calendar-check" /></span><span><b>Kelola booking</b><small>Periksa dan ubah status</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('units')}><span className="account-action-icon amber"><i className="fa-solid fa-mobile-screen-button" /></span><span><b>Lihat katalog</b><small>Pratinjau unit pelanggan</small></span><i className="fa-solid fa-chevron-right" /></a></> : <><a className="account-action-card" href={routeHref('units')}><span className="account-action-icon"><i className="fa-solid fa-mobile-screen-button" /></span><span><b>Jelajahi unit</b><small>Lihat koleksi iPhone</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('booking')}><span className="account-action-icon purple"><i className="fa-solid fa-calendar-plus" /></span><span><b>Booking baru</b><small>Pilih unit yang tersedia</small></span><i className="fa-solid fa-chevron-right" /></a><a className="account-action-card" href={routeHref('promos')}><span className="account-action-icon amber"><i className="fa-solid fa-ticket" /></span><span><b>Lihat promo</b><small>Cek penawaran aktif</small></span><i className="fa-solid fa-chevron-right" /></a></>}</section>
      {customer.role !== 'admin' && !customer.wa_verified && <section className="form-card account-verification-card" id="verifikasi-wa"><div className="account-card-icon"><i className="fa-brands fa-whatsapp" /></div><h2>Verifikasi Nomor WhatsApp</h2><p><span className="status-pill status-pending">Belum diverifikasi</span></p><p>Wajib verifikasi nomor WhatsApp menggunakan kode OTP sebelum mengajukan booking.</p><a className="button button-primary" href={routeHref('whatsapp')}>Verifikasi Nomor WA <i className="fa-solid fa-arrow-right" /></a></section>}
      {customer.role !== 'admin' && customer.status_kyc !== 'terverifikasi' && <section className="form-card account-verification-card" id="verifikasi"><div className="account-card-icon light"><i className="fa-solid fa-user-shield" /></div><h2>Verifikasi e-KTP &amp; Wajah</h2><p><span className={`status-pill ${customer.status_kyc === 'ditolak' ? 'status-rejected' : 'status-pending'}`}>{verificationLabel}</span></p>{customer.status_kyc === 'menunggu' ? <><p>Pengajuan e-KTP &amp; wajah Anda sedang menunggu peninjauan admin.</p><a className="button button-light-blue" href={routeHref('kyc')}>Lihat status verifikasi <i className="fa-solid fa-arrow-right" /></a></> : <><p>Lakukan verifikasi e-KTP dan wajah di halaman verifikasi untuk mengaktifkan fitur booking.</p>{customer.status_kyc === 'ditolak' && customer.catatan_kyc && <p><b>Catatan admin:</b> {customer.catatan_kyc}</p>}<a className="button button-primary" href={routeHref('kyc')}>Verifikasi Wajah &amp; e-KYC <i className="fa-solid fa-arrow-right" /></a></>}</section>}

      <details className="account-settings-dropdown" id="pengaturan-akun"><summary className="account-settings-summary"><span className="account-settings-summary-icon"><i className="fa-solid fa-sliders" /></span><span className="account-settings-summary-copy"><b>Pengaturan akun</b><small>Informasi pribadi, foto profil, dan kontak</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-grid"><ProfileEditor customer={customer} onSave={(updated) => { setCustomer(updated); setSessionCustomer(updated); }} /><article className="form-card account-form-card"><span className="account-card-icon light"><i className="fa-solid fa-shield-halved" /></span><h2>Keamanan akun</h2><p>Jaga kerahasiaan kata sandi dan jangan bagikan kode masuk kepada orang lain.</p><p>Jika perlu bantuan akses akun, hubungi admin iGadget Phone.</p><a className="button button-light-blue" href={routeHref('home')}>Kembali ke beranda</a></article></div></div></details>

      <details className="account-settings-dropdown" id="pengaturan-sistem" style={{ marginTop: 17 }}><summary className="account-settings-summary"><span className="account-settings-summary-icon system-summary-icon"><i className="fa-solid fa-gear" /></span><span className="account-settings-summary-copy"><b>Pengaturan sistem</b><small>Bahasa, tema tampilan, dan preferensi lainnya</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="sys-settings-grid"><div className="form-card account-form-card" style={{ margin: 0 }}><span className="account-card-icon"><i className="fa-solid fa-globe" /></span><h2>Bahasa &amp; Tema</h2><p>Sesuaikan tampilan dan bahasa aplikasi sesuai kenyamanan Anda.</p><label className="sys-language-label">Bahasa aplikasi<span className="sys-lang-control"><button type="button" className="sys-lang-trigger" aria-haspopup="listbox" aria-expanded={languageOpen} onClick={toggleLanguageMenu}><span>{prefs.lang === 'en' ? 'English' : 'Bahasa Indonesia'}</span><i className="fa-solid fa-chevron-down" /></button>{languageVisible && <span className={`sys-lang-menu ${languageClosing ? 'is-closing' : 'is-opening'}`}><button type="button" role="option" aria-selected={prefs.lang === 'id'} onClick={() => { savePrefs({ lang: 'id' }); toggleLanguageMenu(); }}>Bahasa Indonesia</button><button type="button" role="option" aria-selected={prefs.lang === 'en'} onClick={() => { savePrefs({ lang: 'en' }); toggleLanguageMenu(); }}>English</button></span>}</span></label><div className="sys-theme-group"><span className="sys-field-label">Tema tampilan</span><div className="sys-theme-options" role="radiogroup" aria-label="Pilih tema">{[['default','fa-circle-half-stroke','Default'],['light','fa-sun','Terang'],['dark','fa-moon','Gelap']].map(([theme,icon,label]) => <button key={theme} type="button" className={`sys-theme-btn ${prefs.theme === theme ? 'is-active' : ''}`} aria-checked={prefs.theme === theme} role="radio" onClick={() => savePrefs({ theme })}><i className={`fa-solid ${icon}`} /><span>{label}</span></button>)}</div></div></div><div className="form-card account-form-card" style={{ margin: 0 }}><span className="account-card-icon light"><i className="fa-solid fa-sliders" /></span><h2>Preferensi lainnya</h2><p>Pengaturan tambahan untuk notifikasi dan performa halaman.</p><label className="sys-toggle-row"><span><b>Notifikasi promo &amp; status</b><small>Tampilkan penanda info promo aktif di header</small></span><input type="checkbox" checked={prefs.notif} onChange={(event) => savePrefs({ notif: event.target.checked })} /></label><label className="sys-toggle-row"><span><b>Mode hemat animasi</b><small>Kurangi efek transisi untuk perangkat lebih ringan</small></span><input type="checkbox" checked={prefs.compact} onChange={(event) => savePrefs({ compact: event.target.checked })} /></label><p className="sys-save-status" aria-live="polite">{savedNotice}</p></div></div></div></details>

      <details className="account-history-dropdown" id="riwayat"><summary className="account-history-summary"><span className="account-settings-summary-icon history-summary-icon"><i className="fa-solid fa-clock-rotate-left" /></span><span className="account-settings-summary-copy"><b>{customer.role === 'admin' ? 'Booking terbaru' : 'Riwayat booking'}</b><small>{customer.role === 'admin' ? 'Pengajuan pelanggan yang tercatat di sistem' : 'Daftar pengajuan dan status rental Anda'}</small></span><span className="history-count">{bookings.length}</span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-history-content"><section className="history-section account-history-section">{bookings.length ? <div className="table-wrap"><table><thead><tr><th>Kode booking</th>{customer.role === 'admin' && <th>Pelanggan</th>}<th>Unit &amp; lokasi</th><th>Jadwal</th><th>Total</th><th>Status</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.id}><td><b>{booking.booking_code}</b><small>{dateText(booking.created_at)}</small></td>{customer.role === 'admin' && <td>{booking.renter_name}<small>{booking.renter_phone}</small></td>}<td>{booking.unit_name}<small>{booking.district}{booking.village ? ` · ${booking.village}` : ''} · {deliveryText(booking.delivery_method)}{booking.shipping_fee > 0 ? ` (Ongkir ${rupiah(booking.shipping_fee)})` : ''}</small></td><td>{dateText(booking.start_date)}{booking.start_time ? ` · ${String(booking.start_time).slice(0,5)}` : ''}<small>{booking.duration_value} {booking.duration_unit === 'hour' ? 'jam' : 'hari'}{booking.bonus_duration_value ? ` + bonus ${booking.bonus_duration_value} ${booking.bonus_duration_unit === 'hour' ? 'jam' : 'hari'}` : ''}</small></td><td>{rupiah(booking.estimated_total)}<small>{paymentText(booking.payment_method)} · {booking.payment_status === 'paid' ? 'Lunas' : 'Belum bayar'}{booking.discount_amount > 0 ? ` · Diskon ${rupiah(booking.discount_amount)}` : ''}{customer.role !== 'admin' && booking.payment_method === 'qris' && booking.payment_status !== 'paid' && <> · <a href={routeHref('qris', { code: booking.booking_code })}>Bayar QRIS</a></>}</small></td><td><span className={`status-pill status-${booking.status}`}>{booking_status(booking.status)}</span></td></tr>)}</tbody></table></div> : <div className="empty-state account-empty-history"><i className="fa-regular fa-calendar" /><h2>{customer.role === 'admin' ? 'Belum ada booking masuk' : 'Belum ada booking'}</h2><p>{customer.role === 'admin' ? 'Booking pelanggan akan tercatat di sini.' : 'Booking yang Anda ajukan akan muncul di sini.'}</p>{customer.role !== 'admin' && <a className="button button-primary" href={routeHref('units')}>Jelajahi unit</a>}</div>}</section></div></details>

      <details className="account-settings-dropdown account-info-dropdown"><summary className="account-settings-summary"><span className="account-settings-summary-icon about-summary-icon"><i className="fa-solid fa-circle-info" /></span><span className="account-settings-summary-copy"><b>Tentang iGadget Phone</b><small>Layanan rental iPhone di Sumenep</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-about-content"><h2>Rental iPhone lebih praktis</h2><p>iGadget Phone membantu Anda menyewa iPhone untuk liburan, acara, pekerjaan, dan membuat konten di Sumenep.</p><div className="account-about-points"><span><i className="fa-solid fa-mobile-screen-button" /> Pilihan unit iPhone</span><span><i className="fa-solid fa-calendar-check" /> Jadwal rental fleksibel</span><span><i className="fa-solid fa-truck-fast" /> Ambil di outlet atau minta pengantaran</span></div><a className="small-button account-about-link" href={routeHref('units')}>Lihat unit tersedia <i className="fa-solid fa-arrow-right" /></a></div></div></details>
      <details className="account-settings-dropdown account-info-dropdown"><summary className="account-settings-summary"><span className="account-settings-summary-icon help-summary-icon"><i className="fa-regular fa-circle-question" /></span><span className="account-settings-summary-copy"><b>Bantuan</b><small>Jawaban cepat dan kontak dukungan</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-help-content"><details className="account-help-faq"><summary>Bagaimana cara membuat booking?</summary><p>Pilih unit, tentukan jadwal dan durasi, lengkapi lokasi, lalu kirim booking. Statusnya dapat dilihat di menu Riwayat booking.</p></details><details className="account-help-faq"><summary>Bagaimana mengetahui booking disetujui?</summary><p>Buka halaman Booking atau Riwayat booking. Status akan diperbarui setelah admin meninjau pengajuan Anda.</p></details><details className="account-help-faq"><summary>Bagaimana menghubungi admin?</summary><p>Hubungi tim iGadget Phone melalui WhatsApp atau buka pusat bantuan untuk informasi lebih lanjut.</p></details><div className="account-help-actions"><a className="small-button" href={routeHref('help')}><i className="fa-solid fa-book-open" /> Pusat bantuan</a><a className="small-button primary-small" href={routeHref('help')}><i className="fa-brands fa-whatsapp" /> Chat WhatsApp</a></div></div></div></details>
      <details className="account-logout-dropdown" id="keluar-akun"><summary className="account-settings-summary"><span className="account-settings-summary-icon logout-summary-icon"><i className="fa-solid fa-arrow-right-from-bracket" /></span><span className="account-settings-summary-copy"><b>Keluar dari akun</b><small>Akhiri sesi atau ganti ke akun lain</small></span><i className="fa-solid fa-chevron-down account-settings-chevron" /></summary><div className="account-settings-content"><div className="account-logout-panel"><p>Yakin ingin keluar dari sesi saat ini? Anda dapat masuk kembali kapan saja.</p><button className="logout-cta-button" type="button" disabled={busy} onClick={logout}><i className="fa-solid fa-arrow-right-from-bracket" /><span>{busy ? 'Keluar...' : 'Keluar sekarang'}</span></button></div>{error && <p className="form-error" role="alert">{error}</p>}</div></details>
    </>}
  </main></SiteShell>;
}

function ProfileEditor({ customer, onSave }) {
  const [profileMessage, setProfileMessage] = useState('');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(customer.profile_photo ? assetUrl(customer.profile_photo) : '');
  const [fileLabel, setFileLabel] = useState('Klik untuk memilih foto (JPG, PNG, atau WebP)');
  const [changePhoneOpen, setChangePhoneOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  function previewFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileLabel(`Foto baru siap disimpan (${file.name}). Klik "Simpan perubahan".`);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setProfileMessage('');
    try {
      const result = await authApi.updateProfile(new FormData(event.currentTarget));
      onSave(result.data);
      if (result.data.profile_photo) { setPreview(assetUrl(result.data.profile_photo)); setFileLabel('Foto profil tersimpan.'); }
      setProfileMessage('Profil tersimpan.');
    } catch (error) { setProfileMessage(error.message); }
    finally { setBusy(false); }
  }
  async function sendPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.sendOtp(newPhone);
      setOtpSent(true); setDevOtp(result.dev_otp || ''); setPhoneMessage(result.message);
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  async function verifyPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.verifyOtp(otp);
      onSave(result.data); setNewPhone(''); setOtp(''); setOtpSent(false); setDevOtp(''); setChangePhoneOpen(false);
      setPhoneMessage('Nomor WhatsApp berhasil disimpan dan diverifikasi.');
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  return <>
    <form className="form-card account-form-card" onSubmit={submit} encType="multipart/form-data">
      <span className="account-card-icon"><i className="fa-regular fa-id-card" /></span><h2>Informasi pribadi</h2><p>Perbarui nama dan foto profil akun Anda.</p>
      <label className="profile-upload-card" htmlFor="profilePhotoUpload"><input id="profilePhotoUpload" className="profile-photo-input-hidden" type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" onChange={previewFile} /><span className="profile-upload-avatar-wrap">{preview ? <img className="profile-photo-preview" src={preview} alt="Foto profil Anda" /> : <span className="profile-photo-preview profile-photo-placeholder"><i className="fa-regular fa-user" /></span>}<span className="profile-avatar-badge" aria-hidden="true"><i className="fa-solid fa-camera" /></span></span><span className="profile-upload-info"><b>Ubah Foto Profil</b><small>{fileLabel}</small><span className="profile-upload-cta"><i className="fa-solid fa-cloud-arrow-up" /> Pilih Foto Baru</span></span></label>
      <label>Nama lengkap<input name="full_name" defaultValue={customer.full_name} required maxLength="120" /></label>
      <label>Username<input value={customer.username} disabled readOnly /></label>
      {customer.role !== 'admin' && <label>Nomor WhatsApp<input value={customer.phone || 'Belum ditambahkan'} disabled readOnly /></label>}
      {profileMessage && <p className={profileMessage === 'Profil tersimpan.' ? 'notice notice-success' : 'form-error'} role="status">{profileMessage}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan perubahan'}</button>
    </form>
    {customer.role !== 'admin' && <section className="form-card account-form-card account-wa-change-card">
      <span className="account-card-icon light"><i className="fa-brands fa-whatsapp" /></span><h2>Nomor WhatsApp</h2>
      <p>{customer.wa_verified ? 'Nomor saat ini sudah diverifikasi.' : 'Verifikasi nomor WhatsApp untuk mengaktifkan booking.'}</p>
      <div className="account-wa-current"><span>Nomor terdaftar</span><b>{customer.phone || 'Belum ditambahkan'}</b><small>{customer.wa_verified ? 'Terverifikasi' : 'Belum terverifikasi'}</small></div>
      {!changePhoneOpen ? <button className="button button-light-blue" type="button" onClick={() => { setChangePhoneOpen(true); setNewPhone(customer.wa_verified ? '' : customer.phone || ''); setPhoneMessage(''); }}>Ganti nomor WhatsApp</button> : <>
        <form className="flow-form account-wa-change-form" onSubmit={sendPhoneCode}><label>Nomor WhatsApp baru<input type="tel" inputMode="tel" autoComplete="tel" required value={newPhone} onChange={(event) => setNewPhone(event.target.value)} placeholder="08xxxxxxxxxx" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Mengirim...' : 'Kirim kode OTP'}</button></form>
        {otpSent && <form className="flow-form account-wa-change-form" onSubmit={verifyPhoneCode}><label>Kode OTP<input required inputMode="numeric" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digit kode" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Memverifikasi...' : 'Verifikasi dan simpan nomor'}</button></form>}
        {devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}
        <button className="button button-quiet" type="button" onClick={() => { setChangePhoneOpen(false); setOtpSent(false); setOtp(''); setDevOtp(''); setPhoneMessage(''); }}>Batal</button>
      </>}
      {phoneMessage && <p className={phoneMessage.includes('berhasil') ? 'notice notice-success' : 'notice-box'} role="status">{phoneMessage}</p>}
    </section>}
  </>;
}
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

let kycFaceApiPromise;
async function loadKycFaceApi(withRecognition = false) {
  if (!window.faceapi) {
    if (!kycFaceApiPromise) kycFaceApiPromise = new Promise((resolve, reject) => {
      const current = document.querySelector('script[data-ig-face-api]');
      if (current) { if (current.dataset.loaded === 'true' && window.faceapi) resolve(); else { current.addEventListener('load', resolve, { once: true }); current.addEventListener('error', reject, { once: true }); } return; }
      const script = document.createElement('script'); script.dataset.igFaceApi = 'true'; script.src = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
      script.onload = () => { script.dataset.loaded = 'true'; resolve(); }; script.onerror = () => reject(new Error('Library pemeriksaan wajah tidak dapat dimuat.')); document.head.appendChild(script);
    });
    try { await kycFaceApiPromise; } catch (error) { kycFaceApiPromise = null; throw error; }
  }
  const api = window.faceapi;
  const modelPath = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
  await Promise.all([
    api.nets.ssdMobilenetv1.isLoaded ? Promise.resolve() : api.nets.ssdMobilenetv1.loadFromUri(modelPath),
    api.nets.faceLandmark68Net.isLoaded ? Promise.resolve() : api.nets.faceLandmark68Net.loadFromUri(modelPath),
    ...(withRecognition ? [api.nets.faceRecognitionNet.isLoaded ? Promise.resolve() : api.nets.faceRecognitionNet.loadFromUri(modelPath)] : []),
  ]);
  return api;
}

let kycOcrPromise;
async function loadKycOcr() {
  if (!window.Tesseract) {
    if (!kycOcrPromise) kycOcrPromise = new Promise((resolve, reject) => {
      const current = document.querySelector('script[data-ig-tesseract]');
      if (current) { if (current.dataset.loaded === 'true' && window.Tesseract) resolve(); else { current.addEventListener('load', resolve, { once: true }); current.addEventListener('error', reject, { once: true }); } return; }
      const script = document.createElement('script'); script.dataset.igTesseract = 'true'; script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload = () => { script.dataset.loaded = 'true'; resolve(); }; script.onerror = () => reject(new Error('Library OCR tidak dapat dimuat.')); document.head.appendChild(script);
    });
    try { await kycOcrPromise; } catch (error) { kycOcrPromise = null; throw error; }
  }
  return window.Tesseract;
}

function KycCamera({ mode, onClose, onCapture }) {
  const videoRef = useRef(null);
  const captureRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState(mode === 'selfie' ? 'Menyiapkan selfie…' : 'Posisikan e-KTP di bingkai.');
  const [error, setError] = useState('');
  const [livePassed, setLivePassed] = useState(false);
  useEffect(() => {
    let active = true;
    let stream;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Gunakan HTTPS atau localhost dan izinkan kamera.');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mode === 'ktp' ? 'environment' : 'user' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        const video = videoRef.current;
        if (!video) throw new Error('Tampilan kamera belum siap. Tutup lalu buka kamera kembali.');
        video.srcObject = stream;
        await video.play();
        if (!video.videoWidth) {
          await new Promise((resolve, reject) => {
            const cleanup = () => {
              window.clearTimeout(timeout);
              video.removeEventListener('loadedmetadata', checkReady);
              video.removeEventListener('loadeddata', checkReady);
              video.removeEventListener('error', fail);
            };
            const checkReady = () => {
              if (!video.videoWidth) return;
              cleanup();
              resolve();
            };
            const fail = () => { cleanup(); reject(new Error('Kamera tidak menghasilkan gambar. Tutup lalu buka kembali kamera.')); };
            const timeout = window.setTimeout(fail, 10000);
            video.addEventListener('loadedmetadata', checkReady);
            video.addEventListener('loadeddata', checkReady);
            video.addEventListener('error', fail);
            checkReady();
          });
        }
        if (!active) return;
        setReady(true);
        if (mode !== 'selfie') return;
        try {
          setStatus('Lihat kamera.');
          const api = await loadKycFaceApi(false);
          let phase = 'center'; let baseline = 0; let centerCount = 0; let openEyeBaseline = 0; let blinkDetected = false; let stillCount = 0;
          const distance2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
          const eyeRatio = (points, start) => {
            const width = distance2d(points[start], points[start + 3]);
            return width ? (distance2d(points[start + 1], points[start + 5]) + distance2d(points[start + 2], points[start + 4])) / (2 * width) : 0;
          };
          while (active && phase !== 'countdown') {
            await wait(140);
            if (!active || videoRef.current?.readyState < 2) continue;
            const detections = await api.detectAllFaces(videoRef.current, new api.SsdMobilenetv1Options({ minConfidence: 0.4 })).withFaceLandmarks();
            if (!active) break;
            if (detections.length !== 1) { setStatus(detections.length ? 'Satu wajah saja.' : 'Posisikan wajah di tengah.'); continue; }
            const face = detections[0];
            const ratio = (face.landmarks.positions[30].x - face.detection.box.x) / face.detection.box.width;
            const points = face.landmarks.positions;
            const eyesOpen = (eyeRatio(points, 36) + eyeRatio(points, 42)) / 2;
            if (phase === 'center') {
              baseline = (baseline * centerCount + ratio) / (centerCount + 1);
              openEyeBaseline = (openEyeBaseline * centerCount + eyesOpen) / (centerCount + 1);
              centerCount += 1;
              setStatus('Posisikan wajah di tengah dan tatap kamera.');
              if (centerCount >= 7) { phase = 'blink'; setStatus('Kedipkan mata satu kali.'); }
            } else if (phase === 'blink') {
              if (openEyeBaseline > 0.08 && eyesOpen < openEyeBaseline * 0.68) { phase = 'blink-open'; blinkDetected = true; setStatus('Bagus. Buka mata dan tatap kamera.'); }
            } else if (phase === 'blink-open') {
              if (eyesOpen > openEyeBaseline * 0.82) { phase = 'still'; setStatus('Diam dan tatap kamera.'); }
            } else if (phase === 'still') {
              if (eyesOpen > openEyeBaseline * 0.78 && Math.abs(ratio - baseline) < 0.07) stillCount += 1;
              else stillCount = 0;
              if (stillCount >= 7 && blinkDetected) { phase = 'countdown'; break; }
            }
          }
          if (active && phase === 'countdown') {
            for (const count of ['3', '2', '1']) { setStatus(`Foto diambil dalam ${count}…`); await wait(1000); if (!active) break; }
            if (active) { setLivePassed(true); setStatus('Mengambil foto…'); captureRef.current?.(true); }
          }
        } catch (faceError) {
          if (active) { setError('Pemeriksaan gagal. Tutup kamera lalu coba lagi.'); setStatus('Coba lagi.'); }
        }
      } catch (cameraError) { if (active) { setReady(false); setError(cameraError.name === 'NotAllowedError' ? 'Izin kamera belum diberikan. Izinkan kamera untuk situs ini, lalu buka ulang kamera.' : cameraError.message || 'Kamera tidak tersedia.'); } }
    }
    start();
    return () => { active = false; stream?.getTracks().forEach((track) => track.stop()); };
  }, [mode]);
  async function capture(liveOverride = livePassed) {
    const video = videoRef.current;
    if (!video?.videoWidth) { setError('Kamera belum siap. Tunggu sampai pratinjau kamera terlihat, lalu coba lagi.'); return; }
    const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) { setError('Kamera tidak dapat mengambil gambar di perangkat ini.'); return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) { setError('Foto tidak berhasil diambil. Coba lagi.'); return; }
    onCapture(new File([blob], `${mode === 'ktp' ? 'foto-ktp' : 'selfie'}-${Date.now()}.jpg`, { type: 'image/jpeg' }), mode, mode === 'selfie' && liveOverride);
  }
  captureRef.current = capture;
  return <section className={`kyc-camera-panel is-${mode}`} role="dialog" aria-modal="true" aria-label={mode === 'ktp' ? 'Kamera e-KTP' : 'Kamera selfie'}>
    <div className="kyc-camera-view"><video ref={videoRef} playsInline muted className={mode === 'selfie' ? 'is-mirrored' : ''}/><div className={`kyc-camera-guide guide-${mode}`} aria-hidden="true"><span/></div>{!ready && !error && <div className="kyc-camera-loading"><i className="fa-solid fa-spinner fa-spin"/> Membuka kamera…</div>}</div>
    <p className="kyc-camera-status" role="status">{status}</p>
    {error && <p className="notice-box" role="alert">{error}</p>}
    <div className="kyc-camera-actions"><button className="button button-quiet" type="button" onClick={onClose}>Tutup kamera</button>{mode === 'ktp' ? <button className="button button-primary" type="button" disabled={!ready} onClick={() => capture()}>Ambil foto e-KTP</button> : <span className="kyc-camera-auto"><i className={livePassed ? 'fa-solid fa-circle-check' : 'fa-solid fa-spinner fa-spin'}/>{livePassed ? 'Selfie tersimpan otomatis' : 'Selfie diambil otomatis setelah gerakan cocok'}</span>}</div>
  </section>;
}

function KycPage() {
  const [customer, setCustomer] = useState(null);
  const [kyc, setKyc] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState(null);
  const [matching, setMatching] = useState(false);
  const [kycStep, setKycStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [ktpPreview, setKtpPreview] = useState('');
  const [selfiePreview, setSelfiePreview] = useState('');
  const [ktpFile, setKtpFile] = useState(null);
  const [ktpSaved, setKtpSaved] = useState(false);
  const [ktpSaving, setKtpSaving] = useState(false);
  const [selfieFile, setSelfieFile] = useState(null);
  const [cameraMode, setCameraMode] = useState('');
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrComplete, setOcrComplete] = useState(false);
  const [nikValue, setNikValue] = useState('');
  const [nameValue, setNameValue] = useState('');
  const [phoneValue, setPhoneValue] = useState('');
  const [birthPlaceValue, setBirthPlaceValue] = useState('');
  const [birthDateValue, setBirthDateValue] = useState('');
  const [maritalStatusValue, setMaritalStatusValue] = useState('');
  const [districtValue, setDistrictValue] = useState('');
  const [addressValue, setAddressValue] = useState('');
  const [livenessPassed, setLivenessPassed] = useState(false);
  const [consented, setConsented] = useState(false);
  const ktpSavePromiseRef = useRef(null);
  useEffect(() => {
    let active = true;
    Promise.all([authApi.current(), authApi.kycStatus()]).then(([account, result]) => {
      if (!active) return;
      setCustomer(account.data); setKyc(result.data); setNikValue(result.data.nik || ''); setNameValue(result.data.full_name || account.data.full_name || ''); setPhoneValue(result.data.phone || account.data.phone || ''); setBirthPlaceValue(result.data.birth_place || ''); setBirthDateValue(result.data.birth_date || ''); setMaritalStatusValue(result.data.marital_status || ''); setDistrictValue(result.data.kecamatan || ''); setAddressValue(result.data.alamat || ''); setLivenessPassed(false);
      setKycStep(result.data.draft_step === 'review' ? 4 : result.data.draft_step === 'selfie' ? 3 : result.data.draft_step === 'ocr' ? 2 : 1);
      setKtpSaved(!!result.data.has_ktp);
      setOcrComplete(!!result.data.ocr_completed); setConsented(!!result.data.kyc_consent_at);
      if (result.data.has_ktp && !['menunggu', 'terverifikasi'].includes(result.data.status_kyc)) {
        authApi.kycMedia('ktp').then(async (response) => {
          if (!response.ok) throw new Error('Foto e-KTP tersimpan, tetapi belum dapat dibuka.');
          const blob = await response.blob(); const file = new File([blob], 'foto-ktp-tersimpan.jpg', { type: blob.type || 'image/jpeg' });
          if (!active) return;
          setKtpFile(file); setKtpPreview(URL.createObjectURL(blob));
          if (!result.data.ocr_completed) processKtpOcr(file);
        }).catch((error) => { if (active) setMessage(error.message); });
      }
    }).catch((error) => { if (active) setMessage(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => () => { if (ktpPreview) URL.revokeObjectURL(ktpPreview); }, [ktpPreview]);
  useEffect(() => () => { if (selfiePreview) URL.revokeObjectURL(selfiePreview); }, [selfiePreview]);
  function extractKtpFields(text) {
    const normalized = text.toUpperCase().replace(/[OQ]/g, '0').replace(/[IL|]/g, '1');
    const nik = normalized.match(/\b\d{16}\b/)?.[0] || normalized.match(/NIK[^\d]*(\d[\d\s]{14,22})/i)?.[1]?.replace(/\D/g, '').slice(0,16) || '';
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const valueAfter = (pattern) => {
      const index = lines.findIndex((line) => pattern.test(line));
      if (index < 0) return '';
      const inline = lines[index].replace(pattern, '').replace(/^\s*[:.\-]?\s*/, '').trim();
      return inline || lines[index + 1] || '';
    };
    const nameLine = lines.findIndex((line) => /^NAMA\s*[:.]?/i.test(line));
    const name = nameLine >= 0 ? (lines[nameLine].replace(/^NAMA\s*[:.]?\s*/i, '').trim() || lines[nameLine + 1] || '') : '';
    if (nik) setNikValue(nik);
    if (name) setNameValue(name.replace(/[^\p{L}\s.'-]/gu, '').trim().slice(0,120));
    const birth = valueAfter(/TEMPAT\s*[/|]?\s*TGL\s*LAHIR\s*[:.]?/i);
    if (birth) {
      const dateMatch = birth.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
      const city = birth.replace(/\d{1,2}[./-]\d{1,2}[./-]\d{4}/, '').replace(/[,:-]+$/, '').trim();
      if (city) setBirthPlaceValue(city.slice(0,80));
      if (dateMatch) {
        const isoDate = `${dateMatch[3]}-${dateMatch[2].padStart(2,'0')}-${dateMatch[1].padStart(2,'0')}`;
        const parsedDate = new Date(`${isoDate}T00:00:00Z`);
        if (!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0,10) === isoDate) setBirthDateValue(isoDate);
      }
    }
    const district = valueAfter(/KECAMATAN\s*[:.]?/i);
    if (district) setDistrictValue(district.slice(0,60));
    const address = valueAfter(/ALAMAT\s*[:.]?/i);
    if (address) setAddressValue(address.slice(0,255));
    const marital = valueAfter(/STATUS\s*PERKAWINAN\s*[:.]?/i);
    if (marital) setMaritalStatusValue(marital.slice(0,30));
  }
  async function processKtpOcr(file) {
    setOcrStatus('Membaca teks e-KTP…'); setOcrText(''); setOcrComplete(false);
    let worker;
    try {
      const tesseract = await loadKycOcr();
      worker = await tesseract.createWorker('ind', 1, { langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/ind@1.0.0/4.0.0_best_int', gzip: true });
      const result = await worker.recognize(file);
      setOcrText(result.data.text || ''); extractKtpFields(result.data.text || '');
      setOcrComplete(true);
      setOcrStatus('Hasil OCR sudah dimasukkan sebagai saran. Cocokkan lagi dengan e-KTP sebelum mengirim.');
    } catch (error) { setOcrStatus('OCR gagal dimuat. Isi data secara manual untuk melanjutkan, atau coba pembacaan ulang.'); }
    finally { try { await worker?.terminate(); } catch {} }
  }
  async function persistKtpDraft(file) {
    if (ktpSavePromiseRef.current) return ktpSavePromiseRef.current;
    const data = new FormData(); data.set('stage', 'ktp'); data.set('ktp_file', file);
    setKtpSaving(true); setKtpSaved(false);
    const savePromise = authApi.saveKycDraft(data)
      .then((result) => { setKyc((current) => ({ ...current, ...result.data })); setKtpSaved(true); return result; })
      .catch((error) => { setKtpSaved(false); throw error; })
      .finally(() => { ktpSavePromiseRef.current = null; setKtpSaving(false); });
    ktpSavePromiseRef.current = savePromise;
    return savePromise;
  }
  async function onCameraCapture(file, mode, live) {
    const preview = URL.createObjectURL(file);
    if (mode === 'ktp') {
      setKtpFile(file); setKtpPreview(preview); setKtpSaved(false); setSelfieFile(null); setSelfiePreview(''); setLivenessPassed(false); setScore(null); setKycStep(2); setCameraMode(''); setMessage('Menyimpan foto e-KTP...');
      try { await persistKtpDraft(file); setMessage('Foto e-KTP tersimpan. Membaca teks kartu...'); processKtpOcr(file); }
      catch (error) { setMessage(`Foto e-KTP belum tersimpan ke server: ${error.message} Ambil ulang atau buka kembali kamera untuk mencoba lagi.`); }
    }
    else {
      if (!live) { URL.revokeObjectURL(preview); setMessage('Tantangan kedip belum selesai. Ulangi selfie untuk melanjutkan.'); return; }
      setSelfieFile(file); setSelfiePreview(preview); setLivenessPassed(true); setScore(null); setKycStep(4); setCameraMode(''); setBusy(true); setMessage('Menyimpan selfie dan mengirim pengajuan...');
      try {
        const data = new FormData(); data.set('stage', 'selfie'); data.set('selfie_file', file); data.set('liveness_passed', 'true');
        data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue); data.set('birth_place', birthPlaceValue); data.set('birth_date', birthDateValue); data.set('marital_status', maritalStatusValue); data.set('kecamatan', districtValue); data.set('alamat', addressValue);
        const result = await authApi.saveKycDraft(data); setCustomer(result.data); setKyc((current) => ({ ...current, ...result.data })); setMessage('Pengajuan terkirim. Menunggu pemeriksaan admin kurang dari 24 jam.');
      } catch (error) { setMessage(`Selfie belum terkirim: ${error.message} Foto tetap tersimpan di perangkat ini. Gunakan tombol kirim ulang untuk mencoba lagi.`); }
      finally { setBusy(false); }
    }
  }
  async function continueFromOcr() {
    if (!ktpFile) { setMessage('Ambil foto e-KTP terlebih dahulu.'); return; }
    if (nikValue.length !== 16 || !nameValue.trim() || !phoneValue.trim() || !districtValue.trim() || !addressValue.trim()) { setMessage('Periksa NIK, nama, nomor WhatsApp, kecamatan, dan alamat terlebih dahulu.'); return; }
    if (!consented) { setMessage('Setujui pemrosesan data identitas untuk menyimpan dan melanjutkan.'); return; }
    setBusy(true); setMessage('Menyimpan hasil OCR dan data yang sudah diperiksa...');
    try {
      if (!ktpSaved) { setMessage('Menyimpan foto e-KTP terlebih dahulu...'); await persistKtpDraft(ktpFile); }
      const data = new FormData(); data.set('stage', 'ocr'); data.set('kyc_consent', 'true'); data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue); data.set('birth_place', birthPlaceValue); data.set('birth_date', birthDateValue); data.set('marital_status', maritalStatusValue); data.set('kecamatan', districtValue); data.set('alamat', addressValue);
      let result;
      try { result = await authApi.saveKycDraft(data); }
      catch (error) {
        if (!/simpan foto e-ktp terlebih dahulu/i.test(error.message)) throw error;
        setMessage('Foto e-KTP belum terbaca server. Menyimpan ulang sebelum melanjutkan...');
        await persistKtpDraft(ktpFile);
        result = await authApi.saveKycDraft(data);
      }
      setKyc((current) => ({ ...current, ...result.data })); setMessage('Data tersimpan otomatis.'); setKycStep(3);
    } catch (error) { setMessage(`Data belum tersimpan: ${error.message}`); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (kycStep !== 4 || !ktpFile || !selfieFile || !livenessPassed) throw new Error('Selesaikan foto e-KTP, OCR, tantangan selfie, dan pencocokan sesuai urutan.');
      if (score === null) throw new Error('Jalankan pemeriksaan awal wajah sebelum mengirim pengajuan.');
      const data = new FormData(event.currentTarget);
      if (!ktpFile || !selfieFile) throw new Error('Ambil foto e-KTP dan selfie menggunakan kamera sebelum mengirim.');
      data.set('ktp_file', ktpFile);
      data.set('selfie_file', selfieFile);
      data.set('liveness_passed', livenessPassed ? 'true' : 'false');
      data.set('ocr_completed', ocrComplete ? 'true' : 'false');
      data.set('birth_place', birthPlaceValue);
      data.set('birth_date', birthDateValue);
      data.set('marital_status', maritalStatusValue);
      data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue);
      data.set('kecamatan', districtValue); data.set('alamat', addressValue);
      if (!data.get('kyc_consent')) throw new Error('Setujui pemrosesan foto sebelum mengirim.');
      data.set('face_score', score === null ? '' : String(score));
      const result = await authApi.submitKyc(data); setCustomer(result.data); setKyc((current) => ({ ...current, ...result.data })); setMessage(result.message);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function compareFaces() {
    if (kycStep !== 4 || !ktpFile || !selfieFile || !livenessPassed) return;
    setMatching(true); setMessage(''); setScore(null);
    try {
      const api = await loadKycFaceApi(true);
      const inspectFace = async (file, label) => {
        if (!file.type.startsWith('image/')) throw new Error(`${label}: pilih berkas gambar yang valid.`);
        const source = URL.createObjectURL(file);
        try {
          const image = new Image(); image.src = source;
          await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
          if (image.naturalWidth < 320 || image.naturalHeight < 240) throw new Error(`${label}: resolusi foto terlalu rendah. Gunakan foto yang lebih besar dan tajam.`);
          const results = await api.detectAllFaces(image, new api.SsdMobilenetv1Options({ minConfidence: 0.4 }))
            .withFaceLandmarks().withFaceDescriptors();
          if (results.length === 0) throw new Error(`${label}: wajah tidak terdeteksi. Pastikan wajah terlihat jelas dan foto tidak buram.`);
          if (results.length > 1) throw new Error(`${label}: terdeteksi ${results.length} wajah. Gunakan foto yang hanya menampilkan satu orang.`);
          const face = results[0];
          const box = face.detection.box;
          if (box.width < 40 || box.height < 40) throw new Error(`${label}: wajah terlalu kecil untuk dibaca. Ambil ulang dengan wajah atau foto e-KTP lebih dekat dan tajam.`);
          if (face.detection.score < 0.4) throw new Error(`${label}: kualitas deteksi wajah rendah. Ambil foto dengan pencahayaan merata.`);
          return face.descriptor;
        } finally { URL.revokeObjectURL(source); }
      };
      const [a,b] = await Promise.all([inspectFace(ktpFile, 'Foto e-KTP'), inspectFace(selfieFile, 'Selfie')]);
      const distance = api.euclideanDistance(a,b);
      // FaceMatcher's conventional 0.6 distance is used only to produce a
      // readable review indicator; it is not a probability or an approval rule.
      const value = Math.round(Math.max(0, Math.min(100, (1 - distance / 0.6) * 100)) * 100) / 100;
      setScore(value);
      setMessage(value > 0
        ? `Pemeriksaan awal selesai. Jarak wajah ${distance.toFixed(3)}; indikator kecocokan ${value}%. Hasil akhir tetap diperiksa admin.`
        : `Pemeriksaan otomatis belum menemukan kecocokan yang meyakinkan. Anda tetap dapat mengirim foto untuk ditinjau manual oleh admin.`);
    } catch (error) {
      const reason = error.message || 'Pemeriksaan wajah gagal.';
      if (/fetch|network|load model|wajah tidak terdeteksi|wajah terlalu kecil|kualitas deteksi wajah rendah/i.test(reason)) {
        setScore(0);
        setMessage(`${reason} Anda tetap dapat mengirim dokumen untuk diperiksa manual oleh admin.`);
      } else setMessage(reason);
    }
    finally { setMatching(false); }
  }
  if (loading) return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Menyiapkan langkah verifikasi</small></div></div><LoadingState label="Memuat verifikasi identitas" variant="form" /></section></main></SiteShell>;
  if (!customer) return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Masuk untuk melanjutkan</small></div></div><h1>Masuk untuk verifikasi identitas.</h1><a className="button button-dark" href={routeHref('login')}>Masuk</a><p>{message}</p></section></main></SiteShell>;
  const status = kyc?.status_kyc || customer.status_kyc || 'belum';
  const canSubmit = status === 'belum' || status === 'ditolak';
  const statusCopy = status === 'terverifikasi'
    ? ['Terverifikasi', 'Identitas Anda sudah diperiksa dan dapat digunakan untuk mengajukan booking.']
    : status === 'menunggu'
      ? ['Menunggu pemeriksaan', 'Dokumen sudah diterima. Admin akan meninjau data dan foto Anda dalam waktu kurang dari 24 jam.']
      : status === 'ditolak'
        ? ['Perlu diperbaiki', kyc?.catatan_kyc || 'Periksa kembali data dan foto, lalu kirim ulang pengajuan.']
        : ['Belum diverifikasi', 'Foto e-KTP dan selfie diambil langsung dari kamera. Hasil OCR dapat keliru, jadi periksa kembali datanya.'];
  const verifyStep = kycStep;
  return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Langkah {Math.min(verifyStep, 4)} dari 4</small></div></div>
    {!canSubmit && <div className={'kyc-status-card is-' + status}><span className="kyc-status-icon"><i className={'fa-solid ' + (status === 'terverifikasi' ? 'fa-circle-check' : status === 'ditolak' ? 'fa-circle-exclamation' : 'fa-clock')}/></span><div><b>{statusCopy[0]}</b><p>{statusCopy[1]}</p></div></div>}
    {canSubmit && <ol className="kyc-progress" aria-label="Tahapan verifikasi"><li className={verifyStep > 1 ? 'is-done' : 'is-active'}><span>{verifyStep > 1 ? <i className="fa-solid fa-check"/> : '1'}</span><b>Foto e-KTP</b></li><li className={verifyStep > 2 ? 'is-done' : verifyStep === 2 ? 'is-active' : ''}><span>{verifyStep > 2 ? <i className="fa-solid fa-check"/> : '2'}</span><b>OCR</b></li><li className={verifyStep > 3 ? 'is-done' : verifyStep === 3 ? 'is-active' : ''}><span>{verifyStep > 3 ? <i className="fa-solid fa-check"/> : '3'}</span><b>Selfie</b></li><li className={verifyStep > 4 ? 'is-done' : verifyStep === 4 ? 'is-active' : ''}><span>{verifyStep > 4 ? <i className="fa-solid fa-check"/> : '4'}</span><b>Terkirim</b></li></ol>}
    {canSubmit && <form className="flow-form kyc-form" onSubmit={(event) => event.preventDefault()} encType="multipart/form-data" noValidate>
      {kycStep === 1 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>01</span><div><b>Foto e-KTP</b><small>Ambil foto kartu asli sebelum melanjutkan.</small></div></div><div className="kyc-example-images"><figure className="kyc-example-card is-wrong"><b className="kyc-example-label">Salah</b><img src={ktpExampleWrong} alt="Contoh foto e-KTP miring dengan pantulan cahaya"/><figcaption><b>Hindari</b><span>Kartu miring, terpotong, silau, atau buram.</span></figcaption></figure><figure className="kyc-example-card is-correct"><b className="kyc-example-label">Benar</b><img src={ktpExampleCorrect} alt="Contoh foto e-KTP lurus di dalam bingkai kamera"/><figcaption><b>Pastikan</b><span>Seluruh kartu masuk bingkai dan terlihat jelas.</span></figcaption></figure></div><div className="kyc-capture-preview">{ktpPreview ? <img src={ktpPreview} alt="Foto e-KTP yang diambil"/> : <span><i className="fa-regular fa-id-card"/><b>Foto belum diambil</b><small>Kamera belakang akan terbuka dalam tampilan penuh.</small></span>}</div><button className="button button-primary kyc-step-primary" type="button" onClick={() => {setMessage('');setCameraMode('ktp')}}>{ktpPreview ? 'Ambil ulang foto e-KTP' : 'Buka kamera e-KTP'}</button>{cameraMode === 'ktp' && <KycCamera mode="ktp" onClose={() => setCameraMode('')} onCapture={onCameraCapture}/>}</section>}
      {kycStep === 2 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>02</span><div><b>OCR dan konfirmasi data</b><small>Periksa hasil baca dan koreksi agar sama persis dengan e-KTP.</small></div></div><div className={ocrComplete ? 'kyc-ocr-result is-complete' : 'kyc-ocr-result is-pending'}><b><i className={ocrComplete ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation'}/> {ocrComplete ? 'Pembacaan selesai' : 'OCR belum selesai'}</b><p>{ocrStatus || 'Hasil OCR hanya saran. Jika ada data yang belum terbaca, isi atau koreksi secara manual sebelum melanjutkan.'}</p>{ocrText && <details><summary>Lihat teks OCR asli</summary><pre>{ocrText}</pre></details>}{!ocrComplete && ktpFile && <button className="small-button" type="button" onClick={() => processKtpOcr(ktpFile)}>Ulangi pembacaan OCR</button>}</div><div className="kyc-data-fields"><label>NIK <small>16 digit</small><input name="nik" inputMode="numeric" pattern="[0-9]{16}" maxLength="16" value={nikValue} onChange={(event) => setNikValue(event.target.value.replace(/\D/g, '').slice(0,16))}/></label><label>Nama lengkap<input name="full_name" value={nameValue} onChange={(event) => setNameValue(event.target.value)} maxLength="120" autoComplete="name"/></label><label>Nomor WhatsApp<input name="phone" type="tel" value={phoneValue} readOnly aria-describedby="kycPhoneHelp"/><small id="kycPhoneHelp">Untuk mengganti nomor, gunakan pengaturan akun dan verifikasi OTP.</small></label><div className="kyc-form-grid"><label>Tempat lahir<input name="birth_place" value={birthPlaceValue} onChange={(event) => setBirthPlaceValue(event.target.value)} maxLength="80"/></label><label>Tanggal lahir<input name="birth_date" type="date" value={birthDateValue} onChange={(event) => setBirthDateValue(event.target.value)}/></label></div><label>Status perkawinan<select name="marital_status" value={maritalStatusValue} onChange={(event) => setMaritalStatusValue(event.target.value)}><option value="">Pilih status perkawinan</option><option>Belum Kawin</option><option>Kawin</option><option>Cerai Hidup</option><option>Cerai Mati</option></select></label><div className="kyc-form-grid"><label>Kecamatan<input name="kecamatan" value={districtValue} onChange={(event) => setDistrictValue(event.target.value)} maxLength="60"/></label><label>Alamat sesuai identitas<input name="alamat" value={addressValue} onChange={(event) => setAddressValue(event.target.value)} maxLength="255"/></label></div></div><label className="kyc-consent"><input type="checkbox" checked={consented} onChange={(event) => setConsented(event.target.checked)}/><span>Saya setuju data e-KTP dan foto selfie diproses untuk verifikasi identitas.</span></label><div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => setKycStep(1)}>Kembali</button><button className="button button-primary" type="button" disabled={busy || ktpSaving} onClick={continueFromOcr}>{ktpSaving ? 'Menyimpan foto e-KTP...' : busy ? 'Menyimpan...' : 'Simpan data & lanjutkan'}</button></div></section>}
      {kycStep === 3 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>03</span><div><b>Verifikasi wajah</b><small>Paskan wajah, kedip sekali, lalu diam. Foto diambil otomatis setelah hitung mundur 3-2-1.</small></div></div><div className="kyc-selfie-intro"><i className="fa-solid fa-face-smile-beam"/><b>Siapkan wajah di tempat terang</b><span>Lepas kacamata hitam dan pastikan hanya wajah Anda yang terlihat.</span></div><div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => setKycStep(2)}>Kembali ke data</button><button className="button button-primary" type="button" onClick={() => {setMessage('');setCameraMode('selfie')}}>Mulai verifikasi wajah</button></div>{cameraMode === 'selfie' && <KycCamera mode="selfie" onClose={() => setCameraMode('')} onCapture={onCameraCapture}/>}</section>}
      {kycStep === 4 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>04</span><div><b>{status === 'menunggu' ? 'Pengajuan terkirim' : 'Foto selfie siap dikirim'}</b><small>Skor wajah tidak menghentikan pengajuan. Admin akan memeriksa foto dan data Anda.</small></div></div><div className="kyc-review-photos"><figure><img src={ktpPreview} alt="e-KTP"/><figcaption>Foto e-KTP tersimpan</figcaption></figure><figure>{selfiePreview ? <img src={selfiePreview} alt="Selfie verifikasi"/> : <div className="kyc-capture-placeholder">Selfie tersimpan di server</div>}<figcaption>Selfie langsung dari kamera</figcaption></figure></div>{status !== 'menunggu' && <div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => {setKycStep(3);setSelfieFile(null);setSelfiePreview('');setLivenessPassed(false)}}>Ambil ulang selfie</button><button className="button button-primary" type="button" disabled={busy || !selfieFile} onClick={() => selfieFile && onCameraCapture(selfieFile, 'selfie', true)}>{busy ? 'Mengirim...' : 'Kirim ulang selfie'}</button></div>}<p className="kyc-privacy-note"><i className="fa-solid fa-lock"/> Foto dan data disimpan untuk pemeriksaan admin dalam waktu kurang dari 24 jam.</p></section>}
    </form>}
    {message && <p className="notice-box" role="status">{message}</p>}
  </section></main></SiteShell>;
}

function HelpPage() {
  const number = (import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, '');
  return <SiteShell><main className="flow-page"><section className="flow-card"><p className="eyebrow">PUSAT BANTUAN</p><h1>Butuh bantuan?</h1><p className="flow-lead">Hubungi admin iGadget Phone untuk memastikan ketersediaan unit, harga, dan jadwal rental.</p>{number ? <a className="button button-dark" href={`https://wa.me/${number}`} target="_blank" rel="noreferrer">Hubungi WhatsApp</a> : <p className="notice-box">Nomor bantuan belum diatur. Silakan perbarui VITE_WHATSAPP_NUMBER pada konfigurasi frontend.</p>}</section></main></SiteShell>;
}

function UnitEditor({ unit, onSave }) {
  const [busy, setBusy] = useState(false);
  return <details className="unit-editor"><summary>{unit ? 'Ubah data' : 'Tambah unit baru'}</summary><form className="flow-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget); form.set('kind','unit'); if (unit) form.set('id',String(unit.id)); try { await onSave(form); } finally { setBusy(false); } }}><label>Nama<input name="name" defaultValue={unit?.name || ''} required maxLength="100" /></label><div className="form-grid"><label>Seri<select name="series" defaultValue={unit?.series || 'Basic'}><option>Basic</option><option>Pro</option></select></label><label>Warna<input name="color" defaultValue={unit?.color || ''} maxLength="50" /></label></div><div className="form-grid"><label>Penyimpanan<input name="storage" defaultValue={unit?.storage || ''} maxLength="30" /></label><label>Stok<input name="stock_quantity" type="number" min="0" defaultValue={unit?.stock_quantity ?? 1} /></label></div><div className="form-grid">{['rate_1h','rate_6h','rate_12h','daily_rate'].map((key) => <label key={key}>{key}<input name={key} type="number" min="0" defaultValue={unit?.[key] ?? 0} /></label>)}</div><label>Deskripsi<textarea name="description" maxLength="500" defaultValue={unit?.description || ''} /></label><label>Foto unit<input name="unit_image" type="file" accept="image/jpeg,image/png,image/webp" /></label><button className="button button-dark" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan unit'}</button></form></details>;
}

function PromoEditor({ promo, onSave }) {
  const [busy, setBusy] = useState(false);
  return <details className="unit-editor"><summary>{promo ? 'Ubah data' : 'Tambah promo baru'}</summary><form className="flow-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget); form.set('kind','promo'); if (promo) form.set('id',String(promo.id)); try { await onSave(form); } finally { setBusy(false); } }}><label>Judul<input name="title" defaultValue={promo?.title || ''} required maxLength="140" /></label><label>Deskripsi<textarea name="description" defaultValue={promo?.description || ''} required maxLength="3000" /></label><div className="form-grid"><label>Jenis<select name="promo_type" defaultValue={promo?.promo_type || 'special'}><option value="discount">Diskon</option><option value="bonus">Bonus</option><option value="special">Spesial</option></select></label><label>Nilai / kode<input name="promo_value" defaultValue={promo?.promo_value || ''} maxLength="80" /></label></div><div className="form-grid"><label>Mulai<input name="starts_on" type="date" defaultValue={promo?.starts_on || ''} /></label><label>Berakhir<input name="ends_on" type="date" defaultValue={promo?.ends_on || ''} /></label></div><button className="button button-dark" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan promo'}</button></form></details>;
}

function AdminPage() {
  return <AdminPageView SiteShell={SiteShell} LoadingState={LoadingState} routeHref={routeHref} RentalTimer={RentalTimer} />;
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
  return <div className={`cookie-consent is-visible ${manage ? 'has-preferences' : ''}`}><div className="cookie-consent-backdrop" /><section className="cookie-dialog" role="dialog" aria-modal="true" aria-labelledby="cookie-title"><div className="cookie-dialog-content"><p className="cookie-eyebrow"><i className="fa-solid fa-shield-halved" /> Preferensi privasi</p><h2 id="cookie-title">Privasi Anda penting bagi kami</h2><p className="cookie-description">Penyimpanan yang diperlukan menjaga fitur utama website tetap berfungsi. Dengan izin Anda, kami dapat menyimpan preferensi seperti bahasa dan tampilan agar tetap sama saat Anda kembali.</p>{manage && <div className="cookie-preferences"><div className="cookie-preference-row"><span><strong>Cookie wajib</strong><small>Diperlukan untuk fungsi dasar website.</small></span><label className="cookie-switch"><input type="checkbox" checked disabled /><span /></label></div><div className="cookie-preference-row"><span><strong>Personalisasi</strong><small>Mengingat preferensi dan pengaturan Anda.</small></span><label className="cookie-switch"><input type="checkbox" checked={personalization} onChange={(event) => setPersonalization(event.target.checked)} /><span /></label></div><div className="cookie-preference-row"><span><strong>Analitik</strong><small>Mengizinkan analitik website saat fitur tersedia.</small></span><label className="cookie-switch"><input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} /><span /></label></div></div>}<div className="cookie-actions"><button className="cookie-button cookie-button-primary" onClick={() => save(true, true)}>Terima Semua</button><button className="cookie-button cookie-button-outline" onClick={() => manage ? save(personalization, analytics) : setManage(true)}>{manage ? 'Simpan Preferensi' : 'Kelola Preferensi'}</button><button className="cookie-button cookie-button-text" onClick={() => save(false, false)}>Tolak Non-Esensial</button></div></div></section></div>;
}

function App() {
  const [route, setRoute] = useState(() => `${window.location.pathname}${window.location.search}${window.location.hash}`);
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
  const view = params.get('view') || ({ beranda: 'home', unit: 'units', promo: 'promos', akun: 'account', 'verifikasi-wa': 'whatsapp', verifikasi: 'kyc', 'bayar-qris': 'qris', bantuan: 'help', admin: 'admin' }[legacyTab] || legacyTab) || 'home';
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
                        : <HomePage />;
  const isAuthView = view === 'login' || view === 'register';
  return <>
    <SiteChrome view={view} visible={!isAuthView} hideHeader={view === 'kyc'} />
    <React.Fragment key={route}>{page}</React.Fragment>
  </>;
}

installLanguageSupport();
createRoot(document.getElementById('root')).render(<DialogProvider><AdminSessionProvider><App /><CookieConsent /></AdminSessionProvider></DialogProvider>);
