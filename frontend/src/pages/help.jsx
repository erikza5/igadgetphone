/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function HelpPage() {
  const number = (import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, '');
  return <SiteShell><main className="flow-page"><section className="flow-card"><p className="eyebrow">PUSAT BANTUAN</p><h1>Butuh bantuan?</h1><p className="flow-lead">Hubungi admin iGadget Phone untuk memastikan ketersediaan unit, harga, dan jadwal rental.</p>{number ? <a className="button button-dark" href={`https://wa.me/${number}`} target="_blank" rel="noreferrer">Hubungi WhatsApp</a> : <p className="notice-box">Nomor bantuan belum diatur. Silakan perbarui VITE_WHATSAPP_NUMBER pada konfigurasi frontend.</p>}</section></main></SiteShell>;
}


export default HelpPage;
