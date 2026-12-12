let csrfToken = '';

const imageUploadLimits = {
  profile_photo: 5 * 1024 * 1024,
  ktp_file: 8 * 1024 * 1024,
  selfie_file: 8 * 1024 * 1024,
  unit_image: 8 * 1024 * 1024,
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

function djangoBase() {
  let base = import.meta.env.VITE_API_BASE_URL || '/api/v2';
  // Local Preview and XAMPP Apache do not both proxy API requests to Django.
  // Call Django directly for local preview ports and this project under htdocs.
  const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const localApacheProject = window.location.pathname.startsWith('/Igadget_next') && ['', '80'].includes(window.location.port);
  if (base.startsWith('/') && localHost && (window.location.port === '3000' || localApacheProject)) {
    base = `http://${window.location.hostname}:8000${base}`;
  }
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

export function apiUrl(path) { return `${djangoBase()}${path}`; }

async function readPayload(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Server API tidak mengirim JSON (HTTP ${response.status}). Buka website lewat server React lokal atau pastikan rute /api/v2 diarahkan ke Django.`);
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
    const response = await fetch(`${djangoBase()}/csrf/`, { credentials: 'include' });
    const payload = await readPayload(response);
    csrfToken = payload.csrfToken || '';
  }
  return csrfToken;
}

async function djangoRequest(path, options = {}) {
  const base = djangoBase();
  if (!base) throw new Error('Django API belum diaktifkan. Salin frontend/.env.example ke frontend/.env lalu jalankan backend Django.');
  const method = (options.method || 'GET').toUpperCase();
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  const isForm = options.body instanceof FormData;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!isForm) headers['Content-Type'] = 'application/json';
    headers['X-CSRFToken'] = await ensureCsrf();
  }
  const body = isForm ? await prepareImageUploads(options.body) : options.body;
  const response = await fetch(`${djangoBase()}${path}`, {
    ...options,
    body,
    method,
    headers,
    credentials: 'include',
  });
  return readPayload(response);
}

export async function getCatalog(signal) {
  const endpoint = `${djangoBase()}/catalog/`;
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    credentials: 'include',
    signal,
  });
  const payload = await readPayload(response);
  return payload.data;
}

export const authApi = {
  login: (identifier, password) => djangoRequest('/auth/login/', { method: 'POST', body: JSON.stringify({ identifier, password }) }),
  register: (form) => djangoRequest('/auth/register/', { method: 'POST', body: JSON.stringify(form) }),
  current: () => djangoRequest('/auth/me/'),
  logout: () => djangoRequest('/auth/logout/', { method: 'POST', body: '{}' }),
  updateProfile: (form) => djangoRequest('/auth/profile/', { method: 'PATCH', body: form }),
  sendOtp: (phone) => djangoRequest('/verification/whatsapp/', { method: 'POST', body: JSON.stringify({ action: 'send', phone }) }),
  verifyOtp: (otp_code) => djangoRequest('/verification/whatsapp/', { method: 'POST', body: JSON.stringify({ action: 'verify', otp_code }) }),
  submitKyc: (form) => djangoRequest('/verification/kyc/', { method: 'POST', body: form }),
  kycStatus: () => djangoRequest('/verification/kyc/'),
  requestKycReview: () => djangoRequest('/verification/kyc/review-request/', { method: 'POST', body: '{}' }),
};

export const adminApi = {
  catalog: () => djangoRequest('/admin/catalog/'),
  saveCatalog: (form) => djangoRequest('/admin/catalog/', { method: 'POST', body: form }),
  toggleCatalog: (kind, id) => djangoRequest('/admin/catalog/', { method: 'PATCH', body: JSON.stringify({ kind, id }) }),
  shipping: (rates) => djangoRequest('/admin/shipping-rates/', { method: 'PATCH', body: JSON.stringify({ rates }) }),
  users: () => djangoRequest('/admin/users/'),
  updateKyc: (id, status_kyc, catatan_kyc) => djangoRequest(`/admin/users/${id}/kyc/`, { method: 'PATCH', body: JSON.stringify({ status_kyc, catatan_kyc }) }),
  setUserStatus: (id, account_status) => djangoRequest(`/admin/users/${id}/status/`, { method: 'PATCH', body: JSON.stringify({ account_status }) }),
  setBookingPayment: (booking, payment_status) => djangoRequest(`/admin/bookings/${booking.id}/status/`, { method: 'PATCH', body: JSON.stringify({ status: booking.status, payment_status }) }),
  report: () => djangoRequest('/admin/reports/'),
};

export const bookingApi = {
  options: () => djangoRequest('/booking-options/'),
  list: () => djangoRequest('/bookings/'),
  create: (form) => djangoRequest('/bookings/', { method: 'POST', body: JSON.stringify(form) }),
  cancel: (id) => djangoRequest(`/bookings/${id}/cancel/`, { method: 'POST', body: '{}' }),
  requestReturn: (id) => djangoRequest(`/bookings/${id}/return-request/`, { method: 'POST', body: '{}' }),
  adminUpdate: (id, form) => djangoRequest(`/admin/bookings/${id}/status/`, { method: 'PATCH', body: JSON.stringify(form) }),
  adminConfirmReturn: (id) => djangoRequest(`/admin/bookings/${id}/confirm-return/`, { method: 'POST', body: '{}' }),
};

export const paymentApi = {
  qrisStatus: (code) => djangoRequest(`/payments/qris/status/?code=${encodeURIComponent(code)}`),
};

export const notificationApi = {
  list: () => djangoRequest('/notifications/'),
  markRead: (ids) => djangoRequest('/notifications/', { method: 'POST', body: JSON.stringify({ ids }) }),
  markAllRead: () => djangoRequest('/notifications/', { method: 'POST', body: JSON.stringify({ all: true }) }),
  pushConfig: () => djangoRequest('/notifications/push-config/'),
  savePushSubscription: (subscription) => djangoRequest('/notifications/push-subscription/', { method: 'POST', body: JSON.stringify({ action: 'subscribe', ...subscription }) }),
  removePushSubscription: (endpoint) => djangoRequest('/notifications/push-subscription/', { method: 'POST', body: JSON.stringify({ action: 'unsubscribe', endpoint }) }),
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
