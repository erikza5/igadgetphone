/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
import AdminPageView from '../admin.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext } = runtime;

function AdminPage() {
  return <AdminPageView SiteShell={SiteShell} LoadingState={LoadingState} routeHref={routeHref} RentalTimer={RentalTimer} />;
}


export default AdminPage;
