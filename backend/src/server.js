import 'dotenv/config';
import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import webpush from 'web-push';
import { initializeStorage, pool, query, withTransaction } from './db.js';

process.env.TZ ||= 'Asia/Jakarta';
const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const projectDir = path.resolve(backendDir, '..');
const port = Number(process.env.PORT || 8000);
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || process.env.DJANGO_SECRET_KEY;
if (!sessionSecret || sessionSecret.length < 32) throw new Error('Atur SESSION_SECRET minimal 32 karakter di backend/.env.');

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost,http://127.0.0.1')
  .split(',').map((value) => value.trim()).filter(Boolean);
app.disable('x-powered-by');
app.set('trust proxy', 1);
// A same-origin page does not need CORS. Treat the request as same-origin only
// when its Origin host and scheme match the actual (proxy-aware) request host.
app.use((req, res, next) => {
  const origin = req.get('Origin');
  const host = req.get('Host');
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      const forwardedProto = String(req.get('X-Forwarded-Proto') || req.protocol).split(',')[0].trim().toLowerCase();
      if (parsed.host.toLowerCase() === host.toLowerCase() && parsed.protocol === `${forwardedProto}:`) {
        delete req.headers.origin;
      }
    } catch { /* Invalid Origin remains subject to the CORS allowlist. */ }
  }
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || (!isProduction && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin))) return callback(null, true);
    return callback(new Error('Origin tidak diizinkan oleh CORS.'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/assets/uploads/kyc', (req, res) => fail(res, 'Media tidak ditemukan.', 404));
app.use('/assets', express.static(path.join(projectDir, 'assets'), { maxAge: isProduction ? '1d' : 0, fallthrough: true }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 3 } });
const csrfNames = ['POST', 'PUT', 'PATCH', 'DELETE'];
const otpAttempts = new Map();
const pushPublicKey = process.env.VAPID_PUBLIC_KEY || '';
const pushPrivatePath = process.env.VAPID_PRIVATE_KEY_PATH ? path.resolve(backendDir, process.env.VAPID_PRIVATE_KEY_PATH) : '';
function readVapidPrivateKey() {
  if (process.env.VAPID_PRIVATE_KEY) return process.env.VAPID_PRIVATE_KEY.trim();
  if (!pushPrivatePath || !existsSync(pushPrivatePath)) return '';
  const stored = readFileSync(pushPrivatePath, 'utf8').trim();
  if (stored.includes('-----BEGIN')) {
    return crypto.createPrivateKey(stored).export({ format: 'jwk' }).d || '';
  }
  return stored;
}
const pushPrivateKey = readVapidPrivateKey();
if (pushPublicKey && pushPrivateKey) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', pushPublicKey, pushPrivateKey);
}

function send(res, status, payload) { return res.status(status).json(payload); }
function fail(res, message, status = 400) { return send(res, status, { ok: false, message }); }
function cookieMap(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((part) => {
    const at = part.indexOf('=');
    return at < 0 ? ['', ''] : [part.slice(0, at).trim(), decodeURIComponent(part.slice(at + 1).trim())];
  }).filter(([key]) => key));
}
function cookieOptions(httpOnly = true) {
  return [`Path=/`, `SameSite=Lax`, `Max-Age=${30 * 24 * 60 * 60}`, ...(httpOnly ? ['HttpOnly'] : []), ...(isProduction ? ['Secure'] : [])].join('; ');
}
function setSession(res, id) {
  const expiry = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const data = `${id}.${expiry}`;
  const signature = crypto.createHmac('sha256', sessionSecret).update(data).digest('base64url');
  res.append('Set-Cookie', `igadget_session=${data}.${signature}; ${cookieOptions(true)}`);
}
function clearSession(res) { res.append('Set-Cookie', `igadget_session=; Path=/; SameSite=Lax; Max-Age=0; HttpOnly${isProduction ? '; Secure' : ''}`); }
function signedIn(req, res, next) {
  const session = cookieMap(req).igadget_session || '';
  const [idText, expiryText, signature] = session.split('.');
  const data = `${idText}.${expiryText}`;
  const expected = crypto.createHmac('sha256', sessionSecret).update(data).digest();
  let actual;
  try { actual = Buffer.from(signature || '', 'base64url'); } catch { actual = Buffer.alloc(0); }
  if (!idText || !expiryText || actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected) || Number(expiryText) < Date.now() / 1000) return fail(res, 'Silakan masuk kembali untuk melanjutkan.', 401);
  req.customerId = Number(idText);
  return next();
}
async function loadCustomer(req, res, next) {
  try {
    const { rows } = await query('SELECT * FROM accounts_customers WHERE id=$1', [req.customerId]);
    if (!rows[0]) return fail(res, 'Sesi akun tidak ditemukan. Silakan masuk kembali.', 401);
    req.user = rows[0];
    if (req.user.account_status && req.user.account_status !== 'active') {
      clearSession(res);
      return fail(res, req.user.account_status === 'suspended' ? 'Akun Anda sedang di-suspend.' : 'Akun Anda telah di-banned. Hubungi administrator.', 403);
    }
    return next();
  } catch (error) { return next(error); }
}
const auth = [signedIn, loadCustomer];
function adminOnly(req, res) { return req.user?.role === 'admin' ? true : (fail(res, 'Akses admin diperlukan.', 403), false); }
function csrf(req, res, next) {
  if (!csrfNames.includes(req.method)) return next();
  const cookie = cookieMap(req).csrftoken || '';
  const header = String(req.get('X-CSRFToken') || '');
  if (!cookie || !header || cookie !== header) return fail(res, 'Token keamanan kedaluwarsa. Muat ulang halaman lalu coba lagi.', 403);
  return next();
}
app.use('/api/v2', (req, res, next) => req.path === '/payments/midtrans/webhook/' ? next() : csrf(req, res, next));

function publicCustomer(row) {
  return { id: row.id, full_name: row.full_name, username: row.username, email: row.email, role: row.role,
    account_status: row.account_status || 'active', phone: row.phone || '', wa_verified: !!row.wa_verified,
    status_kyc: row.status_kyc || 'belum', catatan_kyc: row.catatan_kyc || '', profile_photo: row.profile_photo || '' };
}
async function verifyPassword(encodedValue, password) {
  const encoded = String(encodedValue || '');
  if (/^\$2[aby]\$/.test(encoded)) {
    try { return await bcrypt.compare(password, encoded.replace(/^\$2y\$/, '$2b$')); } catch { return false; }
  }
  const parts = encoded.split('$');
  if (parts.length === 4 && parts[0] === 'pbkdf2_sha256') {
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 2_000_000) return false;
    const expected = Buffer.from(parts[3], 'base64');
    const actual = crypto.pbkdf2Sync(password, parts[2], iterations, expected.length, 'sha256');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  return false;
}
function asBool(value) { return value === true || String(value).toLowerCase() === 'true' || value === '1' || value === 'on'; }
function asInt(value, fallback = 0) { const n = Number.parseInt(value, 10); return Number.isFinite(n) ? n : fallback; }
function slugify(value) { return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'unit'; }
function normalizePhone(value) {
  let digits = String(value || '').replace(/\D+/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return digits;
}
function imageType(file, maxBytes) {
  if (!file?.buffer?.length || file.size > maxBytes) throw new Error('File gambar tidak ditemukan atau terlalu besar untuk diproses.');
  const b = file.buffer;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', '.jpg'];
  if (b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['image/png', '.png'];
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', '.webp'];
  throw new Error('File harus berupa gambar JPG, PNG, atau WebP yang valid.');
}
async function putMedia({ file, ownerId = null, kind, isPrivate = true, maxBytes = 8 * 1024 * 1024 }) {
  const [mime, extension] = imageType(file, maxBytes);
  const key = crypto.randomUUID();
  const filename = `${kind}_${key}${extension}`;
  await query('INSERT INTO app_media(media_key,owner_id,kind,filename,mime_type,content,is_private) VALUES($1,$2,$3,$4,$5,$6,$7)', [key, ownerId, kind, filename, mime, file.buffer, isPrivate]);
  return { key, filename, path: `/api/v2/media/${key}` };
}
function localDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function dateOnly(value) { return value instanceof Date ? value.toISOString().slice(0, 10) : String(value || '').slice(0, 10); }
function publicUnit(row) { return { id: row.id, slug: row.slug, name: row.name, series: row.series, color: row.color || '', storage: row.storage || '', rate_1h: row.rate_1h, rate_6h: row.rate_6h, rate_12h: row.rate_12h, daily_rate: row.daily_rate, stock_quantity: row.stock_quantity, available_stock: row.available_stock ?? row.stock_quantity, description: row.description || '', image_path: row.image_path || '', is_active: row.is_active }; }
function publicPromo(row) { return { id: row.id, title: row.title, description: row.description, promo_type: row.promo_type, promo_value: row.promo_value || '', starts_on: row.starts_on, ends_on: row.ends_on, is_active: row.is_active }; }
function publicBooking(row) { return { ...row, device: row.device_id, user_id: row.user_id, promo_id: row.promo_id, unit_name: row.unit_name, unit_image: row.unit_image }; }

async function createNotification(customerId, kind, title, message, target = '?view=bookings') {
  if (!customerId) return;
  const { rows } = await query('INSERT INTO accounts_notifications(recipient_id,kind,title,message,target_url,created_at) VALUES($1,$2,$3,$4,$5,now()) RETURNING id', [customerId, kind, title.slice(0, 120), message.slice(0, 255), target.slice(0, 255)]);
  sendPush(rows[0]?.id).catch(() => {});
}
async function notifyAdmins(kind, title, message, target = '?view=admin&section=bookings') {
  const { rows } = await query("SELECT id FROM accounts_customers WHERE role='admin' AND COALESCE(account_status,'active')='active'");
  await Promise.all(rows.map((row) => createNotification(row.id, kind, title, message, target)));
}
async function notifyAll(ids, kind, title, message, target) { await Promise.all(ids.filter(Boolean).map((id) => createNotification(id, kind, title, message, target))); }
async function sendPush(notificationId) {
  if (!pushPublicKey || !pushPrivateKey) return;
  const { rows } = await query(`SELECT n.id,n.title,n.message,n.kind,n.target_url,s.id AS sub_id,s.endpoint,s.p256dh,s.auth
    FROM accounts_notifications n JOIN accounts_push_subscriptions s ON s.recipient_id=n.recipient_id WHERE n.id=$1`, [notificationId]);
  for (const row of rows) {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify({ title: row.title, body: row.message, url: row.target_url || '?view=bookings', tag: `igadget-${row.kind}-${row.id}` }), { TTL: 60 });
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) await query('DELETE FROM accounts_push_subscriptions WHERE id=$1', [row.sub_id]);
    }
  }
}
async function getBooking(id, client = pool) {
  const { rows } = await client.query(`SELECT b.*, b.device_id, u.name AS unit_name, u.image_path AS unit_image
    FROM booking_bookings b JOIN catalog_devices u ON u.id=b.device_id WHERE b.id=$1`, [id]);
  return rows[0] ? publicBooking(rows[0]) : null;
}
async function activeReservationCount(deviceId, client = pool) {
  const { rows } = await client.query(`SELECT count(*)::int AS total FROM booking_bookings
    WHERE device_id=$1 AND returned_at IS NULL AND (status='approved' OR
      (status='pending' AND (payment_method<>'qris' OR payment_status='paid' OR qris_expires_at>now())))`, [deviceId]);
  return rows[0].total;
}

app.get('/api/v2/csrf/', (req, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  res.append('Set-Cookie', `csrftoken=${token}; Path=/; SameSite=Lax; Max-Age=86400${isProduction ? '; Secure' : ''}`);
  send(res, 200, { ok: true, csrfToken: token });
});
app.get('/api/v2/health/', async (req, res) => {
  try { await query('SELECT 1'); return send(res, 200, { ok: true, service: 'igadget-api', version: 'v2' }); }
  catch { return fail(res, 'Database belum dapat dihubungi.', 503); }
});
app.get('/api/v2/auth/me/', auth, (req, res) => send(res, 200, { ok: true, data: publicCustomer(req.user) }));
app.post('/api/v2/auth/login/', async (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || '').trim(); const password = String(req.body?.password || '');
    if (!identifier || !password) return fail(res, 'Email/username dan password wajib diisi.');
    const { rows } = await query('SELECT * FROM accounts_customers WHERE lower(email)=lower($1) OR lower(username)=lower($1) LIMIT 1', [identifier]);
    const customer = rows[0];
    if (!customer || !(await verifyPassword(customer.password_hash, password))) return fail(res, 'Email/username atau password tidak cocok.', 401);
    if (customer.account_status && customer.account_status !== 'active') return fail(res, customer.account_status === 'suspended' ? 'Akun Anda sedang di-suspend.' : 'Akun Anda telah di-banned. Hubungi administrator.', 403);
    setSession(res, customer.id);
    return send(res, 200, { ok: true, data: publicCustomer(customer) });
  } catch (error) { return next(error); }
});
app.post('/api/v2/auth/register/', async (req, res, next) => {
  try {
    const fullName = String(req.body?.full_name || '').trim(); const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase(); const password = String(req.body?.password || '');
    if (!fullName || !username || !email || password.length < 8) return fail(res, 'Lengkapi nama, username, email, dan password minimal 8 karakter.');
    if (fullName.length > 120 || username.length > 60 || email.length > 120 || password.length > 128) return fail(res, 'Ada kolom yang melebihi batas panjang.');
    const existing = await query('SELECT id FROM accounts_customers WHERE lower(email)=lower($1) OR lower(username)=lower($2) LIMIT 1', [email, username]);
    if (existing.rowCount) return fail(res, 'Email atau username sudah terdaftar.', 409);
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await query(`INSERT INTO accounts_customers(full_name,username,email,password_hash,role,account_status,created_at)
      VALUES($1,$2,$3,$4,'customer','active',now()) RETURNING *`, [fullName, username, email, hash]);
    setSession(res, rows[0].id);
    await notifyAdmins('customer_new', 'Pelanggan baru mendaftar', `${fullName} membuat akun pelanggan.`, '?view=admin&section=users');
    return send(res, 201, { ok: true, data: publicCustomer(rows[0]) });
  } catch (error) { if (error.code === '23505') return fail(res, 'Email atau username sudah terdaftar.', 409); return next(error); }
});
app.post('/api/v2/auth/logout/', auth, (req, res) => { clearSession(res); return send(res, 200, { ok: true }); });

app.get('/api/v2/catalog/', async (req, res, next) => {
  try {
    const today = localDate();
    const { rows: units } = await query(`SELECT d.*, GREATEST(d.stock_quantity - count(b.id)::int,0) AS available_stock
      FROM catalog_devices d LEFT JOIN booking_bookings b ON b.device_id=d.id AND b.returned_at IS NULL AND
      (b.status='approved' OR (b.status='pending' AND (b.payment_method<>'qris' OR b.payment_status='paid' OR b.qris_expires_at>now())))
      WHERE d.is_active=true GROUP BY d.id ORDER BY d.name`);
    const { rows: promos } = await query(`SELECT * FROM catalog_promotions WHERE is_active=true AND (starts_on IS NULL OR starts_on<=$1) AND (ends_on IS NULL OR ends_on>=$1) ORDER BY created_at DESC`, [today]);
    return send(res, 200, { ok: true, data: { units: units.map(publicUnit), promos: promos.map(publicPromo) } });
  } catch (error) { return next(error); }
});

app.get('/api/v2/booking-options/', async (req, res, next) => {
  try {
    const villages = JSON.parse(await fs.readFile(path.join(projectDir, 'assets/data/sumenep-villages.json'), 'utf8'));
    const { rows: rates } = await query('SELECT district,distance_km,shipping_fee FROM booking_shipping_rates WHERE is_active=true ORDER BY distance_km,district');
    return send(res, 200, { ok: true, data: { villages, shipping_rates: rates } });
  } catch (error) { return next(error); }
});

app.get('/api/v2/notifications/', auth, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id,kind,title,message,target_url,created_at,read_at FROM accounts_notifications WHERE recipient_id=$1 ORDER BY created_at DESC,id DESC LIMIT 30', [req.user.id]);
    const { rows: counts } = await query('SELECT count(*)::int AS unread_count FROM accounts_notifications WHERE recipient_id=$1 AND read_at IS NULL', [req.user.id]);
    return send(res, 200, { ok: true, data: { unread_count: counts[0].unread_count, items: rows } });
  } catch (error) { return next(error); }
});
app.post('/api/v2/notifications/', auth, async (req, res, next) => {
  try {
    let result;
    if (req.body?.all === true) result = await query('UPDATE accounts_notifications SET read_at=now() WHERE recipient_id=$1 AND read_at IS NULL', [req.user.id]);
    else if (Array.isArray(req.body?.ids)) {
      const ids = req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0);
      result = ids.length ? await query('UPDATE accounts_notifications SET read_at=now() WHERE recipient_id=$1 AND read_at IS NULL AND id=ANY($2::bigint[])', [req.user.id, ids]) : { rowCount: 0 };
    } else return fail(res, 'Daftar notifikasi tidak valid.');
    return send(res, 200, { ok: true, updated: result.rowCount });
  } catch (error) { return next(error); }
});
app.get('/api/v2/notifications/push-config/', auth, (req, res) => send(res, 200, { ok: true, data: { public_key: pushPublicKey, configured: !!(pushPublicKey && pushPrivateKey) } }));
app.post('/api/v2/notifications/push-subscription/', auth, async (req, res, next) => {
  try {
    const action = String(req.body?.action || 'subscribe'); const endpoint = String(req.body?.endpoint || '').trim();
    if (action === 'unsubscribe') {
      const deleted = await query('DELETE FROM accounts_push_subscriptions WHERE recipient_id=$1 AND endpoint=$2', [req.user.id, endpoint]);
      return send(res, 200, { ok: true, deleted: !!deleted.rowCount });
    }
    if (action !== 'subscribe' || !pushPublicKey || !pushPrivateKey) return fail(res, 'Notifikasi push belum dikonfigurasi di server.', 503);
    let parsed; try { parsed = new URL(endpoint); } catch { return fail(res, 'Alamat push browser tidak valid.'); }
    const hosts = ['fcm.googleapis.com','push.services.mozilla.com','mozilla.com','mozilla.org','push.apple.com','notify.windows.com','push.services.opera.com'];
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || (parsed.port && parsed.port !== '443') || endpoint.length > 2048 || !hosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))) return fail(res, 'Alamat push browser tidak valid.');
    const p256dh = String(req.body?.keys?.p256dh || '').trim(); const authKey = String(req.body?.keys?.auth || '').trim();
    if (!p256dh || p256dh.length > 255 || !authKey || authKey.length > 128) return fail(res, 'Kunci langganan push tidak valid.');
    await query(`INSERT INTO accounts_push_subscriptions(recipient_id,endpoint,p256dh,auth,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())
      ON CONFLICT(endpoint) DO UPDATE SET recipient_id=EXCLUDED.recipient_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,updated_at=now()`, [req.user.id, endpoint, p256dh, authKey]);
    return send(res, 200, { ok: true });
  } catch (error) { return next(error); }
});

app.patch('/api/v2/auth/profile/', auth, upload.single('profile_photo'), async (req, res, next) => {
  try {
    const fullName = String(req.body?.full_name || '').trim(); const phone = String(req.body?.phone || '').trim();
    if (!fullName || fullName.length > 120 || phone.length > 20) return fail(res, 'Nama dan nomor WhatsApp tidak valid.');
    let profilePhoto = req.user.profile_photo || ''; let waVerified = !!req.user.wa_verified;
    if (phone && phone !== req.user.phone) waVerified = false;
    if (req.file) {
      const media = await putMedia({ file: req.file, ownerId: req.user.id, kind: 'profile', isPrivate: false, maxBytes: 5 * 1024 * 1024 });
      profilePhoto = media.path;
    }
    const { rows } = await query('UPDATE accounts_customers SET full_name=$1,phone=$2,wa_verified=$3,profile_photo=$4 WHERE id=$5 RETURNING *', [fullName, phone, waVerified, profilePhoto, req.user.id]);
    return send(res, 200, { ok: true, data: publicCustomer(rows[0]) });
  } catch (error) { if (error instanceof multer.MulterError || error.message?.startsWith('File ') || error.message?.startsWith('Foto')) return fail(res, error.message); return next(error); }
});

app.post('/api/v2/verification/whatsapp/', auth, async (req, res, next) => {
  try {
    if (req.user.role !== 'customer') return fail(res, 'OTP WhatsApp hanya untuk akun pelanggan.', 403);
    if (String(req.body?.action || 'send') === 'send') {
      const phone = normalizePhone(req.body?.phone);
      if (!/^628\d{7,13}$/.test(phone)) return fail(res, 'Masukkan nomor WhatsApp Indonesia yang valid.');
      const now = Date.now(); const attempts = otpAttempts.get(req.user.id) || { total: 0, since: now };
      if (now - attempts.since > 3600_000) { attempts.total = 0; attempts.since = now; }
      if (attempts.total >= 5) return fail(res, 'Batas permintaan OTP tercapai. Coba lagi nanti.', 429);
      attempts.total += 1; otpAttempts.set(req.user.id, attempts);
      const code = String(crypto.randomInt(100000, 1000000)); const hash = await bcrypt.hash(code, 10);
      await query('UPDATE accounts_customers SET wa_verified=false,wa_otp_hash=$1,wa_otp_target=$2,wa_otp_expires=now()+interval \'5 minutes\' WHERE id=$3', [hash, phone, req.user.id]);
      const gateway = process.env.WA_GATEWAY_URL; const token = process.env.WA_GATEWAY_TOKEN;
      if (gateway && token) {
        try {
          const body = new URLSearchParams({ target: phone, message: `Kode OTP iGadget Phone: ${code}. Berlaku 5 menit.` });
          const response = await fetch(gateway, { method: 'POST', headers: { Authorization: token, 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(15_000) });
          const result = await response.json(); if (!response.ok || result.status === false) throw new Error();
        } catch { return fail(res, 'OTP gagal dikirim melalui WhatsApp gateway.', 503); }
        return send(res, 200, { ok: true, mode: 'gateway', wa_number: phone, message: 'Kode OTP dikirim dan berlaku selama 5 menit.' });
      }
      if (!isProduction) return send(res, 200, { ok: true, mode: 'dev', wa_number: phone, dev_otp: code, message: 'Mode lokal: OTP belum dikirim melalui gateway.' });
      return fail(res, 'Gateway WhatsApp belum dikonfigurasi.', 503);
    }
    const code = String(req.body?.otp_code || '').replace(/\D+/g, '');
    const { rows } = await query('SELECT * FROM accounts_customers WHERE id=$1', [req.user.id]); const customer = rows[0];
    if (code.length !== 6 || !customer.wa_otp_hash || !customer.wa_otp_target) return fail(res, 'Kirim OTP lalu masukkan 6 digit kode.');
    if (!customer.wa_otp_expires || new Date(customer.wa_otp_expires) <= new Date()) return fail(res, 'OTP sudah kedaluwarsa. Minta kode baru.');
    if (!(await verifyPassword(customer.wa_otp_hash, code))) return fail(res, 'Kode OTP tidak cocok.');
    const { rows: saved } = await query(`UPDATE accounts_customers SET phone=wa_otp_target,wa_verified=true,wa_otp_hash='',wa_otp_target='',wa_otp_expires=NULL WHERE id=$1 RETURNING *`, [req.user.id]);
    otpAttempts.delete(req.user.id);
    return send(res, 200, { ok: true, wa_number: saved[0].phone, data: publicCustomer(saved[0]) });
  } catch (error) { return next(error); }
});

app.get('/api/v2/verification/kyc/', auth, async (req, res) => {
  const c = req.user;
  if (c.role !== 'customer') return fail(res, 'e-KYC hanya untuk akun pelanggan.', 403);
  return send(res, 200, { ok: true, data: { nik: c.nik, birth_place: c.birth_place, birth_date: c.birth_date, marital_status: c.marital_status, full_name: c.full_name, phone: c.phone, kecamatan: c.kecamatan, alamat: c.alamat, face_score: c.face_score, liveness_passed: c.liveness_passed, ocr_completed: c.ocr_completed, kyc_consent_at: c.kyc_consent_at, status_kyc: c.status_kyc, catatan_kyc: c.catatan_kyc, has_ktp: !!c.ktp_file, has_selfie: !!c.selfie_file } });
});
app.post('/api/v2/verification/kyc/', auth, upload.fields([{ name: 'ktp_file', maxCount: 1 }, { name: 'selfie_file', maxCount: 1 }]), async (req, res, next) => {
  try {
    const c = req.user;
    if (c.role !== 'customer') return fail(res, 'e-KYC hanya untuk akun pelanggan.', 403);
    if (c.status_kyc === 'terverifikasi') return fail(res, 'Akun ini sudah terverifikasi.', 409);
    if (c.status_kyc === 'menunggu') return fail(res, 'Pengajuan e-KYC Anda sedang ditinjau admin.', 409);
    const data = req.body || {}; const nik = String(data.nik || '').replace(/\D+/g, ''); const fullName = String(data.full_name || '').trim();
    const birthPlace = String(data.birth_place || '').trim(); const birthDate = String(data.birth_date || '').trim() || null;
    const maritalStatus = String(data.marital_status || '').trim(); const phone = String(data.phone || '').trim();
    const district = String(data.kecamatan || '').trim(); const address = String(data.alamat || '').trim();
    const score = Number(data.face_score); const liveness = asBool(data.liveness_passed); const ocr = asBool(data.ocr_completed);
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return fail(res, 'Tanggal lahir hasil OCR tidak valid. Periksa kembali tanggalnya.');
    if (!asBool(data.kyc_consent)) return fail(res, 'Setujui pemrosesan foto identitas sebelum mengirim pengajuan.');
    if (!liveness || !ocr || !Number.isFinite(score) || score <= 0 || score > 100) return fail(res, 'Selesaikan OCR, tantangan selfie, dan pencocokan wajah terlebih dahulu.');
    if (nik.length !== 16 || !fullName || !phone || !district || !address) return fail(res, 'Lengkapi data e-KTP, kontak, alamat, dan pemeriksaan awal foto.');
    const ktpFile = req.files?.ktp_file?.[0]; const selfieFile = req.files?.selfie_file?.[0];
    if (!ktpFile || !selfieFile) return fail(res, 'Ambil foto e-KTP dan selfie langsung melalui kamera.');
    const ktp = await putMedia({ file: ktpFile, ownerId: c.id, kind: 'ktp', isPrivate: true });
    let selfie;
    try { selfie = await putMedia({ file: selfieFile, ownerId: c.id, kind: 'selfie', isPrivate: true }); }
    catch (error) { await query('DELETE FROM app_media WHERE media_key=$1', [ktp.key]); throw error; }
    const { rows } = await query(`UPDATE accounts_customers SET full_name=$1,phone=$2,wa_verified=CASE WHEN phone<>$2 THEN false ELSE wa_verified END,
      nik=$3,birth_place=$4,birth_date=$5,marital_status=$6,kecamatan=$7,alamat=$8,ktp_file=$9,selfie_file=$10,face_score=$11,
      liveness_passed=true,ocr_completed=true,kyc_consent_at=now(),status_kyc='menunggu',catatan_kyc='' WHERE id=$12 RETURNING *`,
    [fullName, phone, nik, birthPlace, birthDate, maritalStatus, district, address, ktp.key, selfie.key, score.toFixed(2), c.id]);
    await notifyAdmins('kyc_review', 'Pengajuan e-KYC menunggu', `${fullName} mengirim dokumen e-KYC untuk ditinjau.`, '?view=admin&section=users&users_view=kyc');
    return send(res, 200, { ok: true, message: 'Dokumen e-KYC berhasil dikirim dan sedang menunggu pemeriksaan admin.', data: publicCustomer(rows[0]) });
  } catch (error) { if (error instanceof multer.MulterError || error.message?.startsWith('File ')) return fail(res, error.message); return next(error); }
});
app.post('/api/v2/verification/kyc/review-request/', auth, async (req, res, next) => {
  try {
    const c = req.user;
    if (c.role !== 'customer') return fail(res, 'Permintaan pemeriksaan hanya untuk akun pelanggan.', 403);
    if (c.status_kyc === 'terverifikasi') return fail(res, 'Akun ini sudah terverifikasi.', 409);
    if (c.status_kyc === 'menunggu') return fail(res, 'Permintaan Anda sudah menunggu pemeriksaan admin.', 409);
    if (!c.ktp_file || !c.selfie_file) return fail(res, 'Kirim data e-KTP dan selfie terlebih dahulu.');
    const { rows } = await query("UPDATE accounts_customers SET status_kyc='menunggu',catatan_kyc='' WHERE id=$1 RETURNING *", [c.id]);
    await notifyAdmins('kyc_review', 'Pengajuan e-KYC menunggu', `${c.full_name} meminta pemeriksaan dokumen e-KYC.`, '?view=admin&section=users&users_view=kyc');
    return send(res, 200, { ok: true, message: 'Permintaan pemeriksaan sudah dikirim kepada admin.', data: publicCustomer(rows[0]) });
  } catch (error) { return next(error); }
});

app.get('/api/v2/admin/catalog/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const { rows: units } = await query(`SELECT d.*, GREATEST(d.stock_quantity-count(b.id)::int,0) AS available_stock FROM catalog_devices d LEFT JOIN booking_bookings b
      ON b.device_id=d.id AND b.returned_at IS NULL AND (b.status='approved' OR (b.status='pending' AND (b.payment_method<>'qris' OR b.payment_status='paid' OR b.qris_expires_at>now()))) GROUP BY d.id ORDER BY d.name`);
    const [{ rows: promos }, { rows: rates }] = await Promise.all([
      query('SELECT * FROM catalog_promotions ORDER BY created_at DESC'),
      query('SELECT id,district,distance_km,shipping_fee,is_active FROM booking_shipping_rates ORDER BY distance_km,district'),
    ]);
    return send(res, 200, { ok: true, data: { units: units.map(publicUnit), promos: promos.map(publicPromo), shipping_rates: rates } });
  } catch (error) { return next(error); }
});
app.post('/api/v2/admin/catalog/', auth, upload.single('unit_image'), async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const data = req.body || {}; const kind = String(data.kind || '');
    if (kind === 'unit') {
      const name = String(data.name || '').trim(); const series = String(data.series || 'Basic');
      if (!name || name.length > 100 || !['Basic', 'Pro'].includes(series)) return fail(res, 'Nama unit atau seri tidak valid.');
      const rates = Object.fromEntries(['rate_1h','rate_6h','rate_12h','daily_rate','stock_quantity'].map((key) => [key, asInt(data[key])]));
      if (Object.entries(rates).some(([key, value]) => value < 0 || value > (key === 'stock_quantity' ? 100_000 : 100_000_000))) return fail(res, 'Tarif atau jumlah stok melebihi batas.');
      const id = asInt(data.id); let imagePath = '';
      const existing = id ? (await query('SELECT * FROM catalog_devices WHERE id=$1', [id])).rows[0] : null;
      if (id && !existing) return fail(res, 'Unit tidak ditemukan.', 404);
      imagePath = existing?.image_path || '';
      if (req.file) imagePath = (await putMedia({ file: req.file, kind: `unit_${id || 'new'}`, isPrivate: false })).path;
      let row;
      if (existing) {
        ({ rows: [row] } = await query(`UPDATE catalog_devices SET name=$1,series=$2,color=$3,storage=$4,rate_1h=$5,rate_6h=$6,rate_12h=$7,daily_rate=$8,stock_quantity=$9,description=$10,image_path=$11
          WHERE id=$12 RETURNING *`, [name, series, String(data.color || '').trim().slice(0,50), String(data.storage || '').trim().slice(0,30), rates.rate_1h, rates.rate_6h, rates.rate_12h, rates.daily_rate, rates.stock_quantity, String(data.description || '').trim().slice(0,500), imagePath, id]));
      } else {
        const slug = `${slugify(name)}-${crypto.randomBytes(3).toString('hex')}`;
        ({ rows: [row] } = await query(`INSERT INTO catalog_devices(slug,name,series,color,storage,rate_1h,rate_6h,rate_12h,daily_rate,stock_quantity,description,image_path,is_active,created_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,now()) RETURNING *`, [slug, name, series, String(data.color || '').trim().slice(0,50), String(data.storage || '').trim().slice(0,30), rates.rate_1h, rates.rate_6h, rates.rate_12h, rates.daily_rate, rates.stock_quantity, String(data.description || '').trim().slice(0,500), imagePath]));
      }
      return send(res, 200, { ok: true, data: publicUnit(row) });
    }
    if (kind === 'promo') {
      const title = String(data.title || '').trim(); const description = String(data.description || '').trim(); const type = String(data.promo_type || 'special');
      if (!title || !description || title.length > 140 || description.length > 3000 || !['discount','bonus','special'].includes(type)) return fail(res, 'Data promo tidak valid.');
      const starts = data.starts_on || null; const ends = data.ends_on || null;
      if (starts && ends && ends < starts) return fail(res, 'Tanggal berakhir promo harus setelah tanggal mulai.');
      let row;
      if (data.id) ({ rows: [row] } = await query(`UPDATE catalog_promotions SET title=$1,description=$2,promo_type=$3,promo_value=$4,starts_on=$5,ends_on=$6 WHERE id=$7 RETURNING *`, [title, description, type, String(data.promo_value || '').trim().slice(0,80), starts, ends, asInt(data.id)]));
      else ({ rows: [row] } = await query(`INSERT INTO catalog_promotions(title,description,promo_type,promo_value,starts_on,ends_on,is_active,created_at) VALUES($1,$2,$3,$4,$5,$6,true,now()) RETURNING *`, [title, description, type, String(data.promo_value || '').trim().slice(0,80), starts, ends]));
      if (!row) return fail(res, 'Promo tidak ditemukan.', 404);
      return send(res, 200, { ok: true, data: publicPromo(row) });
    }
    return fail(res, 'Jenis data admin tidak dikenal.');
  } catch (error) { if (error instanceof multer.MulterError || error.message?.startsWith('File ')) return fail(res, error.message); return next(error); }
});
app.patch('/api/v2/admin/catalog/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const table = req.body?.kind === 'unit' ? 'catalog_devices' : req.body?.kind === 'promo' ? 'catalog_promotions' : '';
    if (!table) return fail(res, 'Jenis data admin tidak dikenal.');
    const { rows } = await query(`UPDATE ${table} SET is_active=NOT is_active WHERE id=$1 RETURNING *`, [asInt(req.body.id)]);
    if (!rows[0]) return fail(res, req.body.kind === 'unit' ? 'Unit tidak ditemukan.' : 'Promo tidak ditemukan.', 404);
    return send(res, 200, { ok: true, data: req.body.kind === 'unit' ? publicUnit(rows[0]) : publicPromo(rows[0]) });
  } catch (error) { return next(error); }
});
app.patch('/api/v2/admin/shipping-rates/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    if (!Array.isArray(req.body?.rates)) return fail(res, 'Daftar tarif tidak valid.');
    await withTransaction(async (client) => {
      for (const item of req.body.rates) {
        const distance = Number(item.distance_km); const fee = Number(item.shipping_fee);
        if (!Number.isFinite(distance) || !Number.isFinite(fee) || distance < 0 || fee < 0) throw new Error('Salah satu tarif tidak valid.');
        const result = await client.query('UPDATE booking_shipping_rates SET distance_km=$1,shipping_fee=$2,is_active=$3 WHERE id=$4', [distance, Math.trunc(fee), asBool(item.is_active), asInt(item.id)]);
        if (!result.rowCount) throw new Error('Salah satu tarif tidak valid.');
      }
    });
    return send(res, 200, { ok: true });
  } catch (error) { if (error.message === 'Salah satu tarif tidak valid.') return fail(res, error.message); return next(error); }
});

app.get('/api/v2/admin/users/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const { rows } = await query(`SELECT c.id,c.full_name,c.username,c.email,c.role,c.phone,COALESCE(c.account_status,'active') AS account_status,c.account_status_note,c.wa_verified,c.nik,c.birth_place,c.birth_date,c.marital_status,c.kecamatan,c.alamat,c.face_score,c.liveness_passed,c.ocr_completed,c.kyc_consent_at,c.status_kyc,c.catatan_kyc,COALESCE(c.ktp_file,'')<>'' AS has_ktp,COALESCE(c.selfie_file,'')<>'' AS has_selfie,c.profile_photo,c.created_at,
      count(b.id) FILTER (WHERE b.status IN ('pending','approved','completed'))::int AS booking_count,
      COALESCE(sum(b.estimated_total) FILTER (WHERE b.payment_status='paid' AND b.status NOT IN ('cancelled','rejected')),0) AS paid_total,
      max(b.created_at) AS last_booking
      FROM accounts_customers c LEFT JOIN booking_bookings b ON b.user_id=c.id GROUP BY c.id
      ORDER BY CASE c.status_kyc WHEN 'menunggu' THEN 0 WHEN 'ditolak' THEN 1 WHEN 'belum' THEN 2 ELSE 3 END,c.created_at DESC,c.id DESC`);
    const data = rows.map((u) => ({ ...u, paid_total: Number(u.paid_total), has_kyc_media: u.has_ktp || u.has_selfie }));
    return send(res, 200, { ok: true, data });
  } catch (error) { return next(error); }
});
app.patch('/api/v2/admin/users/:userId/kyc/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const status = String(req.body?.status_kyc || ''); const note = String(req.body?.catatan_kyc || '').trim();
    const { rows } = await query('SELECT * FROM accounts_customers WHERE id=$1', [asInt(req.params.userId)]); const u = rows[0];
    if (!u || u.role !== 'customer') return fail(res, 'Pelanggan tidak ditemukan.', 404);
    if (!['terverifikasi','ditolak'].includes(status) || note.length > 255) return fail(res, 'Status atau catatan verifikasi tidak valid.');
    if (!['menunggu','ditolak'].includes(u.status_kyc)) return fail(res, 'Hanya pengajuan menunggu atau ditolak yang dapat ditinjau.', 409);
    if (status === 'terverifikasi' && (String(u.nik || '').replace(/\D/g,'').length !== 16 || !u.ktp_file || !u.selfie_file)) return fail(res, 'Tidak dapat menyetujui e-KYC: NIK 16 digit, foto e-KTP, dan selfie wajib tersedia.');
    await query('UPDATE accounts_customers SET status_kyc=$1,catatan_kyc=$2 WHERE id=$3', [status, note, u.id]);
    const label = status === 'terverifikasi' ? 'terverifikasi' : 'ditolak';
    await createNotification(u.id, 'kyc_status', 'Status e-KYC diperbarui', `Pengajuan e-KYC Anda ${label}.${note ? ` Catatan admin: ${note}` : ''}`, '?view=kyc');
    return send(res, 200, { ok: true });
  } catch (error) { return next(error); }
});
app.patch('/api/v2/admin/users/:userId/status/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const status = String(req.body?.account_status || ''); const note = String(req.body?.account_status_note || '').trim();
    if (!['active','suspended','banned'].includes(status) || note.length > 255) return fail(res, 'Status atau catatan akun tidak valid.');
    const { rows } = await query("UPDATE accounts_customers SET account_status=$1,account_status_note=$2 WHERE id=$3 AND role='customer' RETURNING id,account_status,account_status_note", [status, status === 'active' ? '' : note, asInt(req.params.userId)]);
    if (!rows[0]) return fail(res, 'Pelanggan tidak ditemukan.', 404);
    return send(res, 200, { ok: true, data: rows[0] });
  } catch (error) { return next(error); }
});

app.get('/api/v2/media/:key/', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM app_media WHERE media_key=$1', [req.params.key]); const media = rows[0];
    if (!media) return fail(res, 'Media tidak ditemukan.', 404);
    if (media.is_private) {
      const session = cookieMap(req).igadget_session || ''; const parts = session.split('.');
      const id = Number(parts[0]); const data = `${parts[0]}.${parts[1]}`; const expected = crypto.createHmac('sha256', sessionSecret).update(data).digest();
      let actual; try { actual = Buffer.from(parts[2] || '', 'base64url'); } catch { actual = Buffer.alloc(0); }
      if (!id || Number(parts[1]) < Date.now() / 1000 || actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return fail(res, 'Media tidak ditemukan.', 404);
      const { rows: accounts } = await query('SELECT role FROM accounts_customers WHERE id=$1', [id]);
      if (accounts[0]?.role !== 'admin') return fail(res, 'Media tidak ditemukan.', 404);
    }
    res.set('Cache-Control', 'private, no-store'); res.set('X-Content-Type-Options', 'nosniff'); res.type(media.mime_type);
    return res.send(media.content);
  } catch (error) { return next(error); }
});
app.get('/api/v2/admin/users/:userId/media/:kind/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res) || !['ktp','selfie'].includes(req.params.kind)) return fail(res, 'Media tidak ditemukan.', 404);
    const column = req.params.kind === 'ktp' ? 'ktp_file' : 'selfie_file';
    const { rows } = await query(`SELECT m.* FROM accounts_customers c JOIN app_media m ON m.media_key=c.${column} WHERE c.id=$1 AND m.owner_id=c.id AND m.kind=$2 AND m.is_private=true`, [asInt(req.params.userId), req.params.kind]);
    if (!rows[0]) return fail(res, 'Media tidak ditemukan.', 404);
    res.set('Cache-Control', 'private, no-store'); res.set('X-Content-Type-Options', 'nosniff'); res.type(rows[0].mime_type);
    return res.send(rows[0].content);
  } catch (error) { return next(error); }
});

app.get('/api/v2/admin/reports/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const [{ rows: totalsRows }, { rows: statuses }, { rows: areas }, { rows: topUnits }, { rows: payments }, { rows: monthlyRows }, { rows: royalRows }] = await Promise.all([
      query(`SELECT (SELECT count(*)::int FROM booking_bookings) AS bookings,
        (SELECT COALESCE(sum(estimated_total),0) FROM booking_bookings WHERE payment_status='paid' AND status NOT IN ('cancelled','rejected')) AS paid_revenue,
        (SELECT count(*)::int FROM accounts_customers WHERE role='customer') AS customers,
        (SELECT count(*)::int FROM catalog_devices WHERE is_active=true) AS units`),
      query('SELECT status,count(*)::int AS total FROM booking_bookings GROUP BY status ORDER BY status'),
      query("SELECT district,count(*)::int AS total FROM booking_bookings WHERE status<>'cancelled' GROUP BY district ORDER BY total DESC"),
      query(`SELECT d.name,count(b.id) FILTER (WHERE b.status NOT IN ('cancelled','rejected'))::int AS booking_count,
        COALESCE(sum(b.estimated_total) FILTER (WHERE b.payment_status='paid' AND b.status NOT IN ('cancelled','rejected')),0) AS revenue
        FROM catalog_devices d LEFT JOIN booking_bookings b ON b.device_id=d.id GROUP BY d.id ORDER BY booking_count DESC LIMIT 8`),
      query('SELECT payment_method,payment_status,count(*)::int AS total FROM booking_bookings GROUP BY payment_method,payment_status ORDER BY payment_method,payment_status'),
      query(`SELECT to_char(month_start,'YYYY-MM') AS month_key FROM generate_series(date_trunc('month',now() AT TIME ZONE 'Asia/Jakarta')-interval '11 months',date_trunc('month',now() AT TIME ZONE 'Asia/Jakarta'),interval '1 month') AS months(month_start)`),
      query(`SELECT c.id,c.full_name,c.username,c.email,c.profile_photo,c.status_kyc,
        count(b.id) FILTER (WHERE b.status IN ('pending','approved','completed'))::int AS active_bookings,
        COALESCE(sum(b.estimated_total) FILTER (WHERE b.payment_status='paid' AND b.status NOT IN ('cancelled','rejected')),0) AS paid_total,
        count(b.id) FILTER (WHERE b.payment_status='paid' AND b.status NOT IN ('cancelled','rejected'))::int AS paid_booking_count,
        max(b.created_at) AS last_booking
        FROM accounts_customers c JOIN booking_bookings b ON b.user_id=c.id WHERE c.role='customer'
        GROUP BY c.id HAVING count(b.id) FILTER (WHERE b.status IN ('pending','approved','completed'))>0
        ORDER BY paid_total DESC,paid_booking_count DESC,active_bookings DESC,c.full_name`),
    ]);
    const monthlyByKey = new Map(monthlyRows.map((row) => [row.month_key, { revenue: 0, bookings: 0 }]));
    const { rows: aggregates } = await query(`SELECT to_char(date_trunc('month',created_at AT TIME ZONE 'Asia/Jakarta'),'YYYY-MM') AS month_key,
      COALESCE(sum(estimated_total) FILTER (WHERE payment_status='paid' AND status NOT IN ('cancelled','rejected')),0) AS revenue,count(*)::int AS bookings
      FROM booking_bookings WHERE created_at >= date_trunc('month',now() AT TIME ZONE 'Asia/Jakarta')-interval '11 months' GROUP BY 1`);
    for (const row of aggregates) monthlyByKey.set(row.month_key, { revenue: Number(row.revenue), bookings: row.bookings });
    const monthly = [...monthlyByKey.entries()].map(([month_key, value]) => { const [year, month_number] = month_key.split('-').map(Number); return { year, month_number, ...value }; });
    const customers = royalRows.map((row) => ({ ...row, paid_total: Number(row.paid_total) }));
    const activeCustomers = customers.length;
    const paidValues = customers.map((row) => Number(row.paid_total)).filter((n) => n > 0);
    return send(res, 200, { ok: true, data: {
      totals: { ...totalsRows[0], paid_revenue: Number(totalsRows[0].paid_revenue) }, monthly, statuses, areas,
      top_units: topUnits.map((row) => ({ ...row, revenue: Number(row.revenue) })), payments,
      royal_customers: customers.slice(0, 10),
      royal_summary: { active_customers: activeCustomers, repeat_customers: customers.filter((row) => row.active_bookings >= 2).length, average_paid: paidValues.length ? Math.round(paidValues.reduce((sum, n) => sum + n, 0) / paidValues.length) : 0 },
    } });
  } catch (error) { return next(error); }
});

app.get('/api/v2/bookings/', auth, async (req, res, next) => {
  try {
    const values = []; const filter = req.user.role === 'admin' ? '' : 'WHERE b.user_id=$1';
    if (filter) values.push(req.user.id);
    const { rows } = await query(`SELECT b.*,b.device_id,u.name AS unit_name,u.image_path AS unit_image FROM booking_bookings b JOIN catalog_devices u ON u.id=b.device_id ${filter} ORDER BY b.created_at DESC`, values);
    return send(res, 200, { ok: true, data: rows.map(publicBooking) });
  } catch (error) { return next(error); }
});
app.post('/api/v2/bookings/', auth, async (req, res, next) => {
  try {
    const c = req.user; const data = req.body || {};
    if (c.role !== 'customer') return fail(res, 'Akun admin tidak dapat membuat booking pelanggan.');
    if (!c.wa_verified) return fail(res, 'Booking wajib memverifikasi nomor WhatsApp terlebih dahulu.');
    if (c.status_kyc !== 'terverifikasi') return fail(res, 'Booking hanya dapat dilakukan setelah verifikasi e-KTP dan wajah.');
    const villageMap = JSON.parse(await fs.readFile(path.join(projectDir, 'assets/data/sumenep-villages.json'), 'utf8'));
    const unitId = asInt(data.unit_id); const district = String(data.district || '').trim(); const village = String(data.village || '').trim();
    const startDate = String(data.start_date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < localDate() || !district || !Array.isArray(villageMap[district]) || !villageMap[district].includes(village)) return fail(res, 'Periksa kembali kecamatan, desa, dan tanggal booking.');
    let unit; let value; let days; let durationUnit;
    const packageMatch = String(data.duration_package || '').match(/^(1|6|12|24)_hour$/);
    const dayMatch = String(data.duration_package || '').match(/^([1-9]|[12][0-9]|30)_day$/);
    if (packageMatch) { durationUnit = 'hour'; value = Number(packageMatch[1]); days = 1; }
    else if (dayMatch) { durationUnit = 'day'; value = Number(dayMatch[1]); days = value; }
    else { days = asInt(data.duration_days); value = days; durationUnit = 'day'; if (days < 1 || days > 30) return fail(res, 'Paket durasi booking tidak valid.'); }
    const notes = String(data.notes || '').trim(); if (notes.length > 500) return fail(res, 'Catatan booking maksimal 500 karakter.');
    let startTime = String(data.start_time || '09:00').trim(); if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(startTime)) startTime = '09:00'; startTime = startTime.slice(0, 5);
    let deliveryMethod = ['outlet','delivery'].includes(data.delivery_method) ? data.delivery_method : 'outlet';
    let deliveryAddress = String(data.delivery_address || '').trim();
    if (deliveryMethod === 'delivery' && (!deliveryAddress || deliveryAddress.length > 255)) return fail(res, 'Harap isi alamat lengkap pengantaran (maksimal 255 karakter).');
    if (deliveryMethod === 'outlet') deliveryAddress = '';
    const paymentMethod = ['qris','cod'].includes(data.payment_method) ? data.payment_method : 'cod';
    const result = await withTransaction(async (client) => {
      const exists = await client.query(`SELECT id FROM booking_bookings WHERE user_id=$1 AND returned_at IS NULL AND
        (status='approved' OR (status='pending' AND (payment_method<>'qris' OR payment_status='paid' OR qris_expires_at>now()))) LIMIT 1`, [c.id]);
      if (exists.rowCount) return fail(res, 'Selesaikan booking yang sedang menunggu atau pengembalian unit sebelum membuat booking baru.');
      const locked = await client.query('SELECT * FROM catalog_devices WHERE id=$1 AND is_active=true FOR UPDATE', [unitId]); unit = locked.rows[0];
      if (!unit) return fail(res, 'Unit tidak ditemukan atau sedang tidak aktif.');
      const rates = { 1: Number(unit.rate_1h), 6: Number(unit.rate_6h), 12: Number(unit.rate_12h), 24: Number(unit.daily_rate) };
      const baseTotal = durationUnit === 'hour' ? (rates[value] || 0) : Number(unit.daily_rate) * value;
      if (Number(unit.daily_rate) < 1 && Number(unit.rate_1h) < 1) return fail(res, 'Unit belum tersedia untuk booking online.');
      if (baseTotal < 1) return fail(res, 'Paket durasi yang dipilih belum tersedia untuk unit ini.');
      const today = localDate(); let promo = null;
      if (data.promo_id) promo = (await client.query('SELECT * FROM catalog_promotions WHERE id=$1 AND is_active=true AND (starts_on IS NULL OR starts_on<=$2) AND (ends_on IS NULL OR ends_on>=$2)', [asInt(data.promo_id), today])).rows[0] || null;
      else if (data.voucher_code) promo = (await client.query('SELECT * FROM catalog_promotions WHERE is_active=true AND (starts_on IS NULL OR starts_on<=$1) AND (ends_on IS NULL OR ends_on>=$1) AND (promo_value=$2 OR title=$2) LIMIT 1', [today, String(data.voucher_code).trim()])).rows[0] || null;
      let discount = 0;
      if (promo?.promo_type === 'discount' && promo.promo_value) {
        const promoValue = String(promo.promo_value).trim();
        if (promoValue.endsWith('%')) { const percentage = Math.min(100, Math.max(0, Number.parseFloat(promoValue.slice(0,-1)) || 0)); discount = Math.min(baseTotal, Math.floor(baseTotal * percentage / 100 + 0.5)); }
        else discount = Math.min(baseTotal, Math.max(0, asInt(promoValue.replace(/\D+/g,''))));
      }
      let shipping = 0;
      if (deliveryMethod === 'delivery') {
        const rate = (await client.query('SELECT shipping_fee FROM booking_shipping_rates WHERE district=$1 AND is_active=true', [district])).rows[0];
        if (!rate) return fail(res, 'Pengantaran ke kecamatan tersebut belum tersedia.');
        shipping = Number(rate.shipping_fee);
      }
      const reserved = await client.query(`SELECT count(*)::int AS total FROM booking_bookings WHERE device_id=$1 AND returned_at IS NULL AND
        (status='approved' OR (status='pending' AND (payment_method<>'qris' OR payment_status='paid' OR qris_expires_at>now())))`, [unit.id]);
      if (reserved.rows[0].total >= Number(unit.stock_quantity)) return fail(res, 'Stok unit sedang habis. Silakan pilih unit lain atau coba lagi nanti.');
      const total = Math.max(0, baseTotal - discount) + shipping;
      const bookingCode = `IGD-${localDate().replaceAll('-','').slice(2)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      let paymentStatus = 'unpaid'; let qr = {}; let qrError = '';
      if (paymentMethod === 'qris' && total > 0) {
        try { qr = await midtransCharge(bookingCode, total, c); paymentStatus = 'pending_verification'; }
        catch (error) { qrError = error.message; }
      }
      const expiry = qr.expiry_time ? new Date(qr.expiry_time) : (qr.qr_url || qr.qr_string ? new Date(Date.now() + 15 * 60_000) : null);
      const values = [bookingCode,c.id,unit.id,c.full_name,c.phone||'',district,village,startDate,startTime,days,durationUnit,value,total,deliveryMethod,shipping,deliveryAddress,promo?.id||null,promo?(promo.promo_value||promo.title):'',discount,paymentMethod,paymentStatus,qr.order_id||'',qr.transaction_id||'',qr.qr_url||'',qr.qr_string||'',expiry,notes];
      const { rows } = await client.query(`INSERT INTO booking_bookings(booking_code,user_id,device_id,renter_name,renter_phone,district,village,start_date,start_time,duration_days,duration_unit,duration_value,estimated_total,delivery_method,shipping_fee,delivery_address,promo_id,promo_code,discount_amount,payment_method,payment_status,midtrans_order_id,midtrans_transaction_id,qris_qr_url,qris_qr_string,qris_expires_at,notes,status,created_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,'pending',now()) RETURNING id`, values);
      const booking = await getBooking(rows[0].id, client);
      let message = 'Booking berhasil dibuat.';
      if (paymentMethod === 'qris') message = `Booking ${bookingCode} dibuat.${qr.qr_url || qr.qr_string ? ' QRIS siap dipindai.' : ` QRIS belum terbentuk: ${qrError}`}`;
      return { booking, message, unitName: unit.name };
    });
    if (!res.headersSent) {
      const { booking, message, unitName } = result;
      if (!booking) return;
      await notifyAdmins('booking_new','Booking baru masuk',`${c.full_name} mengajukan rental ${unitName} (${booking.booking_code}).`);
      return send(res, 201, { ok: true, message, data: booking });
    }
  } catch (error) { return next(error); }
});

app.post('/api/v2/bookings/:id/cancel/', auth, async (req, res, next) => {
  try {
    const booking = await getBooking(asInt(req.params.id));
    if (!booking || booking.user_id !== req.user.id) return fail(res, 'Booking tidak ditemukan.', 404);
    if (booking.status !== 'pending' || booking.payment_status === 'paid') return fail(res, 'Booking tidak dapat dibatalkan karena statusnya sudah berubah atau pembayaran sudah lunas.', 409);
    if (booking.payment_method === 'qris' && booking.midtrans_order_id) {
      let provider;
      try { provider = await midtransStatus(booking.midtrans_order_id); } catch (error) { return fail(res, error.message, 503); }
      if (provider.payment_status === 'paid') { await query("UPDATE booking_bookings SET payment_status='paid',midtrans_transaction_id=COALESCE(NULLIF($1,''),midtrans_transaction_id) WHERE id=$2", [provider.transaction_id, booking.id]); return fail(res, 'Pembayaran QRIS sudah diterima, jadi booking tidak dapat dibatalkan.', 409); }
      if (provider.transaction_status === 'pending') {
        try { await midtransCancel(booking.midtrans_order_id); }
        catch {
          try { provider = await midtransStatus(booking.midtrans_order_id); } catch { return fail(res, 'Status QRIS belum dapat dipastikan; booking tetap aktif.', 503); }
          if (provider.payment_status === 'paid') { await query("UPDATE booking_bookings SET payment_status='paid' WHERE id=$1", [booking.id]); return fail(res, 'Pembayaran QRIS sudah diterima, jadi booking tidak dapat dibatalkan.', 409); }
          if (!['cancel','expire','deny','failure'].includes(provider.transaction_status)) return fail(res, 'Transaksi QRIS belum berhasil dibatalkan. Booking tetap aktif.', 503);
        }
      } else if (!['cancel','expire','deny','failure'].includes(provider.transaction_status)) return fail(res, 'Status QRIS tidak memungkinkan pembatalan.', 409);
    }
    const result = await query("UPDATE booking_bookings SET status='cancelled' WHERE id=$1 AND user_id=$2 AND status='pending' AND payment_status<>'paid' RETURNING id", [booking.id, req.user.id]);
    if (!result.rowCount) return fail(res, 'Status booking berubah; muat ulang lalu coba kembali.', 409);
    await notifyAdmins('booking_cancelled','Booking dibatalkan',`${req.user.full_name} membatalkan booking ${booking.booking_code}.`);
    return send(res, 200, { ok: true, message: 'Booking berhasil dibatalkan.' });
  } catch (error) { return next(error); }
});
app.post('/api/v2/bookings/:id/return-request/', auth, async (req, res, next) => {
  try {
    const { rows } = await query("UPDATE booking_bookings SET return_requested_at=now() WHERE id=$1 AND user_id=$2 AND status='approved' AND return_requested_at IS NULL RETURNING id,user_id,booking_code,renter_name,device_id", [asInt(req.params.id), req.user.id]);
    const booking = rows[0]; if (!booking) return fail(res, 'Permintaan pengembalian tidak dapat diproses.', 409);
    const unit = (await query('SELECT name FROM catalog_devices WHERE id=$1', [booking.device_id])).rows[0];
    await notifyAdmins('return_requested','Pengembalian diminta',`${booking.renter_name} meminta pengembalian unit ${unit?.name||''} (${booking.booking_code}).`);
    return send(res, 200, { ok: true, message: 'Permintaan pengembalian sudah dikirim.' });
  } catch (error) { return next(error); }
});
app.patch('/api/v2/admin/bookings/:id/status/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const status = String(req.body?.status || ''); const note = String(req.body?.admin_note || '').trim();
    if (!['pending','approved','rejected','completed','cancelled'].includes(status)) return fail(res, 'Status booking tidak valid.');
    if (note.length > 500) return fail(res, 'Catatan admin maksimal 500 karakter.');
    const { rows: priorRows } = await query('SELECT * FROM booking_bookings WHERE id=$1', [asInt(req.params.id)]); const prior = priorRows[0];
    if (!prior) return fail(res, 'Booking tidak ditemukan.', 404);
    let paymentStatus = String(req.body?.payment_status || prior.payment_status);
    if (!['unpaid','pending_verification','paid'].includes(paymentStatus)) paymentStatus = prior.payment_status;
    if (status === 'approved' && prior.payment_method === 'qris' && paymentStatus !== 'paid') return fail(res, 'Booking QRIS hanya dapat disetujui setelah pembayaran lunas.', 409);
    if (status === 'completed' && prior.status !== 'completed' && !prior.return_requested_at) return fail(res, 'Pelanggan harus mengajukan pengembalian sebelum booking diselesaikan.', 409);
    const fields = [status,paymentStatus,note]; let setClause = 'status=$1,payment_status=$2,admin_note=$3';
    if (status === 'approved' && (!prior.approved_at || !prior.due_at)) {
      const startAt = new Date(`${dateOnly(prior.start_date)}T${prior.start_time || '09:00'}+07:00`);
      const begins = startAt < new Date() ? new Date() : startAt;
      const ends = new Date(begins.getTime() + (prior.duration_unit === 'hour' ? Number(prior.duration_value) * 3600_000 : Number(prior.duration_value) * 86400_000));
      setClause += ',approved_at=COALESCE(approved_at,now()),rental_started_at=COALESCE(rental_started_at,$4),due_at=COALESCE(due_at,$5)'; fields.push(begins, ends);
    }
    if (status === 'completed') setClause += ',returned_at=COALESCE(returned_at,now())';
    fields.push(prior.id);
    await query(`UPDATE booking_bookings SET ${setClause} WHERE id=$${fields.length}`, fields);
    const updated = await getBooking(prior.id);
    if (prior.status !== updated.status) {
      const labels = { approved:'disetujui',rejected:'ditolak',completed:'selesai',cancelled:'dibatalkan',pending:'menunggu ditinjau' };
      await createNotification(prior.user_id,'booking_status','Status booking diperbarui',`Booking ${prior.booking_code} ${labels[updated.status]} oleh admin.`);
    }
    if (prior.payment_status !== updated.payment_status) await createNotification(prior.user_id,'payment_status','Status pembayaran diperbarui',updated.payment_status === 'paid' ? 'Pembayaran booking Anda telah dikonfirmasi lunas.' : `Status pembayaran booking ${prior.booking_code} berubah menjadi ${updated.payment_status}.`);
    return send(res, 200, { ok: true, data: updated });
  } catch (error) { return next(error); }
});
app.post('/api/v2/admin/bookings/:id/confirm-return/', auth, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const { rows } = await query("UPDATE booking_bookings SET status='completed',returned_at=now() WHERE id=$1 AND status='approved' AND return_requested_at IS NOT NULL RETURNING id,user_id,booking_code", [asInt(req.params.id)]);
    if (!rows[0]) return fail(res, 'Pengembalian belum diminta atau booking tidak aktif.', 409);
    await createNotification(rows[0].user_id,'booking_returned','Pengembalian dikonfirmasi',`Unit untuk booking ${rows[0].booking_code} telah diterima kembali.`);
    return send(res, 200, { ok: true, message: 'Pengembalian booking dikonfirmasi.' });
  } catch (error) { return next(error); }
});

app.get('/api/v2/payments/qris/status/', auth, async (req, res, next) => {
  try {
    const code = String(req.query.code || '').trim();
    const { rows } = await query('SELECT * FROM booking_bookings WHERE booking_code=$1 AND user_id=$2', [code, req.user.id]);
    const booking = rows[0]; if (!booking) return fail(res, 'Booking tidak ditemukan.', 404);
    if (booking.payment_status === 'paid') return send(res, 200, { ok: true, payment_status: 'paid', message: 'Pembayaran sudah lunas.' });
    let provider; try { provider = await midtransStatus(booking.midtrans_order_id || booking.booking_code); } catch (error) { return send(res, 503, { ok: false, payment_status: booking.payment_status, message: error.message }); }
    const paymentStatus = booking.payment_status === 'paid' ? 'paid' : provider.payment_status;
    await query("UPDATE booking_bookings SET payment_status=$1,midtrans_transaction_id=COALESCE(NULLIF($2,''),midtrans_transaction_id) WHERE id=$3", [paymentStatus, provider.transaction_id, booking.id]);
    if (booking.payment_status !== paymentStatus) await createNotification(booking.user_id,'payment_status',paymentStatus === 'paid' ? 'Pembayaran berhasil' : 'Status pembayaran diperbarui',paymentStatus === 'paid' ? `Pembayaran booking ${booking.booking_code} telah dikonfirmasi lunas.` : `Status pembayaran booking ${booking.booking_code} berubah menjadi ${paymentStatus}.`);
    return send(res, 200, { ok: true, transaction_status: provider.transaction_status, payment_status: paymentStatus });
  } catch (error) { return next(error); }
});
app.post('/api/v2/payments/midtrans/webhook/', async (req, res, next) => {
  try {
    const payload = req.body || {}; const key = process.env.MIDTRANS_SERVER_KEY || '';
    const signature = crypto.createHash('sha512').update(`${payload.order_id || ''}${payload.status_code || ''}${payload.gross_amount || ''}${key}`).digest('hex');
    const given = String(payload.signature_key || '');
    if (!key || Buffer.byteLength(given) !== Buffer.byteLength(signature) || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(signature))) return fail(res, 'Signature tidak valid.', 403);
    const orderId = String(payload.order_id || ''); let paymentStatus = ['settlement','capture'].includes(payload.transaction_status) ? 'paid' : payload.transaction_status === 'pending' ? 'pending_verification' : 'unpaid';
    const { rows } = await query('SELECT * FROM booking_bookings WHERE booking_code=$1 OR midtrans_order_id=$1 LIMIT 1', [orderId]); const booking = rows[0];
    if (!booking) return fail(res, 'Booking tidak ditemukan.', 404);
    if (Math.trunc(Number(payload.gross_amount)) !== Number(booking.estimated_total)) return fail(res, 'Nilai transaksi tidak cocok dengan booking.');
    if (booking.payment_status === 'paid') paymentStatus = 'paid';
    await query('UPDATE booking_bookings SET payment_status=$1,midtrans_transaction_id=COALESCE(NULLIF($2,\'\'),midtrans_transaction_id) WHERE id=$3', [paymentStatus, String(payload.transaction_id || ''), booking.id]);
    if (booking.payment_status !== paymentStatus) await createNotification(booking.user_id,'payment_status',paymentStatus === 'paid' ? 'Pembayaran berhasil' : 'Status pembayaran diperbarui',paymentStatus === 'paid' ? `Pembayaran booking ${booking.booking_code} telah dikonfirmasi lunas.` : `Status pembayaran booking ${booking.booking_code} berubah menjadi ${paymentStatus}.`);
    return send(res, 200, { ok: true, payment_status: paymentStatus });
  } catch (error) { return next(error); }
});

function midtransBase() { return process.env.MIDTRANS_BASE_URL || (process.env.MIDTRANS_IS_PRODUCTION === 'true' ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com'); }
function midtransHeaders() {
  if (process.env.MIDTRANS_ENABLED !== 'true') throw new Error('Midtrans pada backend baru belum diaktifkan untuk cutover webhook.');
  const key = process.env.MIDTRANS_SERVER_KEY || ''; if (!key) throw new Error('Server Key Midtrans belum dikonfigurasi.');
  return { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}` };
}
async function midtransRequest(url, options = {}) {
  let response; let data;
  try { response = await fetch(url, { ...options, headers: { ...midtransHeaders(), ...(options.headers || {}) }, signal: AbortSignal.timeout(20_000) }); data = await response.json(); }
  catch { throw new Error('Gagal menghubungi Midtrans.'); }
  if (!response.ok) throw new Error(data.status_message || 'Midtrans gagal memproses transaksi.');
  return data;
}
async function midtransCharge(orderId, amount, customer) {
  const data = await midtransRequest(`${midtransBase()}/v2/charge`, { method: 'POST', body: JSON.stringify({ payment_type:'qris',transaction_details:{order_id:orderId,gross_amount:Math.trunc(amount)},customer_details:{first_name:customer.full_name||'Pelanggan',email:customer.email,phone:customer.phone} }) });
  if (!['200','201'].includes(String(data.status_code))) throw new Error(data.status_message || 'Midtrans gagal membuat QRIS.');
  return { order_id:data.order_id||orderId,transaction_id:data.transaction_id||'',qr_url:data.actions?.find((action)=>action.name==='generate-qr-code')?.url||'',qr_string:data.qr_string||'',expiry_time:data.expiry_time||'' };
}
async function midtransStatus(orderId) {
  const data = await midtransRequest(`${midtransBase()}/v2/${encodeURIComponent(orderId)}/status`);
  if (!data.transaction_status) throw new Error(data.status_message || 'Status transaksi tidak ditemukan.');
  return { transaction_status:data.transaction_status,payment_status:['settlement','capture'].includes(data.transaction_status)?'paid':data.transaction_status==='pending'?'pending_verification':'unpaid',transaction_id:data.transaction_id||'' };
}
async function midtransCancel(orderId) {
  const data = await midtransRequest(`${midtransBase()}/v2/${encodeURIComponent(orderId)}/cancel`, { method:'POST' });
  if (data.transaction_status !== 'cancel') throw new Error(data.status_message || 'Midtrans belum mengonfirmasi pembatalan.');
  return data;
}

const builtWeb = path.join(projectDir, 'assets/react');
app.get('/sw.js', (req, res) => res.sendFile(path.join(projectDir, 'sw.js')));
app.get('/manifest.webmanifest', (req, res) => res.sendFile(path.join(projectDir, 'manifest.webmanifest')));
app.get('/', async (req, res, next) => {
  try { await fs.access(path.join(builtWeb, 'app.js')); return res.sendFile(path.join(projectDir, 'index.html')); }
  catch { return next(); }
});
app.get(/.*/, async (req, res, next) => {
  if (req.path.startsWith('/api/')) return fail(res, 'Rute API tidak ditemukan.', 404);
  try { await fs.access(path.join(builtWeb, 'app.js')); return res.sendFile(path.join(projectDir, 'index.html')); }
  catch { return next(); }
});
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) return fail(res, error.code === 'LIMIT_FILE_SIZE' ? 'Foto terlalu besar untuk diproses.' : 'Data formulir tidak dapat diproses.', 400);
  if (error.message?.includes('CORS')) return fail(res, 'Origin website tidak diizinkan.', 403);
  if (error.code === '23505') return fail(res, 'Data sudah terdaftar.', 409);
  console.error('API error:', error.message);
  return fail(res, 'Terjadi kesalahan pada server. Coba lagi sebentar.', 500);
});

async function migrateLegacyUploads() {
  const profiles = await query("SELECT id,profile_photo FROM accounts_customers WHERE profile_photo LIKE 'assets/uploads/%'");
  for (const customer of profiles.rows) {
    const source = path.resolve(projectDir, customer.profile_photo);
    if (!source.startsWith(`${path.resolve(projectDir, 'assets/uploads')}${path.sep}`)) continue;
    try {
      const buffer = await fs.readFile(source); const file = { buffer, size: buffer.length };
      const media = await putMedia({ file, ownerId: customer.id, kind: 'profile', isPrivate: false, maxBytes: 8 * 1024 * 1024 });
      await query('UPDATE accounts_customers SET profile_photo=$1 WHERE id=$2 AND profile_photo=$3', [media.path, customer.id, customer.profile_photo]);
    } catch { /* Missing legacy public files remain available from the source assets folder when present. */ }
  }
  const units = await query("SELECT id,image_path FROM catalog_devices WHERE image_path LIKE 'assets/uploads/%'");
  for (const unit of units.rows) {
    const source = path.resolve(projectDir, unit.image_path);
    if (!source.startsWith(`${path.resolve(projectDir, 'assets/uploads')}${path.sep}`)) continue;
    try {
      const buffer = await fs.readFile(source); const file = { buffer, size: buffer.length };
      const media = await putMedia({ file, kind: `unit_${unit.id}`, isPrivate: false, maxBytes: 8 * 1024 * 1024 });
      await query('UPDATE catalog_devices SET image_path=$1 WHERE id=$2 AND image_path=$3', [media.path, unit.id, unit.image_path]);
    } catch { /* Leave database value intact if an old image cannot be copied. */ }
  }
  const customers = await query("SELECT id,ktp_file,selfie_file FROM accounts_customers WHERE COALESCE(ktp_file,'')<>'' OR COALESCE(selfie_file,'')<>''");
  for (const customer of customers.rows) {
    for (const [column, kind] of [['ktp_file','ktp'],['selfie_file','selfie']]) {
      const oldName = customer[column];
      if (!oldName || /^[0-9a-f-]{36}$/i.test(oldName)) continue;
      const basename = path.basename(oldName);
      const candidates = [path.join(backendDir,'private_media','kyc',String(customer.id),basename),path.join(projectDir,'assets','uploads','kyc',basename)];
      let buffer;
      for (const source of candidates) { try { buffer = await fs.readFile(source); break; } catch { /* try next known legacy location */ } }
      if (!buffer) continue;
      try {
        const media = await putMedia({ file: { buffer, size: buffer.length }, ownerId: customer.id, kind, isPrivate: true, maxBytes: 8 * 1024 * 1024 });
        await query(`UPDATE accounts_customers SET ${column}=$1 WHERE id=$2 AND ${column}=$3`, [media.key, customer.id, oldName]);
      } catch { /* Keep the old reference so the admin can identify the missing image. */ }
    }
  }
}

await initializeStorage();
await migrateLegacyUploads();
const server = app.listen(port, '0.0.0.0', () => console.log(`iGadget Node API listening on 0.0.0.0:${port}`));
async function shutdown() { server.close(); await pool.end(); process.exit(0); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

