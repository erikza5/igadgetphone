/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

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


export default PromosPage;
