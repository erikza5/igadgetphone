self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text() || '' }; }
  const title = payload.title || 'iGadget Phone';
  const icon = new URL('assets/img/logo-light.png', self.registration.scope).href;
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || 'Ada pembaruan baru di akun Anda.',
    icon,
    badge: icon,
    tag: payload.tag || 'igadget-notification',
    data: { url: payload.url || '?view=bookings' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requested = new URL(event.notification.data?.url || '?view=bookings', self.registration.scope);
  const destination = requested.origin === self.location.origin ? requested.href : self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const scopePath = new URL(self.registration.scope).pathname;
    const existing = clients.find((client) => {
      const clientUrl = new URL(client.url);
      return clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith(scopePath);
    });
    if (existing) return existing.navigate(destination).then((client) => client?.focus());
    return self.clients.openWindow(destination);
  }));
});
