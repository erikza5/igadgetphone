import { Icon } from '../icons.jsx';
import { motion } from 'motion/react';
import * as runtime from '../runtime.jsx';
import '../home-carousel.css';
import homeBanner from '../../../assets/img/home-banner.webp';
import homeBannerTwo from '../../../assets/img/banner 2.png';
import homeBannerThree from '../../../assets/img/banner 3.png';
const heroFrames = Object.entries(import.meta.glob('../../../assets/img/hero-frames/frame_*.webp', { eager: true, query: '?url', import: 'default' })).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url);
const { React, useEffect, useRef, useState, assetUrl, getCatalog, rupiah, SiteShell, LoadingState, routeHref } = runtime;

function HomePage() {
  const [catalog, setCatalog] = useState({ units: [], promos: [] });
  const [status, setStatus] = useState('loading');
  const heroRef = useRef(null);
  const pointerGesture = useRef(null);
  const suppressSwipeClick = useRef(false);
  const [activeBanner, setActiveBanner] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [autoplayReset, setAutoplayReset] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getCatalog(controller.signal).then((result) => { setCatalog(result); setStatus('ready'); })
      .catch((error) => { if (error.name !== 'AbortError') setStatus('error'); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (isDragging) return undefined;
    const timer = window.setTimeout(() => setActiveBanner((current) => (current + 1) % 3), 9000);
    return () => window.clearTimeout(timer);
  }, [activeBanner, isDragging, autoplayReset]);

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
    <div className={`home-hero-carousel${isDragging ? ' is-dragging' : ''}`} aria-label="Promosi iGadget Phone" onPointerDown={(event) => { if ((event.button !== 0 && event.pointerType !== 'touch') || event.target.closest('button')) return; pointerGesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, deltaX: 0, axis: '', startedAt: performance.now() }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => { const gesture = pointerGesture.current; if (!gesture || gesture.pointerId !== event.pointerId) return; const deltaX = event.clientX - gesture.startX; const deltaY = event.clientY - gesture.startY; if (!gesture.axis) { if (Math.hypot(deltaX, deltaY) < 8) return; gesture.axis = Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical'; if (gesture.axis === 'horizontal') setIsDragging(true); } if (gesture.axis === 'horizontal') { event.preventDefault(); gesture.deltaX = deltaX; setDragOffset(deltaX); } }} onPointerUp={(event) => { const gesture = pointerGesture.current; if (!gesture || gesture.pointerId !== event.pointerId) return; pointerGesture.current = null; if (gesture.axis === 'horizontal') { const threshold = Math.max(36, event.currentTarget.clientWidth * 0.14); const elapsed = Math.max(1, performance.now() - gesture.startedAt); const velocity = gesture.deltaX / elapsed; const moved = Math.abs(gesture.deltaX) > 8; if (gesture.deltaX < -threshold || (gesture.deltaX < -20 && velocity < -0.55)) setActiveBanner((current) => (current + 1) % 3); else if (gesture.deltaX > threshold || (gesture.deltaX > 20 && velocity > 0.55)) setActiveBanner((current) => (current + 2) % 3); setAutoplayReset((current) => current + 1); if (moved) { suppressSwipeClick.current = true; window.setTimeout(() => { suppressSwipeClick.current = false; }, 400); } } setDragOffset(0); setIsDragging(false); }} onPointerCancel={() => { pointerGesture.current = null; setDragOffset(0); setIsDragging(false); }} onClickCapture={(event) => { if (suppressSwipeClick.current) { event.preventDefault(); event.stopPropagation(); } }}>
      <div className="home-hero-track" style={{ transform: `translate3d(calc(-${activeBanner * 100}% + ${dragOffset}px), 0, 0)`, transition: isDragging ? 'none' : undefined }}>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Jelajahi unit iPhone">
          <img className="home-hero-banner-image" src={homeBanner} alt="Pilihan iPhone untuk disewa di Sumenep lewat iGadget Phone." width="2688" height="1512" fetchPriority="high" decoding="async" />
          <img ref={heroRef} className="home-hero-product-webp" src={heroFrames[0]} alt="" aria-hidden="true" />
        </a>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Cek jadwal sewa iPhone">
          <img className="home-hero-banner-image" src={homeBannerTwo} alt="Sewa iPhone untuk liburan, pekerjaan, atau membuat konten dengan booking online." width="1344" height="756" loading="lazy" decoding="async" />
        </a>
        <a className="home-hero-banner" href={routeHref('units')} aria-label="Lihat promo dan pilihan unit iPhone">
          <img className="home-hero-banner-image" src={homeBannerThree} alt="Pilihan rental iPhone iGadget Phone di Sumenep." width="1344" height="756" loading="lazy" decoding="async" />
        </a>
      </div>
      <div className="home-hero-dots" role="group" aria-label="Pilih banner">
        {[0, 1, 2].map((index) => <button key={`${index}-${autoplayReset}`} type="button" className={`home-hero-dot ${activeBanner === index ? 'is-active' : ''}`} aria-label={`Tampilkan banner ${index + 1}`} aria-pressed={activeBanner === index} onClick={() => { setActiveBanner(index); setAutoplayReset((current) => current + 1); }} />)}
      </div>
    </div>
    <section className="quick-links" aria-label="Akses cepat">
      <motion.a className="quick-card" href={routeHref('units')} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}><span className="quick-icon blue"><Icon className="fa-solid fa-mobile-screen-button" /></span><span><b>Lihat unit</b><small>{catalog.units.length} model iPhone</small></span><Icon className="fa-solid fa-chevron-right quick-arrow" /></motion.a>
      <motion.a className="quick-card" href={routeHref('promos')} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}><span className="quick-icon violet"><Icon className="fa-solid fa-ticket" /></span><span><b>Promo</b><small>{catalog.promos.length ? `${catalog.promos.length} promo aktif` : 'Cek penawaran'}</small></span><Icon className="fa-solid fa-chevron-right quick-arrow" /></motion.a>
    </section>
    <section className="content-section" id="unit"><div className="section-heading"><div><p className="eyebrow">PILIHAN UNTUKMU</p><h2>Unit favorit</h2></div><a className="text-link" href={routeHref('units')}>Lihat semua <Icon className="fa-solid fa-arrow-right" /></a></div>
      {status === 'loading' && <LoadingState label="Memuat unit favorit" compact />}
      {status === 'error' && <div className="empty-inline">Katalog belum dapat dimuat. Coba muat ulang halaman.</div>}
      {status === 'ready' && !catalog.units.length && <div className="empty-inline">Belum ada unit dengan stok tersedia.</div>}
      {status === 'ready' && catalog.units.length > 0 && <div className="unit-grid">{catalog.units.slice(0, 3).map((unit, index) => <motion.article className="unit-card catalog-unit" key={unit.id} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.32, delay: index * 0.06, ease: 'easeOut' }} whileHover={{ y: -3 }}>
        <div className={`unit-visual ${unit.series === 'Pro' ? 'phone-purple' : ''} ${unit.image_path ? 'has-photo' : ''}`}>{unit.image_path ? <img className="unit-photo" src={assetUrl(unit.image_path)} alt={`Foto ${unit.name}`} loading={index < 2 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" /> : <div className="no-unit-photo"><Icon className="fa-regular fa-image" /><span>Foto belum diunggah</span></div>}<span className="unit-tag">{unit.series || 'iPhone'}</span></div>
        <div className="unit-details"><div><h3>{unit.name}</h3><p>{[unit.color, unit.storage].filter(Boolean).join(' · ')}</p></div>{Number(unit.available_stock) < 1 && <span className="unit-stock-empty">Stok habis</span>}</div>
        <div className="unit-price"><div className="unit-price-main"><strong>{unit.rate_1h ? rupiah(unit.rate_1h) : rupiah(unit.daily_rate)}</strong><span>/ {unit.rate_1h ? 'jam' : '24 jam'}</span></div></div>
        {Number(unit.available_stock) < 1 ? <span className="button button-light-blue unit-cta" aria-disabled="true">Stok habis</span> : <a className="button button-primary unit-cta" href={routeHref('booking', { unit: unit.id })}>Pilih unit <Icon className="fa-solid fa-arrow-right" /></a>}
      </motion.article>)}</div>}
    </section>
    {catalog.promos.length > 0 && <section className="promo-mini-list" id="promo"><div className="section-heading"><div><p className="eyebrow">PENAWARAN</p><h2>Promo aktif</h2></div><a className="text-link" href={routeHref('promos')}>Lihat promo</a></div>{catalog.promos.slice(0, 2).map((promo) => <article className="promo-strip" key={promo.id}><span className="promo-icon"><Icon className="fa-solid fa-gift" /></span><div><b>{promo.title}</b><p>{promo.description}</p></div></article>)}</section>}
    <section className="booking-banner"><span className="booking-symbol"><Icon className="fa-solid fa-calendar-check" /></span><div><p className="eyebrow">LANGKAH BERIKUTNYA</p><h2>Siap memilih iPhone?</h2><p>Admin akan membantu mengonfirmasi unit, harga, dan jadwal sewa.</p></div><a className="button button-primary" href={routeHref('units')}>Mulai sewa <Icon className="fa-solid fa-arrow-right" /></a></section>
  </main></SiteShell>;
}


export default HomePage;
