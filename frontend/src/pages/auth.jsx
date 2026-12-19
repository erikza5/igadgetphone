import { Icon } from '../icons.jsx';
import * as runtime from '../runtime.jsx';
import '../auth.css';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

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
      {error && <div className="gf-alert danger"><Icon className="fas fa-circle-exclamation" /><span>{error}</span></div>}
      <div className="desktop-auth-kicker"><div><strong>Masuk ke akun iGadget Anda</strong><span>Booking unit, konfirmasi admin, dan riwayat sewa dalam satu sistem.</span></div><Icon className="fas fa-mobile-screen" /></div>
      {view === 'intro' && <div className="auth-view active" data-auth-view="intro"><div className="auth-choice-stack"><button className="choice-btn primary" onClick={() => choose('register')}>Daftar iGadget Phone</button><button className="choice-btn" onClick={() => choose('login')}>Saya sudah punya akun</button></div><div className="desktop-auth-benefits"><span><Icon className="fas fa-camera-retro" />Unit Siap Pakai</span><span><Icon className="fas fa-id-card-clip" />Verifikasi Admin</span><span><Icon className="fas fa-clock-rotate-left" />Pantau Sewa</span></div></div>}
      {view !== 'intro' && <div className="auth-view active">
        <div className="auth-header"><h2>{view === 'register' ? 'Buat Akun Baru' : view === 'forgot' ? 'Lupa Password' : 'Selamat Datang Kembali'}</h2><p>{view === 'register' ? 'Daftar sebagai pelanggan untuk mulai menyewa iPhone.' : view === 'forgot' ? 'Hubungi admin agar akun dapat diverifikasi untuk pemulihan.' : 'Masuk untuk melanjutkan penyewaan iPhone Anda.'}</p></div>
        {view === 'forgot' ? <div className="notice-box">Untuk reset password, silakan hubungi admin iGadget Phone agar akun dapat diverifikasi.</div> : <form onSubmit={submit}>
          {view === 'register' ? <>
            <div className="field-group"><label className="field-label">Nama Lengkap</label><div className="field-wrap"><Icon className="fas fa-id-card field-icon" /><input className="field-input" value={form.full_name} onChange={set('full_name')} placeholder="Nama lengkap Anda" required autoComplete="name" /></div></div>
            <div className="field-group"><label className="field-label">Username</label><div className="field-wrap"><Icon className="fas fa-at field-icon" /><input className="field-input" value={form.username} onChange={set('username')} placeholder="Buat username" minLength="3" required autoComplete="username" /></div></div>
            <div className="field-group"><label className="field-label">Nomor WhatsApp</label><div className="field-wrap"><Icon className="fab fa-whatsapp field-icon" /><input className="field-input" type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="08xxxxxxxxxx" required autoComplete="tel" /></div><small className="field-hint">Nomor ini akan dipakai untuk verifikasi dan masuk ke akun.</small></div>
          </> : <div className="field-group"><label className="field-label">Username atau Nomor WhatsApp</label><div className="field-wrap"><Icon className="fas fa-user field-icon" /><input className="field-input" value={form.identifier} onChange={set('identifier')} placeholder="Masukkan username atau nomor WA" required autoComplete="username" /></div></div>}
          <div className="field-group"><label className="field-label">Password</label><div className="field-wrap"><Icon className="fas fa-lock field-icon" /><input className="field-input" type={showPassword ? 'text' : 'password'} minLength={view === 'register' ? 8 : undefined} value={form.password} onChange={set('password')} placeholder={view === 'register' ? 'Minimal 8 karakter' : 'Masukkan password'} required autoComplete={view === 'register' ? 'new-password' : 'current-password'} /><button type="button" className="toggle-pw" onClick={() => setShowPassword((value) => !value)} aria-label="Tampilkan atau sembunyikan password"><Icon className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} /></button></div></div>
          {view === 'login' && <div className="forgot-link-row"><button className="forgot-password-link" type="button" onClick={() => choose('forgot')}><Icon className="fas fa-key" />Lupa password?</button></div>}
          <button className="btn-auth" disabled={busy}>{busy ? 'Memproses…' : view === 'register' ? 'Daftar Sekarang' : 'Masuk'}</button>
        </form>}
        <p className="auth-link">{view === 'register' ? <>Sudah punya akun? <button onClick={() => choose('login')}>Masuk</button></> : <>Baru di iGadget Phone? <button onClick={() => choose('register')}>Daftar</button></>}</p>
      </div>}
    </section>
  </main>;
}


export default AuthPage;
