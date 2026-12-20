let csrfToken = '';
const apiGetCache = new Map();
const apiGetInflight = new Map();

function waitForRequest(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

function invalidateGetCache(path) {
  for (const key of apiGetCache.keys()) if (key.endsWith(path)) apiGetCache.delete(key);
}

function cachedGet(path, ttl, signal) {
  const key = apiBase() + path;
  const cached = apiGetCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return waitForRequest(Promise.resolve(cached.payload), signal);

  let request = apiGetInflight.get(key);
  if (!request) {
    request = fetch(key, { headers: { Accept: 'application/json' }, credentials: 'include' })
      .then(readPayload)
      .then((payload) => {
        apiGetCache.set(key, { payload, expiresAt: Date.now() + ttl });
        if (apiGetCache.size > 24) apiGetCache.delete(apiGetCache.keys().next().value);
        return payload;
      })
      .finally(() => apiGetInflight.delete(key));
    apiGetInflight.set(key, request);
  }
  return waitForRequest(request, signal);
}

const imageUploadLimits = {
  profile_photo: 5 * 1024 * 1024,
  ktp_file: 8 * 1024 * 1024,
  selfie_file: 8 * 1024 * 1024,
  unit_image: 600 * 1024,
};

async function encodeJpeg(canvas, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error('Foto tidak dapat diproses di perangkat ini.')),
    'image/jpeg',
    quality,
  ));
}

async function compressImage(file, maxBytes) {
  const targetBytes = Math.floor(maxBytes * 0.9);
  if (!file.type.startsWith('image/') || file.size <= targetBytes) return file;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    let scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    for (let dimensionPass = 0; dimensionPass < 14; dimensionPass += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Foto tidak dapat diproses di perangkat ini.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.9, 0.84, 0.78, 0.7, 0.62]) {
        const blob = await encodeJpeg(canvas, quality);
        if (blob.size <= targetBytes) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
          return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
        }
      }
      scale *= 0.82;
      if (Math.max(canvas.width, canvas.height) <= 640) break;
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Foto')) throw error;
    throw new Error('Foto berukuran besar tidak dapat dikompres otomatis. Coba pilih foto lain.');
  } finally {
    bitmap?.close?.();
  }
  throw new Error('Foto masih terlalu besar setelah dikompres. Coba pilih foto lain dengan resolusi lebih rendah.');
}

async function prepareImageUploads(formData) {
  const prepared = new FormData();
  for (const [name, value] of formData.entries()) {
    const maxBytes = imageUploadLimits[name];
    const upload = maxBytes && value instanceof File && value.size
      ? await compressImage(value, maxBytes)
      : value;
    prepared.append(name, upload);
  }
  return prepared;
}

function apiBase() {
  let base = import.meta.env.VITE_API_BASE_URL || '/api/v2';
  // Local Preview and XAMPP Apache proxy API requests to the Node service.
  const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const localApacheProject = window.location.pathname.startsWith('/Igadget_next') && ['', '80'].includes(window.location.port);
  if (base.startsWith('/') && localHost && (window.location.port === '3000' || localApacheProject)) {
    base = `http://${window.location.hostname}:8000${base}`;
  }
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

export function apiUrl(path) { return `${apiBase()}${path}`; }

async function readPayload(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Server API tidak mengirim JSON (HTTP ${response.status}). Pastikan backend Node.js berjalan dan rute /api/v2 diarahkan ke sana.`);
  }
  const payload = await response.json();
  if (!response.ok || payload.ok === false) {
    const error = new Error(payload.message || payload.detail || 'Permintaan belum dapat diproses.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function ensureCsrf() {
  if (!csrfToken) {
    const response = await fetch(`${apiBase()}/csrf/`, { credentials: 'include' });
    const payload = await readPayload(response);
    csrfToken = payload.csrfToken || '';
  }
  return csrfToken;
}

async function apiRequest(path, options = {}) {
  const base = apiBase();
  if (!base) throw new Error('API belum diaktifkan. Pastikan backend Node.js berjalan.');
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && path === '/booking-options/') return cachedGet(path, 5 * 60 * 1000, options.signal);
  if (method === 'GET' && ['/bookings/', '/verification/kyc/', '/admin/catalog/', '/admin/users/', '/admin/reports/'].some((prefix) => path.startsWith(prefix))) {
    return cachedGet(path, 8 * 1000, options.signal);
  }
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  const isForm = options.body instanceof FormData;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!isForm) headers['Content-Type'] = 'application/json';
    headers['X-CSRFToken'] = await ensureCsrf();
  }
  const body = isForm ? await prepareImageUploads(options.body) : options.body;
  const response = await fetch(`${apiBase()}${path}`, {
    ...options,
    body,
    method,
    headers,
    credentials: 'include',
  });
  const payload = await readPayload(response);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) apiGetCache.clear();
  return payload;
}

export async function getCatalog(signal) {
  const payload = await cachedGet('/catalog/', 15 * 1000, signal);
  return payload.data;
}

export const authApi = {
  login: (identifier, password) => apiRequest('/auth/login/', { method: 'POST', body: JSON.stringify({ identifier, password }) }),
  register: (form) => apiRequest('/auth/register/', { method: 'POST', body: JSON.stringify(form) }),
  current: () => apiRequest('/auth/me/'),
  logout: () => apiRequest('/auth/logout/', { method: 'POST', body: '{}' }),
  updateProfile: (form) => apiRequest('/auth/profile/', { method: 'PATCH', body: form }),
  sendPasswordOtp: () => apiRequest('/auth/password/otp/', { method: 'POST', body: JSON.stringify({ action: 'send' }) }),
  changePasswordWithOtp: (otp_code, new_password) => apiRequest('/auth/password/otp/', { method: 'POST', body: JSON.stringify({ action: 'change', otp_code, new_password }) }),
  sendOtp: (phone) => apiRequest('/verification/whatsapp/', { method: 'POST', body: JSON.stringify({ action: 'send', phone }) }),
  verifyOtp: (otp_code) => apiRequest('/verification/whatsapp/', { method: 'POST', body: JSON.stringify({ action: 'verify', otp_code }) }),
  submitKyc: (form) => apiRequest('/verification/kyc/', { method: 'POST', body: form }),
  saveKycDraft: (form) => apiRequest('/verification/kyc/draft/', { method: 'POST', body: form }),
  kycMedia: (kind) => fetch(apiUrl(`/verification/kyc/media/${kind}/`), { credentials: 'include', headers: { Accept: 'image/*' } }),
  kycStatus: () => apiRequest('/verification/kyc/'),
  requestKycReview: () => apiRequest('/verification/kyc/review-request/', { method: 'POST', body: '{}' }),
};

export const adminApi = {
  catalog: () => apiRequest('/admin/catalog/'),
  saveCatalog: async (form) => { const result = await apiRequest('/admin/catalog/', { method: 'POST', body: form }); invalidateGetCache('/catalog/'); return result; },
  toggleCatalog: async (kind, id) => { const result = await apiRequest('/admin/catalog/', { method: 'PATCH', body: JSON.stringify({ kind, id }) }); invalidateGetCache('/catalog/'); return result; },
  shipping: (rates) => apiRequest('/admin/shipping-rates/', { method: 'PATCH', body: JSON.stringify({ rates }) }),
  users: () => apiRequest('/admin/users/'),
  updateKyc: (id, status_kyc, catatan_kyc) => apiRequest(`/admin/users/${id}/kyc/`, { method: 'PATCH', body: JSON.stringify({ status_kyc, catatan_kyc }) }),
  setUserStatus: (id, account_status) => apiRequest(`/admin/users/${id}/status/`, { method: 'PATCH', body: JSON.stringify({ account_status }) }),
  setBookingPayment: (booking, payment_status) => apiRequest(`/admin/bookings/${booking.id}/status/`, { method: 'PATCH', body: JSON.stringify({ status: booking.status, payment_status }) }),
  report: () => apiRequest('/admin/reports/'),
};

export const bookingApi = {
  options: () => apiRequest('/booking-options/'),
  availability: (unitId) => apiRequest(`/booking-availability/?unit_id=${encodeURIComponent(unitId)}`),
  list: () => apiRequest('/bookings/'),
  validateVoucher: (form) => apiRequest('/vouchers/validate/', { method: 'POST', body: JSON.stringify(form) }),
  create: (form) => apiRequest('/bookings/', { method: 'POST', body: JSON.stringify(form) }),
  cancel: (id) => apiRequest(`/bookings/${id}/cancel/`, { method: 'POST', body: '{}' }),
  requestReturn: (id) => apiRequest(`/bookings/${id}/return-request/`, { method: 'POST', body: '{}' }),
  adminUpdate: (id, form) => apiRequest(`/admin/bookings/${id}/status/`, { method: 'PATCH', body: JSON.stringify(form) }),
  adminConfirmReturn: (id) => apiRequest(`/admin/bookings/${id}/confirm-return/`, { method: 'POST', body: '{}' }),
};

export const paymentApi = {
  qrisStatus: (code) => apiRequest(`/payments/qris/status/?code=${encodeURIComponent(code)}`),
};

export const notificationApi = {
  list: () => apiRequest('/notifications/'),
  markRead: (ids) => apiRequest('/notifications/', { method: 'POST', body: JSON.stringify({ ids }) }),
  markAllRead: () => apiRequest('/notifications/', { method: 'POST', body: JSON.stringify({ all: true }) }),
  pushConfig: () => apiRequest('/notifications/push-config/'),
  savePushSubscription: (subscription) => apiRequest('/notifications/push-subscription/', { method: 'POST', body: JSON.stringify({ action: 'subscribe', ...subscription }) }),
  removePushSubscription: (endpoint) => apiRequest('/notifications/push-subscription/', { method: 'POST', body: JSON.stringify({ action: 'unsubscribe', endpoint }) }),
};

export function assetUrl(path) {
  if (!path) return '';
  const value = String(path).trim().replace(/\\/g, '/');
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|data:|blob:)/i.test(value)) return value;
  return new URL(value, document.baseURI).href;
}

export function rupiah(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}
