/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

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


export default CatalogPage;
