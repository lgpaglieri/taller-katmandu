const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const {
  db,
  runQuery,
  getQuery,
  allQuery,
  withTransaction,
  initDatabase,
  dataDir,
  uploadsDir,
  blueprintsDir,
  photosDir,
  receiptsDir,
  backupsDir
} = require('./db');

const {
  normalizeSku,
  generateMaterialCode,
  generateProductCode
} = require('./skuGenerator');

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function getNextSequentialDocNumber(table, column, prefix) {
  const allowed = {
    orders: 'order_number',
    quotes: 'quote_number'
  };
  if (allowed[table] !== column) {
    throw new Error('Tabla/columna inválida para correlativo');
  }
  const rows = await allQuery(
    `SELECT ${column} AS doc_num FROM ${table} WHERE ${column} LIKE ?`,
    [`${prefix}%`]
  );
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
  let maxSeq = 0;
  for (const r of rows) {
    const m = String(r.doc_num || '').trim().match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.set('trust proxy', 1);

// ==========================================
// 0. ENDURECIMIENTO HTTP, CORS ESTRICTO, CSRF Y RATE LIMITING
// ==========================================
const ALLOWED_UPLOAD_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.dwg', '.dxf']);
const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/acad',
  'application/dxf',
  'image/vnd.dwg',
  'image/vnd.dxf',
  'application/octet-stream' // algunos navegadores envían .dwg/.dxf así (validado además por extensión)
]);

function getAllowedOrigins() {
  const origins = new Set();
  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    origins.add(`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);
  }
  if (process.env.ALLOWED_ORIGINS) {
    process.env.ALLOWED_ORIGINS.split(',').forEach(o => {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    });
  }
  if (!IS_PRODUCTION) {
    origins.add('http://localhost:5173');
    origins.add('http://localhost:3001');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://127.0.0.1:3001');
  }
  return origins;
}

// Cabeceras de seguridad HTTP (equivalente a Helmet sin dependencias extra)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
  );
  next();
});

// CORS estricto por lista blanca (nunca refleja orígenes externos arbitrarios)
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // same-origin / curl / Electron / servidor
    const allowed = getAllowedOrigins();
    if (allowed.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));

// Límites diferenciados de payload JSON (protección anti-DoS)
const standardJsonParser = express.json({ limit: '2mb' });
const largeJsonParser = express.json({ limit: '25mb' });
app.use((req, res, next) => {
  if (req.path === '/api/restore' || req.path === '/api/uploads/restore-file') {
    return largeJsonParser(req, res, next);
  }
  return standardJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate limiter general de API (300 req/min por IP, con limpieza automática)
const apiRateMap = new Map();
function apiRateLimiter(req, res, next) {
  if (req.path === '/health') return next();
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  if (apiRateMap.size > 10000) apiRateMap.clear();
  let entry = apiRateMap.get(clientIp);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + 60 * 1000 };
    apiRateMap.set(clientIp, entry);
  } else {
    entry.count += 1;
  }
  if (entry.count > 300) {
    return res.status(429).json({ error: 'Demasiadas solicitudes. Esperá un momento e intentá nuevamente.' });
  }
  next();
}
app.use('/api', apiRateLimiter);

// Protección CSRF por validación estricta de Origin / Referer en mutaciones
function verifySameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const host = (req.headers.host || '').toLowerCase();
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowed = getAllowedOrigins();

  const isHostAllowed = (urlStr) => {
    try {
      const parsed = new URL(urlStr);
      if (parsed.host.toLowerCase() === host) return true;
      if (allowed.has(parsed.origin)) return true;
      return false;
    } catch {
      return false;
    }
  };

  if (origin && !isHostAllowed(origin)) {
    return res.status(403).json({ error: 'Solicitud bloqueada por protección CSRF (origen no autorizado).' });
  }
  if (!origin && referer && !isHostAllowed(referer)) {
    return res.status(403).json({ error: 'Solicitud bloqueada por protección CSRF (referente no autorizado).' });
  }
  next();
}
app.use('/api', verifySameOrigin);

// ==========================================
// 0.1 AUTENTICACIÓN Y SEGURIDAD (RAILWAY / ONLINE)
// ==========================================
const AUTH_USER = (process.env.AUTH_USER || 'katmandu').trim();
const AUTH_PASSWORD = process.env.AUTH_PASSWORD || '';
const AUTH_ENABLED = Boolean(AUTH_PASSWORD);
const AUTH_SECRET = process.env.AUTH_SECRET || crypto.createHash('sha256').update(`tk:${AUTH_USER}:${AUTH_PASSWORD}`).digest('hex');
const SESSION_COOKIE = 'tk_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000; // 15 minutos
const loginAttempts = new Map();

function pruneExpiredLoginAttempts(now) {
  if (loginAttempts.size > 5000) {
    for (const [k, v] of loginAttempts.entries()) {
      if (v.resetAt <= now) loginAttempts.delete(k);
    }
    if (loginAttempts.size > 5000) loginAttempts.clear();
  }
}

function timingSafeEqualStr(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const result = {};
  header.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx > -1) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      if (key) {
        try {
          result[key] = decodeURIComponent(val);
        } catch {
          result[key] = val;
        }
      }
    }
  });
  return result;
}

function createSessionToken(username) {
  const payload = Buffer.from(JSON.stringify({
    u: username,
    exp: Date.now() + SESSION_TTL_MS
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.exp || data.exp < Date.now()) return null;
    if (!data.u || data.u.toLowerCase() !== AUTH_USER.toLowerCase()) return null;
    return data.u;
  } catch {
    return null;
  }
}

function getAuthenticatedUser(req) {
  if (!AUTH_ENABLED) return 'local';
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[SESSION_COOKIE]);
}

function requireAuth(req, res, next) {
  if (!AUTH_ENABLED) return next();
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({
      error: 'Sesión no iniciada o expirada. Iniciá sesión para continuar.',
      code: 'UNAUTHORIZED'
    });
  }
  req.authUser = user;
  next();
}

// Healthcheck público para Railway / monitoreo
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Estado de autenticación
app.get('/api/auth/status', (req, res) => {
  const user = getAuthenticatedUser(req);
  res.json({
    authRequired: AUTH_ENABLED,
    authenticated: !AUTH_ENABLED || Boolean(user),
    user: user || null
  });
});

// Inicio de sesión
app.post('/api/auth/login', (req, res) => {
  if (!AUTH_ENABLED) {
    return res.json({ success: true, user: 'local', authRequired: false });
  }

  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  pruneExpiredLoginAttempts(now);
  const entry = loginAttempts.get(clientIp);
  if (entry && entry.resetAt > now && entry.count >= MAX_LOGIN_ATTEMPTS) {
    const waitMin = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Esperá ${waitMin} minuto(s) antes de volver a intentar.`
    });
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  const userOk = timingSafeEqualStr(username.toLowerCase(), AUTH_USER.toLowerCase());
  const passOk = timingSafeEqualStr(password, AUTH_PASSWORD);

  if (!userOk || !passOk) {
    const nextCount = entry && entry.resetAt > now ? entry.count + 1 : 1;
    loginAttempts.set(clientIp, { count: nextCount, resetAt: now + LOGIN_LOCK_MS });
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  loginAttempts.delete(clientIp);

  const token = createSessionToken(AUTH_USER);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieParts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps) cookieParts.push('Secure');

  res.setHeader('Set-Cookie', cookieParts.join('; '));
  res.json({ success: true, user: AUTH_USER });
});

// Cierre de sesión
app.post('/api/auth/logout', (req, res) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieParts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isHttps) cookieParts.push('Secure');
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  res.json({ success: true });
});

// Proteger todas las rutas de API y archivos subidos (con sandbox anti-XSS)
app.use('/api', requireAuth);
app.use('/uploads', requireAuth, (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  const ext = path.extname(req.path || '').toLowerCase();
  if (ext === '.dwg' || ext === '.dxf') {
    res.setHeader('Content-Disposition', 'attachment');
  }
  next();
}, express.static(uploadsDir, { dotfiles: 'deny', index: false }));

// Multer storage configuration con validación estricta de tipo de archivo
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    let dest = blueprintsDir;
    if (req.query.type === 'photo') dest = photosDir;
    else if (req.query.type === 'receipt') dest = receiptsDir;
    cb(null, dest);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e6);
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanName = path.basename(file.originalname, path.extname(file.originalname)).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${cleanName}_${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }, // 20MB máx por archivo
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_UPLOAD_EXTS.has(ext) || !ALLOWED_UPLOAD_MIMES.has(mime)) {
      const err = new Error('Tipo de archivo no permitido. Solo se aceptan PDF, PNG, JPG, WEBP, DWG o DXF.');
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

// ==========================================
// 1. CONFIGURACIÓN, BASE DE DATOS ONLINE Y BACKUP
// ==========================================
app.get('/api/settings', async (req, res) => {
  try {
    const rows = await allQuery("SELECT key, value FROM settings");
    const settings = {};
    rows.forEach(r => settings[r.key] = r.value);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', async (req, res) => {
  try {
    const updates = req.body;
    for (const [key, value] of Object.entries(updates)) {
      await runQuery(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [key, String(value)]
      );
    }
    res.json({ success: true, message: 'Configuración actualizada con éxito' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Información en tiempo real de la base de datos online
app.get('/api/db/info', async (req, res) => {
  try {
    const tables = ['settings', 'materials', 'products', 'clients', 'orders', 'transactions', 'quotes', 'purchases', 'overhead_items', 'marketing_spends'];
    const counts = {};
    for (const table of tables) {
      const row = await getQuery(`SELECT COUNT(*) as count FROM ${table}`);
      counts[table] = row ? row.count : 0;
    }

    const dbFilePath = path.join(dataDir, 'taller_katmandu.db');
    let dbSizeBytes = 0;
    let lastModified = null;
    if (fs.existsSync(dbFilePath)) {
      const stat = fs.statSync(dbFilePath);
      dbSizeBytes = stat.size;
      lastModified = stat.mtime.toISOString();
    }

    const countFiles = (dir) => {
      try {
        return fs.existsSync(dir)
          ? fs.readdirSync(dir).filter(f => !f.startsWith('.')).length
          : 0;
      } catch {
        return 0;
      }
    };

    const uploads = {
      blueprints: countFiles(blueprintsDir),
      photos: countFiles(photosDir),
      receipts: countFiles(receiptsDir)
    };

    res.json({
      storageDir: dataDir,
      isCloudVolume: Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH),
      environment: process.env.RAILWAY_ENVIRONMENT_NAME || process.env.NODE_ENV || 'local',
      dbSizeBytes,
      lastModified,
      counts,
      uploads,
      totalUploads: uploads.blueprints + uploads.photos + uploads.receipts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Descarga directa y segura del archivo SQLite (.db) usando VACUUM INTO (100% compatible con WAL)
app.get('/api/db/download-sqlite', async (req, res) => {
  const dbFilePath = path.join(dataDir, 'taller_katmandu.db');
  if (!fs.existsSync(dbFilePath)) {
    return res.status(404).json({ error: 'Archivo de base de datos no encontrado' });
  }
  const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
  const tempSnapshot = path.join(backupsDir, `_snapshot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.db`);
  try {
    await runQuery('VACUUM INTO ?', [tempSnapshot]);
    res.download(tempSnapshot, `taller_katmandu_${todayAr}.db`, () => {
      try {
        if (fs.existsSync(tempSnapshot)) fs.unlinkSync(tempSnapshot);
      } catch {}
    });
  } catch (err) {
    try {
      if (fs.existsSync(tempSnapshot)) fs.unlinkSync(tempSnapshot);
    } catch {}
    res.status(500).json({ error: err.message });
  }
});

// Restaurar archivos adjuntos (planos/fotos/recibos) durante migración
app.post('/api/uploads/restore-file', (req, res) => {
  try {
    const { subfolder, filename, base64 } = req.body || {};
    const targetDirs = {
      blueprints: blueprintsDir,
      photos: photosDir,
      receipts: receiptsDir
    };
    const destDir = targetDirs[subfolder];
    if (!destDir) return res.status(400).json({ error: 'Subcarpeta inválida' });
    if (!filename || !base64) return res.status(400).json({ error: 'Faltan datos del archivo' });

    const safeName = path.basename(String(filename));
    const ext = path.extname(safeName).toLowerCase();
    if (!safeName || safeName === '.' || safeName === '..' || !ALLOWED_UPLOAD_EXTS.has(ext)) {
      return res.status(400).json({ error: 'Nombre o tipo de archivo no permitido.' });
    }

    const buffer = Buffer.from(base64, 'base64');
    fs.writeFileSync(path.join(destDir, safeName), buffer);
    res.json({ success: true, filename: safeName, size: buffer.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 1.1 BACKUP AUTOMÁTICO DIARIO A LAS 00:00 HS (ARGENTINA)
// ==========================================
const BACKUP_TIMEZONE = process.env.BACKUP_TIMEZONE || 'America/Argentina/Buenos_Aires';
const BACKUP_RETENTION_DAYS = Math.max(7, Number(process.env.BACKUP_RETENTION_DAYS) || 30);
const SAFE_BACKUP_FILENAME_RE = /^backup_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9A-Za-z_-]+\.json$/;

function getLocalTimeParts(date = new Date(), timeZone = BACKUP_TIMEZONE) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const parts = {};
  for (const p of formatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    timeKey: `${parts.hour}-${parts.minute}-${parts.second}`
  };
}

async function buildBackupPayload(trigger = 'manual') {
  const settings = await allQuery("SELECT * FROM settings");
  const materials = await allQuery("SELECT * FROM materials");
  const products = await allQuery("SELECT * FROM products");
  const clients = await allQuery("SELECT * FROM clients");
  const orders = await allQuery("SELECT * FROM orders");
  const transactions = await allQuery("SELECT * FROM transactions");
  const quotes = await allQuery("SELECT * FROM quotes");
  const purchases = await allQuery("SELECT * FROM purchases");
  const overhead_items = await allQuery("SELECT * FROM overhead_items");
  const marketing_spends = await allQuery("SELECT * FROM marketing_spends");

  return {
    version: '2.0',
    timestamp: new Date().toISOString(),
    trigger,
    timezone: BACKUP_TIMEZONE,
    app: 'Taller Katmandu',
    data: { settings, materials, products, clients, orders, transactions, quotes, purchases, overhead_items, marketing_spends }
  };
}

async function restoreBackupData(data) {
  await runQuery("PRAGMA foreign_keys = OFF");
  try {
    await withTransaction(async () => {
      if (Array.isArray(data.settings)) {
      await runQuery("DELETE FROM settings");
      for (const s of data.settings) {
        await runQuery(
          `INSERT INTO settings (key, value) VALUES (?, ?)`,
          [s.key, s.value]
        );
      }
    }

    if (Array.isArray(data.materials)) {
      await runQuery("DELETE FROM materials");
      for (const m of data.materials) {
        await runQuery(
          `INSERT INTO materials (id, code, name, category, unit, unit_cost, supplier, dimensions, stock_quantity, min_stock, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [m.id, m.code, m.name, m.category, m.unit, m.unit_cost, m.supplier, m.dimensions, m.stock_quantity, m.min_stock, m.notes, m.updated_at]
        );
      }
    }

    if (Array.isArray(data.products)) {
      await runQuery("DELETE FROM products");
      for (const p of data.products) {
        await runQuery(
          `INSERT INTO products (id, code, name, category, description, dimensions, estimated_hours, base_cost, sale_price, images, blueprints, cutlist, fittings, created_at, updated_at, materials_cost, overhead_cost, labor_cost, markup_percent, cut_layout)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [p.id, p.code, p.name, p.category, p.description, p.dimensions, p.estimated_hours, p.base_cost, p.sale_price, p.images, p.blueprints, p.cutlist, p.fittings, p.created_at, p.updated_at, p.materials_cost ?? 0, p.overhead_cost ?? 0, p.labor_cost ?? 0, p.markup_percent ?? 45, p.cut_layout ?? null]
        );
      }
    }

    if (Array.isArray(data.clients)) {
      await runQuery("DELETE FROM clients");
      for (const c of data.clients) {
        await runQuery(
          `INSERT INTO clients (id, name, phone, email, address, contact_channel, observations, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [c.id, c.name, c.phone ?? '', c.email ?? '', c.address ?? '', c.contact_channel ?? '', c.observations ?? '', c.status ?? 'normal', c.created_at ?? null, c.updated_at ?? null]
        );
      }
    }

    if (Array.isArray(data.orders)) {
      await runQuery("DELETE FROM orders");
      for (const o of data.orders) {
        await runQuery(
          `INSERT INTO orders (id, order_number, client_name, client_phone, client_email, client_address, title, status, priority, total_price, deposit_paid, balance_pending, estimated_cost, order_date, delivery_date_promised, completion_date, notes, installation_required, items, cutlist, blueprints, created_at, updated_at, rejection_reason, rejected_at, cut_layout, contact_channel, source_quote_id, client_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [o.id, o.order_number, o.client_name, o.client_phone, o.client_email, o.client_address, o.title, o.status, o.priority, o.total_price, o.deposit_paid, o.balance_pending, o.estimated_cost, o.order_date, o.delivery_date_promised, o.completion_date, o.notes, o.installation_required, o.items, o.cutlist, o.blueprints, o.created_at, o.updated_at, o.rejection_reason ?? null, o.rejected_at ?? null, o.cut_layout ?? null, o.contact_channel ?? '', o.source_quote_id ?? null, o.client_id ?? null]
        );
      }
    }

    if (Array.isArray(data.transactions)) {
      await runQuery("DELETE FROM transactions");
      for (const t of data.transactions) {
        await runQuery(
          `INSERT INTO transactions (id, type, category, amount, date, payment_method, description, order_id, receipt_file, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [t.id, t.type, t.category, t.amount, t.date, t.payment_method, t.description, t.order_id, t.receipt_file, t.created_at]
        );
      }
    }

    if (Array.isArray(data.quotes)) {
      await runQuery("DELETE FROM quotes");
      for (const q of data.quotes) {
        await runQuery(
          `INSERT INTO quotes (id, quote_number, client_name, client_phone, client_address, project_title, date, valid_until, materials_cost, hardware_cost, labor_cost, overhead_cost, total_cost, markup_percent, subtotal, discount_amount, final_price, status, details, notes, created_at, rejection_reason, rejected_at, approved_at, contact_channel, client_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [q.id, q.quote_number, q.client_name, q.client_phone, q.client_address, q.project_title, q.date, q.valid_until, q.materials_cost, q.hardware_cost, q.labor_cost, q.overhead_cost, q.total_cost, q.markup_percent, q.subtotal, q.discount_amount, q.final_price, q.status, q.details, q.notes, q.created_at, q.rejection_reason ?? null, q.rejected_at ?? null, q.approved_at ?? null, q.contact_channel ?? '', q.client_id ?? null]
        );
      }
    }

    if (Array.isArray(data.purchases)) {
      await runQuery("DELETE FROM purchases");
      for (const pu of data.purchases) {
        await runQuery(
          `INSERT INTO purchases (id, item_name, category, quantity, unit, estimated_unit_cost, estimated_total, supplier, target_date, priority, status, notes, order_id, created_at, purchased_at, transaction_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [pu.id, pu.item_name, pu.category, pu.quantity, pu.unit, pu.estimated_unit_cost, pu.estimated_total, pu.supplier, pu.target_date, pu.priority, pu.status, pu.notes, pu.order_id, pu.created_at, pu.purchased_at, pu.transaction_id]
        );
      }
    }

    if (Array.isArray(data.overhead_items)) {
      await runQuery("DELETE FROM overhead_items");
      for (const oh of data.overhead_items) {
        await runQuery(
          `INSERT INTO overhead_items (id, category, name, monthly_cost, purchase_value, useful_years, salvage_value, notes, created_at, purchase_value_usd, salvage_value_usd, amortization_months, currency_mode, purchase_date, purchase_price_ars, purchase_usd_rate)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [oh.id, oh.category, oh.name, oh.monthly_cost, oh.purchase_value, oh.useful_years, oh.salvage_value, oh.notes, oh.created_at, oh.purchase_value_usd ?? 0, oh.salvage_value_usd ?? 0, oh.amortization_months ?? 0, oh.currency_mode ?? 'ARS', oh.purchase_date ?? null, oh.purchase_price_ars ?? 0, oh.purchase_usd_rate ?? 0]
        );
      }
    }

      if (Array.isArray(data.marketing_spends)) {
        await runQuery("DELETE FROM marketing_spends");
        for (const ms of data.marketing_spends) {
          await runQuery(
            `INSERT INTO marketing_spends (id, month, channel, amount, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [ms.id, ms.month, ms.channel, ms.amount ?? 0, ms.notes ?? '', ms.created_at ?? null, ms.updated_at ?? null]
          );
        }
      }
    });
  } finally {
    await runQuery("PRAGMA foreign_keys = ON");
  }
}

function pruneOldBackups() {
  if (!fs.existsSync(backupsDir)) return;
  const files = fs.readdirSync(backupsDir)
    .filter(f => SAFE_BACKUP_FILENAME_RE.test(f))
    .map(f => ({
      name: f,
      fullPath: path.join(backupsDir, f),
      mtimeMs: fs.statSync(path.join(backupsDir, f)).mtimeMs
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const autoFiles = files.filter(f => f.name.includes('_auto.json'));
  if (autoFiles.length > BACKUP_RETENTION_DAYS) {
    for (const old of autoFiles.slice(BACKUP_RETENTION_DAYS)) {
      try {
        fs.unlinkSync(old.fullPath);
      } catch {}
    }
  }
}

async function saveBackupSnapshot(trigger = 'manual') {
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }
  const parts = getLocalTimeParts(new Date(), BACKUP_TIMEZONE);
  const filename = trigger === 'auto'
    ? `backup_${parts.dateKey}_00-00_auto.json`
    : `backup_${parts.dateKey}_${parts.timeKey}_manual.json`;
  const finalPath = path.join(backupsDir, filename);
  const tmpPath = `${finalPath}.tmp`;

  const payload = await buildBackupPayload(trigger);
  const content = JSON.stringify(payload, null, 2);
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, finalPath);

  pruneOldBackups();

  const stat = fs.statSync(finalPath);
  return {
    filename,
    type: trigger === 'auto' ? 'auto' : 'manual',
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
    dateKey: parts.dateKey
  };
}

let backupSchedulerRunning = false;
let dailyBackupTimer = null;
function startDailyBackupScheduler() {
  const checkAndRunDailyBackup = async () => {
    if (backupSchedulerRunning) return;
    const parts = getLocalTimeParts(new Date(), BACKUP_TIMEZONE);
    // Garantiza 1 backup automático diario aunque haya habido un reinicio/deploy justo a las 00:00
    const todayPrefix = `backup_${parts.dateKey}_`;
    const hasTodayAutoBackup = fs.existsSync(backupsDir) && fs.readdirSync(backupsDir).some(
      f => f.startsWith(todayPrefix) && f.endsWith('_auto.json')
    );

    if (!hasTodayAutoBackup) {
      backupSchedulerRunning = true;
      try {
        const saved = await saveBackupSnapshot('auto');
        console.log(`[Backup Automático Diario] Generado ${saved.filename} (${saved.sizeBytes} bytes)`);
      } catch (err) {
        console.error('[Backup Automático Diario] Error:', err.message);
      } finally {
        backupSchedulerRunning = false;
      }
    }
  };

  checkAndRunDailyBackup();
  if (dailyBackupTimer) clearInterval(dailyBackupTimer);
  dailyBackupTimer = setInterval(checkAndRunDailyBackup, 60 * 1000);
  console.log(`  Backup automático diario activo (00:00 hs + recuperación automática, ${BACKUP_TIMEZONE}) · Retención: ${BACKUP_RETENTION_DAYS} días`);
}

function listSavedBackups() {
  if (!fs.existsSync(backupsDir)) return [];
  return fs.readdirSync(backupsDir)
    .filter(f => SAFE_BACKUP_FILENAME_RE.test(f))
    .map(f => {
      const fullPath = path.join(backupsDir, f);
      const stat = fs.statSync(fullPath);
      const isAuto = f.includes('_auto.json');
      const dateMatch = f.match(/^backup_([0-9]{4}-[0-9]{2}-[0-9]{2})/);
      return {
        filename: f,
        type: isAuto ? 'auto' : 'manual',
        dateKey: dateMatch ? dateMatch[1] : stat.mtime.toISOString().slice(0, 10),
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString()
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

// Listar backups automáticos y manuales guardados en la nube
app.get('/api/backups/list', (req, res) => {
  try {
    const backups = listSavedBackups();
    const nowParts = getLocalTimeParts(new Date(), BACKUP_TIMEZONE);
    res.json({
      enabled: true,
      schedule: 'Todos los días a las 00:00 hs',
      timezone: BACKUP_TIMEZONE,
      retentionDays: BACKUP_RETENTION_DAYS,
      currentServerLocalTime: `${nowParts.dateKey} ${String(nowParts.hour).padStart(2, '0')}:${String(nowParts.minute).padStart(2, '0')}`,
      lastAutoBackup: backups.find(b => b.type === 'auto') || null,
      backups
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ejecutar un backup snapshot inmediato en el servidor
app.post('/api/backups/run-now', async (req, res) => {
  try {
    const saved = await saveBackupSnapshot('manual');
    res.status(201).json({
      success: true,
      message: 'Snapshot guardado correctamente en el almacenamiento persistente.',
      backup: saved
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Descargar un backup guardado específico
app.get('/api/backups/download/:filename', (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!SAFE_BACKUP_FILENAME_RE.test(safeName)) {
      return res.status(400).json({ error: 'Nombre de backup inválido.' });
    }
    const filePath = path.join(backupsDir, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Backup no encontrado.' });
    }
    res.download(filePath, safeName);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Restaurar la base de datos desde un backup diario guardado en el servidor
app.post('/api/backups/restore/:filename', async (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!SAFE_BACKUP_FILENAME_RE.test(safeName)) {
      return res.status(400).json({ error: 'Nombre de backup inválido.' });
    }
    const filePath = path.join(backupsDir, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Backup no encontrado.' });
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed?.data) {
      return res.status(400).json({ error: 'El archivo de backup está dañado o tiene formato inválido.' });
    }
    await restoreBackupData(parsed.data);
    res.json({ success: true, message: `Base de datos restaurada con éxito desde ${safeName}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Eliminar un backup guardado específico
app.delete('/api/backups/:filename', (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!SAFE_BACKUP_FILENAME_RE.test(safeName)) {
      return res.status(400).json({ error: 'Nombre de backup inválido.' });
    }
    const filePath = path.join(backupsDir, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Backup no encontrado.' });
    }
    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Backup completo de la base de datos a JSON (las 8 tablas)
app.get('/api/backup', async (req, res) => {
  try {
    const backupData = await buildBackupPayload('download');
    res.setHeader('Content-Disposition', `attachment; filename=backup_taller_katmandu_${Date.now()}.json`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(backupData, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Restauración completa y atómica de backup JSON (todas las tablas)
app.post('/api/restore', async (req, res) => {
  try {
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: 'Formato de backup inválido' });
    await restoreBackupData(data);
    res.json({ success: true, message: 'Base de datos restaurada por completo con éxito' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Vaciar por completo la base de datos operativa y archivos subidos (requiere confirmación explícita y contraseña)
app.post('/api/db/clear', async (req, res) => {
  try {
    const { confirm, password } = req.body || {};
    if (confirm !== 'VACIAR_BASE_DE_DATOS') {
      return res.status(400).json({ error: 'Confirmación inválida para vaciar la base de datos.' });
    }
    if (AUTH_ENABLED) {
      const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
      const throttleKey = `db-clear:${clientIp}`;
      const now = Date.now();
      pruneExpiredLoginAttempts(now);
      const entry = loginAttempts.get(throttleKey);
      if (entry && entry.resetAt > now && entry.count >= MAX_LOGIN_ATTEMPTS) {
        const waitMin = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
        return res.status(429).json({
          error: `Demasiados intentos fallidos. Esperá ${waitMin} minuto(s) antes de volver a intentar.`
        });
      }
      if (!timingSafeEqualStr(String(password || ''), AUTH_PASSWORD)) {
        const nextCount = entry && entry.resetAt > now ? entry.count + 1 : 1;
        loginAttempts.set(throttleKey, { count: nextCount, resetAt: now + LOGIN_LOCK_MS });
        return res.status(403).json({ error: 'Contraseña incorrecta para confirmar el vaciado.' });
      }
      loginAttempts.delete(throttleKey);
    }

    await runQuery("PRAGMA foreign_keys = OFF");
    try {
      await withTransaction(async () => {
        const operationalTables = [
          'transactions',
          'purchases',
          'orders',
          'quotes',
          'clients',
          'products',
          'materials',
          'overhead_items',
          'marketing_spends'
        ];
        for (const table of operationalTables) {
          await runQuery(`DELETE FROM ${table}`);
        }
        try {
          await runQuery("DELETE FROM sqlite_sequence");
        } catch {}

        // Mantener ajustes mínimos limpios y marcar skip_demo_seed=true para que no se re-cargue demo al reiniciar
        await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('skip_demo_seed', 'true')");
        await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_monthly_costs', '0')");
        await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('hourly_overhead_rate', '0')");
      });
    } finally {
      await runQuery("PRAGMA foreign_keys = ON");
    }

    // Limpiar archivos subidos de prueba en blueprints, photos y receipts
    let removedFiles = 0;
    for (const dir of [blueprintsDir, photosDir, receiptsDir]) {
      if (fs.existsSync(dir)) {
        for (const file of fs.readdirSync(dir)) {
          if (file.startsWith('.')) continue;
          try {
            fs.unlinkSync(path.join(dir, file));
            removedFiles++;
          } catch {}
        }
      }
    }

    res.json({
      success: true,
      message: 'Base de datos vaciada por completo. Todos los registros y archivos adjuntos fueron eliminados.',
      removedFiles
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. MATERIALES E INSUMOS
// ==========================================
app.get('/api/materials', async (req, res) => {
  try {
    const materials = await allQuery("SELECT * FROM materials ORDER BY category, name ASC");
    res.json(materials);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/materials', async (req, res) => {
  try {
    const { code, name, category, unit, unit_cost, supplier, dimensions, stock_quantity, min_stock, notes } = req.body;
    const existingRows = await allQuery("SELECT code FROM materials WHERE code IS NOT NULL AND code != ''");
    const existingCodes = existingRows.map(r => r.code);
    const cleanedCode = normalizeSku(code || '');
    const finalCode = cleanedCode || generateMaterialCode({ category: category || 'placas', name, dimensions }, existingCodes);

    const dup = await getQuery("SELECT id, name FROM materials WHERE UPPER(TRIM(code)) = UPPER(?)", [finalCode]);
    if (dup) {
      return res.status(409).json({
        error: `El código "${finalCode}" ya está usado por "${dup.name}". Elegí otro código o usá Autogenerar.`
      });
    }

    const result = await runQuery(
      `INSERT INTO materials (code, name, category, unit, unit_cost, supplier, dimensions, stock_quantity, min_stock, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [finalCode, name, category, unit, Number(unit_cost) || 0, supplier, dimensions, Number(stock_quantity) || 0, Number(min_stock) || 0, notes]
    );
    const created = await getQuery("SELECT * FROM materials WHERE id = ?", [result.lastID]);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/materials/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM materials WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Material no encontrado' });

    const { code, name, category, unit, unit_cost, supplier, dimensions, stock_quantity, min_stock, notes } = req.body;
    const otherRows = await allQuery("SELECT code FROM materials WHERE id != ? AND code IS NOT NULL AND code != ''", [id]);
    const otherCodes = otherRows.map(r => r.code);
    const cleanedCode = normalizeSku(code !== undefined ? code : (existing.code || ''));
    const finalCode = cleanedCode || generateMaterialCode(
      { category: category || existing.category, name: name ?? existing.name, dimensions: dimensions ?? existing.dimensions },
      otherCodes
    );

    const dup = await getQuery("SELECT id, name FROM materials WHERE UPPER(TRIM(code)) = UPPER(?) AND id != ?", [finalCode, id]);
    if (dup) {
      return res.status(409).json({
        error: `El código "${finalCode}" ya está usado por "${dup.name}". Elegí otro código o usá Autogenerar.`
      });
    }

    await runQuery(
      `UPDATE materials SET code=?, name=?, category=?, unit=?, unit_cost=?, supplier=?, dimensions=?, stock_quantity=?, min_stock=?, notes=?, updated_at=datetime('now')
       WHERE id = ?`,
      [finalCode, name, category, unit, Number(unit_cost) || 0, supplier, dimensions, Number(stock_quantity) || 0, Number(min_stock) || 0, notes, id]
    );
    const updated = await getQuery("SELECT * FROM materials WHERE id = ?", [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/materials/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM materials WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3. CATÁLOGO DE PRODUCTOS (PLANOS Y DESPIECES)
// ==========================================
app.get('/api/products', async (req, res) => {
  try {
    const products = await allQuery("SELECT * FROM products ORDER BY id DESC");
    const parsed = products.map(p => ({
      ...p,
      images: safeJsonParse(p.images, []),
      blueprints: safeJsonParse(p.blueprints, []),
      cutlist: safeJsonParse(p.cutlist, []),
      fittings: safeJsonParse(p.fittings, []),
      cut_layout: safeJsonParse(p.cut_layout, null)
    }));
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const p = await getQuery("SELECT * FROM products WHERE id = ?", [req.params.id]);
    if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({
      ...p,
      images: safeJsonParse(p.images, []),
      blueprints: safeJsonParse(p.blueprints, []),
      cutlist: safeJsonParse(p.cutlist, []),
      fittings: safeJsonParse(p.fittings, []),
      cut_layout: safeJsonParse(p.cut_layout, null)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const {
      code,
      name,
      category,
      description,
      dimensions,
      estimated_hours,
      base_cost,
      sale_price,
      materials_cost,
      overhead_cost,
      labor_cost,
      markup_percent,
      images,
      blueprints,
      cutlist,
      fittings
    } = req.body;
    const existingProdRows = await allQuery("SELECT code FROM products WHERE code IS NOT NULL AND code != ''");
    const existingProdCodes = existingProdRows.map(r => r.code);
    const cleanedProdCode = normalizeSku(code || '');
    const finalCode = cleanedProdCode || generateProductCode({ category, name }, existingProdCodes);

    const dupProd = await getQuery("SELECT id, name FROM products WHERE UPPER(TRIM(code)) = UPPER(?)", [finalCode]);
    if (dupProd) {
      return res.status(409).json({
        error: `El código "${finalCode}" ya está usado por "${dupProd.name}". Elegí otro SKU o usá Autogenerar.`
      });
    }
    const result = await runQuery(
      `INSERT INTO products (code, name, category, description, dimensions, estimated_hours, base_cost, sale_price, materials_cost, overhead_cost, labor_cost, markup_percent, images, blueprints, cutlist, fittings, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        finalCode,
        name,
        category,
        description,
        dimensions,
        Number(estimated_hours) || 0,
        Number(base_cost) || 0,
        Number(sale_price) || 0,
        Number(materials_cost) || 0,
        Number(overhead_cost) || 0,
        Number(labor_cost) || 0,
        markup_percent !== undefined && markup_percent !== '' ? Number(markup_percent) : 45,
        JSON.stringify(images || []),
        JSON.stringify(blueprints || []),
        JSON.stringify(cutlist || []),
        JSON.stringify(fittings || [])
      ]
    );
    const created = await getQuery("SELECT * FROM products WHERE id = ?", [result.lastID]);
    res.status(201).json({
      ...created,
      images: JSON.parse(created.images || '[]'),
      blueprints: JSON.parse(created.blueprints || '[]'),
      cutlist: JSON.parse(created.cutlist || '[]'),
      fittings: JSON.parse(created.fittings || '[]')
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      code,
      name,
      category,
      description,
      dimensions,
      estimated_hours,
      base_cost,
      sale_price,
      materials_cost,
      overhead_cost,
      labor_cost,
      markup_percent,
      images,
      blueprints,
      cutlist,
      fittings
    } = req.body;
    const existing = await getQuery("SELECT * FROM products WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Producto no encontrado' });

    const sanitizeFileList = (list) => (Array.isArray(list) ? list : []).map(item => {
      if (!item || typeof item !== 'object') return item;
      const safeFilename = item.filename ? path.basename(String(item.filename)) : undefined;
      return safeFilename ? { ...item, filename: safeFilename } : item;
    });

    const otherProdRows = await allQuery("SELECT code FROM products WHERE id != ? AND code IS NOT NULL AND code != ''", [id]);
    const otherProdCodes = otherProdRows.map(r => r.code);
    const cleanedProdCode = normalizeSku(code !== undefined ? code : (existing.code || ''));
    const finalProdCode = cleanedProdCode || generateProductCode(
      { category: category ?? existing.category, name: name ?? existing.name },
      otherProdCodes
    );

    const dupProd = await getQuery("SELECT id, name FROM products WHERE UPPER(TRIM(code)) = UPPER(?) AND id != ?", [finalProdCode, id]);
    if (dupProd) {
      return res.status(409).json({
        error: `El código "${finalProdCode}" ya está usado por "${dupProd.name}". Elegí otro SKU o usá Autogenerar.`
      });
    }

    const finalImages = images !== undefined ? JSON.stringify(sanitizeFileList(images)) : (existing.images || '[]');
    const finalBlueprints = blueprints !== undefined ? JSON.stringify(sanitizeFileList(blueprints)) : (existing.blueprints || '[]');
    const finalCutlist = cutlist !== undefined ? JSON.stringify(cutlist || []) : (existing.cutlist || '[]');
    const finalFittings = fittings !== undefined ? JSON.stringify(fittings || []) : (existing.fittings || '[]');
    await runQuery(
      `UPDATE products SET code=?, name=?, category=?, description=?, dimensions=?, estimated_hours=?, base_cost=?, sale_price=?, materials_cost=?, overhead_cost=?, labor_cost=?, markup_percent=?, images=?, blueprints=?, cutlist=?, fittings=?, updated_at=datetime('now')
       WHERE id = ?`,
      [
        finalProdCode,
        name ?? existing.name,
        category ?? existing.category,
        description ?? existing.description,
        dimensions ?? existing.dimensions,
        estimated_hours !== undefined ? (Number(estimated_hours) || 0) : existing.estimated_hours,
        base_cost !== undefined ? (Number(base_cost) || 0) : existing.base_cost,
        sale_price !== undefined ? (Number(sale_price) || 0) : existing.sale_price,
        materials_cost !== undefined ? (Number(materials_cost) || 0) : existing.materials_cost,
        overhead_cost !== undefined ? (Number(overhead_cost) || 0) : existing.overhead_cost,
        labor_cost !== undefined ? (Number(labor_cost) || 0) : existing.labor_cost,
        markup_percent !== undefined && markup_percent !== '' ? Number(markup_percent) : (existing.markup_percent ?? 45),
        finalImages,
        finalBlueprints,
        finalCutlist,
        finalFittings,
        id
      ]
    );
    const updated = await getQuery("SELECT * FROM products WHERE id = ?", [id]);
    res.json({
      ...updated,
      images: JSON.parse(updated.images || '[]'),
      blueprints: JSON.parse(updated.blueprints || '[]'),
      cutlist: JSON.parse(updated.cutlist || '[]'),
      fittings: JSON.parse(updated.fittings || '[]'),
      cut_layout: updated.cut_layout ? JSON.parse(updated.cut_layout) : null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM products WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Subida de Planos o Imágenes para Productos
app.post('/api/products/:id/upload-blueprint', upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });

    const product = await getQuery("SELECT blueprints FROM products WHERE id = ?", [id]);
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' });

    const currentBlueprints = product.blueprints ? JSON.parse(product.blueprints) : [];
    const newBlueprint = {
      name: req.file.originalname,
      filename: req.file.filename,
      path: `/uploads/blueprints/${req.file.filename}`,
      size: `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`,
      mimetype: req.file.mimetype,
      upload_date: new Date().toISOString().slice(0, 10)
    };

    currentBlueprints.push(newBlueprint);

    await runQuery(
      "UPDATE products SET blueprints = ?, updated_at = datetime('now') WHERE id = ?",
      [JSON.stringify(currentBlueprints), id]
    );

    res.json({ success: true, blueprint: newBlueprint, blueprints: currentBlueprints });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Eliminar plano de producto
app.delete('/api/products/:id/blueprint/:index', async (req, res) => {
  try {
    const { id, index } = req.params;
    const product = await getQuery("SELECT blueprints FROM products WHERE id = ?", [id]);
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' });

    const currentBlueprints = product.blueprints ? JSON.parse(product.blueprints) : [];
    const idx = parseInt(index, 10);
    if (idx >= 0 && idx < currentBlueprints.length) {
      const removed = currentBlueprints.splice(idx, 1)[0];
      // Intentar borrar archivo físico de forma segura (sin path traversal)
      if (removed?.filename) {
        const safeName = path.basename(String(removed.filename));
        const resolvedBase = path.resolve(blueprintsDir);
        const filePath = path.resolve(blueprintsDir, safeName);
        if (safeName && safeName !== '.' && safeName !== '..' && filePath.startsWith(resolvedBase + path.sep) && fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      await runQuery(
        "UPDATE products SET blueprints = ?, updated_at = datetime('now') WHERE id = ?",
        [JSON.stringify(currentBlueprints), id]
      );
    }

    res.json({ success: true, blueprints: currentBlueprints });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Guardar croquis 2D personalizado de un producto del catálogo
app.patch('/api/products/:id/cut-layout', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await getQuery("SELECT id FROM products WHERE id = ?", [id]);
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' });

    const layout = req.body?.cut_layout ?? null;
    await runQuery(
      "UPDATE products SET cut_layout = ?, updated_at = datetime('now') WHERE id = ?",
      [layout ? JSON.stringify(layout) : null, id]
    );
    res.json({ success: true, id: Number(id), cut_layout: layout });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3.5 MAESTRO DE CLIENTES Y ESTADÍSTICAS
// ==========================================
function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-8) : '';
}

function normalizeClientName(name) {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function recordMatchesClient(record, client) {
  if (!record || !client) return false;
  if (record.client_id && Number(record.client_id) === Number(client.id)) return true;
  if (record.client_id) return false; // Ya vinculado explícitamente a otro cliente
  const cPhone = normalizePhoneDigits(client.phone);
  const rPhone = normalizePhoneDigits(record.client_phone);
  if (cPhone && rPhone && cPhone === rPhone) return true;
  const cName = normalizeClientName(client.name);
  const rName = normalizeClientName(record.client_name);
  return Boolean(cName && rName && cName === rName);
}

function computeClientStatistics(client, allOrders, allQuotes) {
  const APPROVED_STATUSES = new Set([
    'confirmado', 'en_planos', 'materiales_listos', 'en_corte',
    'en_armado', 'listo_entrega', 'entregado'
  ]);

  const clientOrders = allOrders.filter(o => recordMatchesClient(o, client));
  const clientQuotes = allQuotes.filter(q => recordMatchesClient(q, client));

  const approvedOrders = clientOrders.filter(o => APPROVED_STATUSES.has(o.status));
  const deliveredOrders = approvedOrders.filter(o => o.status === 'entregado');
  const activeOrders = approvedOrders.filter(o => o.status !== 'entregado');
  const rejectedOrders = clientOrders.filter(o => o.status === 'no_aprobado' || o.status === 'cancelado');
  const pendingOrders = clientOrders.filter(o => o.status === 'presupuesto');

  const approvedQuotes = clientQuotes.filter(q => q.status === 'aprobado');
  const rejectedQuotes = clientQuotes.filter(q => q.status === 'no_aprobado' || q.status === 'rechazado');
  const pendingQuotes = clientQuotes.filter(q => !['aprobado', 'no_aprobado', 'rechazado'].includes(q.status));

  const totalFacturado = Math.round(
    approvedOrders.reduce((s, o) => s + (Number(o.total_price) || 0), 0)
  );
  const totalCostoEstimado = Math.round(
    approvedOrders.reduce((s, o) => s + (Number(o.estimated_cost) || 0), 0)
  );
  const totalGananciaObtenida = Math.round(
    approvedOrders.reduce((s, o) => s + ((Number(o.total_price) || 0) - (Number(o.estimated_cost) || 0)), 0)
  );
  const saldoPendiente = Math.round(
    approvedOrders.reduce((s, o) => s + (Number(o.balance_pending) || 0), 0)
  );
  const pedidosSinCosto = approvedOrders.filter(o => !(Number(o.estimated_cost) > 0)).length;

  // Cotizaciones rechazadas totales (del cotizador + pedidos marcados no aprobados que no vinieron de cotizador)
  const quoteNumbers = new Set(clientQuotes.map(q => q.quote_number).filter(Boolean));
  const standaloneRejectedOrders = rejectedOrders.filter(o => {
    if (o.source_quote_id) return false;
    const m = String(o.notes || '').match(/COT-\d{4}-\d+/);
    return !(m && quoteNumbers.has(m[0]));
  });

  const cotizacionesAprobadas = approvedQuotes.length;
  const cotizacionesRechazadas = rejectedQuotes.length + standaloneRejectedOrders.length;
  const cotizacionesPendientes = pendingQuotes.length + pendingOrders.length;
  const decididas = cotizacionesAprobadas + cotizacionesRechazadas;
  const tasaAprobacion = decididas > 0
    ? Math.round((cotizacionesAprobadas / decididas) * 1000) / 10
    : null;

  const dates = [
    ...clientOrders.map(o => o.order_date || o.created_at),
    ...clientQuotes.map(q => q.date || q.created_at)
  ].filter(Boolean).map(d => String(d).slice(0, 10)).sort((a, b) => b.localeCompare(a));

  return {
    pedidosRealizados: approvedOrders.length,
    pedidosEntregados: deliveredOrders.length,
    pedidosEnCurso: activeOrders.length,
    cotizacionesAprobadas,
    cotizacionesRechazadas,
    cotizacionesPendientes,
    totalCotizaciones: clientQuotes.length,
    tasaAprobacion,
    totalFacturado,
    totalCostoEstimado,
    totalGananciaObtenida,
    saldoPendiente,
    pedidosSinCosto,
    ultimoMovimiento: dates[0] || null,
    clientOrders,
    clientQuotes
  };
}

async function findOrCreateClient({
  client_id,
  client_name,
  client_phone,
  client_email,
  client_address,
  contact_channel
}) {
  if (client_id) {
    const existing = await getQuery("SELECT * FROM clients WHERE id = ?", [Number(client_id)]);
    if (existing) {
      // Completar campos vacíos del cliente si llegaron nuevos datos
      const nextPhone = existing.phone || String(client_phone || '').trim();
      const nextEmail = existing.email || String(client_email || '').trim();
      const nextAddress = existing.address || String(client_address || '').trim();
      const nextChannel = existing.contact_channel || String(contact_channel || '').trim();
      if (
        nextPhone !== existing.phone ||
        nextEmail !== existing.email ||
        nextAddress !== existing.address ||
        nextChannel !== existing.contact_channel
      ) {
        await runQuery(
          `UPDATE clients SET phone=?, email=?, address=?, contact_channel=?, updated_at=datetime('now') WHERE id = ?`,
          [nextPhone, nextEmail, nextAddress, nextChannel, existing.id]
        );
      }
      return existing.id;
    }
  }

  const cleanName = String(client_name || '').trim();
  if (!cleanName) return null;

  const targetPhone = normalizePhoneDigits(client_phone);
  const targetName = normalizeClientName(cleanName);
  const allClients = await allQuery("SELECT * FROM clients");

  const matched = allClients.find(c => {
    const cPhone = normalizePhoneDigits(c.phone);
    if (targetPhone && cPhone && targetPhone === cPhone) return true;
    return normalizeClientName(c.name) === targetName;
  });

  if (matched) {
    const nextPhone = matched.phone || String(client_phone || '').trim();
    const nextEmail = matched.email || String(client_email || '').trim();
    const nextAddress = matched.address || String(client_address || '').trim();
    const nextChannel = matched.contact_channel || String(contact_channel || '').trim();
    if (
      nextPhone !== matched.phone ||
      nextEmail !== matched.email ||
      nextAddress !== matched.address ||
      nextChannel !== matched.contact_channel
    ) {
      await runQuery(
        `UPDATE clients SET phone=?, email=?, address=?, contact_channel=?, updated_at=datetime('now') WHERE id = ?`,
        [nextPhone, nextEmail, nextAddress, nextChannel, matched.id]
      );
    }
    return matched.id;
  }

  const res = await runQuery(
    `INSERT INTO clients (name, phone, email, address, contact_channel, observations, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, '', 'normal', datetime('now'), datetime('now'))`,
    [
      cleanName,
      String(client_phone || '').trim(),
      String(client_email || '').trim(),
      String(client_address || '').trim(),
      String(contact_channel || '').trim()
    ]
  );
  return res.lastID;
}

app.get('/api/clients', async (req, res) => {
  try {
    const [clients, allOrders, allQuotes] = await Promise.all([
      allQuery("SELECT * FROM clients ORDER BY name COLLATE NOCASE ASC, id DESC"),
      allQuery("SELECT * FROM orders ORDER BY id DESC"),
      allQuery("SELECT * FROM quotes ORDER BY id DESC")
    ]);

    const enriched = clients.map(c => {
      const { clientOrders, clientQuotes, ...stats } = computeClientStatistics(c, allOrders, allQuotes);
      return {
        ...c,
        stats
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/clients/:id', async (req, res) => {
  try {
    const client = await getQuery("SELECT * FROM clients WHERE id = ?", [req.params.id]);
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const [allOrders, allQuotes] = await Promise.all([
      allQuery("SELECT * FROM orders ORDER BY id DESC"),
      allQuery("SELECT * FROM quotes ORDER BY id DESC")
    ]);

    const { clientOrders, clientQuotes, ...stats } = computeClientStatistics(client, allOrders, allQuotes);
    res.json({
      ...client,
      stats,
      orders: clientOrders.map(o => ({
        id: o.id,
        order_number: o.order_number,
        title: o.title,
        status: o.status,
        total_price: o.total_price,
        estimated_cost: o.estimated_cost,
        deposit_paid: o.deposit_paid,
        balance_pending: o.balance_pending,
        order_date: o.order_date,
        delivery_date_promised: o.delivery_date_promised
      })),
      quotes: clientQuotes.map(q => ({
        id: q.id,
        quote_number: q.quote_number,
        project_title: q.project_title,
        status: q.status,
        final_price: q.final_price,
        total_cost: q.total_cost,
        date: q.date,
        rejection_reason: q.rejection_reason
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clients', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });

    const validStatuses = new Set(['normal', 'vip', 'no_vender']);
    const status = validStatuses.has(req.body?.status) ? req.body.status : 'normal';

    const result = await runQuery(
      `INSERT INTO clients (name, phone, email, address, contact_channel, observations, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        name,
        String(req.body?.phone || '').trim(),
        String(req.body?.email || '').trim(),
        String(req.body?.address || '').trim(),
        String(req.body?.contact_channel || '').trim(),
        String(req.body?.observations || '').trim(),
        status
      ]
    );

    const created = await getQuery("SELECT * FROM clients WHERE id = ?", [result.lastID]);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/clients/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM clients WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Cliente no encontrado' });

    const name = String(req.body?.name ?? existing.name).trim();
    if (!name) return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });

    const validStatuses = new Set(['normal', 'vip', 'no_vender']);
    const status = validStatuses.has(req.body?.status) ? req.body.status : (existing.status || 'normal');

    await runQuery(
      `UPDATE clients
       SET name=?, phone=?, email=?, address=?, contact_channel=?, observations=?, status=?, updated_at=datetime('now')
       WHERE id = ?`,
      [
        name,
        String(req.body?.phone ?? existing.phone ?? '').trim(),
        String(req.body?.email ?? existing.email ?? '').trim(),
        String(req.body?.address ?? existing.address ?? '').trim(),
        String(req.body?.contact_channel ?? existing.contact_channel ?? '').trim(),
        String(req.body?.observations ?? existing.observations ?? '').trim(),
        status,
        id
      ]
    );

    const updated = await getQuery("SELECT * FROM clients WHERE id = ?", [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/clients/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await runQuery("UPDATE orders SET client_id = NULL WHERE client_id = ?", [id]);
    await runQuery("UPDATE quotes SET client_id = NULL WHERE client_id = ?", [id]);
    await runQuery("DELETE FROM clients WHERE id = ?", [id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clients/sync-from-history', async (req, res) => {
  try {
    const unlinkedOrders = await allQuery("SELECT * FROM orders WHERE client_id IS NULL ORDER BY id ASC");
    const unlinkedQuotes = await allQuery("SELECT * FROM quotes WHERE client_id IS NULL ORDER BY id ASC");
    let linkedOrders = 0;
    let linkedQuotes = 0;

    for (const o of unlinkedOrders) {
      if (!String(o.client_name || '').trim()) continue;
      const cid = await findOrCreateClient({
        client_name: o.client_name,
        client_phone: o.client_phone,
        client_email: o.client_email,
        client_address: o.client_address,
        contact_channel: o.contact_channel
      });
      if (cid) {
        await runQuery("UPDATE orders SET client_id = ? WHERE id = ?", [cid, o.id]);
        linkedOrders++;
      }
    }

    for (const q of unlinkedQuotes) {
      if (!String(q.client_name || '').trim()) continue;
      const cid = await findOrCreateClient({
        client_name: q.client_name,
        client_phone: q.client_phone,
        client_address: q.client_address,
        contact_channel: q.contact_channel
      });
      if (cid) {
        await runQuery("UPDATE quotes SET client_id = ? WHERE id = ?", [cid, q.id]);
        linkedQuotes++;
      }
    }

    res.json({ success: true, linkedOrders, linkedQuotes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 4. SEGUIMIENTO DE PEDIDOS (PIPELINE / KANBAN)
// ==========================================
app.get('/api/orders', async (req, res) => {
  try {
    const orders = await allQuery("SELECT * FROM orders ORDER BY id DESC");
    const parsed = orders.map(o => ({
      ...o,
      items: safeJsonParse(o.items, []),
      cutlist: safeJsonParse(o.cutlist, []),
      blueprints: safeJsonParse(o.blueprints, []),
      cut_layout: safeJsonParse(o.cut_layout, null)
    }));
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders/:id', async (req, res) => {
  try {
    const o = await getQuery("SELECT * FROM orders WHERE id = ?", [req.params.id]);
    if (!o) return res.status(404).json({ error: 'Pedido no encontrado' });
    res.json({
      ...o,
      items: safeJsonParse(o.items, []),
      cutlist: safeJsonParse(o.cutlist, []),
      blueprints: safeJsonParse(o.blueprints, []),
      cut_layout: safeJsonParse(o.cut_layout, null)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Guardar croquis 2D personalizado de un pedido
app.patch('/api/orders/:id/cut-layout', async (req, res) => {
  try {
    const { id } = req.params;
    const order = await getQuery("SELECT id FROM orders WHERE id = ?", [id]);
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    const layout = req.body?.cut_layout ?? null;
    await runQuery(
      "UPDATE orders SET cut_layout = ?, updated_at = datetime('now') WHERE id = ?",
      [layout ? JSON.stringify(layout) : null, id]
    );
    res.json({ success: true, id: Number(id), cut_layout: layout });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const {
      order_number,
      client_name,
      client_phone,
      client_email,
      client_address,
      title,
      status,
      priority,
      total_price,
      deposit_paid,
      deposit_payment_method,
      estimated_cost,
      order_date,
      delivery_date_promised,
      notes,
      installation_required,
      items,
      cutlist,
      blueprints,
      cut_layout,
      contact_channel,
      source_quote_id,
      client_id
    } = req.body;

    const total = Number(total_price) || 0;
    const deposit = Number(deposit_paid) || 0;
    const balance = Math.max(0, total - deposit);
    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    const shortYear = todayAr.slice(2, 4);
    const finalOrderNumber = (order_number && String(order_number).trim())
      ? String(order_number).trim().toUpperCase()
      : await getNextSequentialDocNumber('orders', 'order_number', `TK-${shortYear}-`);

    const resolvedClientId = await findOrCreateClient({
      client_id,
      client_name,
      client_phone,
      client_email,
      client_address,
      contact_channel
    });

    const result = await runQuery(
      `INSERT INTO orders (order_number, client_name, client_phone, client_email, client_address, title, status, priority, total_price, deposit_paid, balance_pending, estimated_cost, order_date, delivery_date_promised, notes, installation_required, items, cutlist, blueprints, cut_layout, contact_channel, source_quote_id, client_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        finalOrderNumber,
        client_name,
        client_phone,
        client_email,
        client_address,
        title,
        status || 'presupuesto',
        priority || 'normal',
        total,
        deposit,
        balance,
        Number(estimated_cost) || 0,
        order_date || todayAr,
        delivery_date_promised || '',
        notes || '',
        installation_required ? 1 : 0,
        JSON.stringify(items || []),
        JSON.stringify(cutlist || []),
        JSON.stringify(blueprints || []),
        cut_layout ? JSON.stringify(cut_layout) : null,
        String(contact_channel || '').trim(),
        source_quote_id ? Number(source_quote_id) : null,
        resolvedClientId
      ]
    );

    // Si se registró seña al crear el pedido, crear automáticamente el movimiento de ingreso en caja
    const validPayMethods = new Set(['efectivo', 'transferencia', 'mercadopago', 'cheque', 'otro']);
    const depositMethod = validPayMethods.has(deposit_payment_method) ? deposit_payment_method : 'transferencia';
    if (deposit > 0) {
      await runQuery(
        `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
         VALUES ('ingreso', 'seña_pedido', ?, ?, ?, ?, ?, datetime('now'))`,
        [deposit, order_date || new Date().toISOString().slice(0, 10), depositMethod, `Seña inicial por Pedido ${finalOrderNumber} (${client_name})`, result.lastID]
      );
    }

    const created = await getQuery("SELECT * FROM orders WHERE id = ?", [result.lastID]);
    res.status(201).json({
      ...created,
      items: JSON.parse(created.items || '[]'),
      cutlist: JSON.parse(created.cutlist || '[]'),
      blueprints: JSON.parse(created.blueprints || '[]')
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Pedido no encontrado' });

    const {
      order_number,
      client_name,
      client_phone,
      client_email,
      client_address,
      title,
      status,
      priority,
      total_price,
      deposit_paid,
      balance_pending,
      estimated_cost,
      order_date,
      delivery_date_promised,
      completion_date,
      notes,
      installation_required,
      items,
      cutlist,
      blueprints,
      contact_channel,
      client_id
    } = req.body;

    const total = total_price !== undefined ? (Number(total_price) || 0) : (Number(existing.total_price) || 0);
    const deposit = deposit_paid !== undefined ? (Number(deposit_paid) || 0) : (Number(existing.deposit_paid) || 0);
    const balance = balance_pending !== undefined ? Number(balance_pending) : Math.max(0, total - deposit);
    const nextStatus = status ?? existing.status;
    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;

    const finalOrderDate = (order_date !== undefined && order_date !== null && String(order_date).trim() !== '')
      ? order_date
      : (existing.order_date || todayAr);

    let finalCompletionDate = (completion_date !== undefined && completion_date !== null && String(completion_date).trim() !== '')
      ? completion_date
      : (existing.completion_date || '');
    if (nextStatus === 'entregado' && !finalCompletionDate) {
      finalCompletionDate = todayAr;
    }

    const resolvedClientId = await findOrCreateClient({
      client_id: client_id !== undefined ? client_id : existing.client_id,
      client_name: client_name ?? existing.client_name,
      client_phone: client_phone ?? existing.client_phone,
      client_email: client_email ?? existing.client_email,
      client_address: client_address ?? existing.client_address,
      contact_channel: contact_channel !== undefined ? contact_channel : existing.contact_channel
    });

    await runQuery(
      `UPDATE orders SET order_number=?, client_name=?, client_phone=?, client_email=?, client_address=?, title=?, status=?, priority=?, total_price=?, deposit_paid=?, balance_pending=?, estimated_cost=?, order_date=?, delivery_date_promised=?, completion_date=?, notes=?, installation_required=?, items=?, cutlist=?, blueprints=?, contact_channel=?, client_id=?, updated_at=datetime('now')
       WHERE id = ?`,
      [
        order_number ?? existing.order_number,
        client_name ?? existing.client_name,
        client_phone ?? existing.client_phone,
        client_email ?? existing.client_email,
        client_address ?? existing.client_address,
        title ?? existing.title,
        nextStatus,
        priority ?? existing.priority,
        total,
        deposit,
        balance,
        estimated_cost !== undefined ? (Number(estimated_cost) || 0) : (Number(existing.estimated_cost) || 0),
        finalOrderDate,
        delivery_date_promised ?? existing.delivery_date_promised,
        finalCompletionDate,
        notes ?? existing.notes,
        installation_required !== undefined ? (installation_required ? 1 : 0) : existing.installation_required,
        items !== undefined ? JSON.stringify(items || []) : (existing.items || '[]'),
        cutlist !== undefined ? JSON.stringify(cutlist || []) : (existing.cutlist || '[]'),
        blueprints !== undefined ? JSON.stringify(blueprints || []) : (existing.blueprints || '[]'),
        contact_channel !== undefined ? String(contact_channel || '').trim() : (existing.contact_channel || ''),
        resolvedClientId,
        id
      ]
    );

    const updated = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    res.json({
      ...updated,
      items: JSON.parse(updated.items || '[]'),
      cutlist: JSON.parse(updated.cutlist || '[]'),
      blueprints: JSON.parse(updated.blueprints || '[]'),
      cut_layout: updated.cut_layout ? JSON.parse(updated.cut_layout) : null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cambiar estado rápido de pedido (para Kanban / botones)
app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejection_reason } = req.body;
    let extraSql = '';
    const params = [status];
    if (status === 'entregado') {
      extraSql += ", completion_date = date('now')";
    } else if (status === 'no_aprobado') {
      extraSql += ", rejected_at = datetime('now'), rejection_reason = ?";
      params.push(rejection_reason || 'Sin especificar');
    }
    params.push(id);

    await runQuery(
      `UPDATE orders SET status = ? ${extraSql}, updated_at = datetime('now') WHERE id = ?`,
      params
    );

    const updated = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Registrar un pago/cobro para un pedido (actualiza seña, saldo y crea transacción)
app.post('/api/orders/:id/add-payment', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, payment_method, date, description, type } = req.body; // type: 'seña_pedido' | 'saldo_pedido'
    const order = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    const payAmount = Number(amount) || 0;
    if (payAmount <= 0) return res.status(400).json({ error: 'El monto debe ser mayor a 0' });

    const newDeposit = (Number(order.deposit_paid) || 0) + payAmount;
    const newBalance = Math.max(0, (Number(order.total_price) || 0) - newDeposit);

    await runQuery(
      "UPDATE orders SET deposit_paid = ?, balance_pending = ?, updated_at = datetime('now') WHERE id = ?",
      [newDeposit, newBalance, id]
    );

    // Crear movimiento de caja
    await runQuery(
      `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
       VALUES ('ingreso', ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        type || (newBalance === 0 ? 'saldo_pedido' : 'seña_pedido'),
        payAmount,
        date || new Date().toISOString().slice(0, 10),
        payment_method || 'transferencia',
        description || `Cobro para Pedido ${order.order_number} (${order.client_name})`,
        id
      ]
    );

    const updatedOrder = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    res.json({
      success: true,
      order: {
        ...updatedOrder,
        items: JSON.parse(updatedOrder.items || '[]'),
        cutlist: JSON.parse(updatedOrder.cutlist || '[]'),
        blueprints: JSON.parse(updatedOrder.blueprints || '[]')
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Subir plano técnico específico para un pedido
app.post('/api/orders/:id/upload-blueprint', upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });

    const order = await getQuery("SELECT blueprints FROM orders WHERE id = ?", [id]);
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    const currentBlueprints = order.blueprints ? JSON.parse(order.blueprints) : [];
    const newBlueprint = {
      name: req.file.originalname,
      filename: req.file.filename,
      path: `/uploads/blueprints/${req.file.filename}`,
      size: `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`,
      mimetype: req.file.mimetype,
      upload_date: new Date().toISOString().slice(0, 10)
    };

    currentBlueprints.push(newBlueprint);

    await runQuery(
      "UPDATE orders SET blueprints = ?, updated_at = datetime('now') WHERE id = ?",
      [JSON.stringify(currentBlueprints), id]
    );

    res.json({ success: true, blueprint: newBlueprint, blueprints: currentBlueprints });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Eliminar pedido con opción de registrar devolución de seña en Caja
app.post('/api/orders/:id/delete', async (req, res) => {
  try {
    const { id } = req.params;
    const order = await getQuery("SELECT * FROM orders WHERE id = ?", [id]);
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    const {
      refund_deposit = false,
      refund_amount,
      refund_payment_method = 'transferencia',
      refund_date,
      refund_notes
    } = req.body || {};

    const validMethods = new Set(['efectivo', 'transferencia', 'mercadopago', 'cheque', 'otro']);
    const method = validMethods.has(refund_payment_method) ? refund_payment_method : 'transferencia';
    const rawRefund = refund_amount !== undefined && refund_amount !== ''
      ? Number(refund_amount)
      : (Number(order.deposit_paid) || 0);
    const refundAmt = Math.max(0, Number.isFinite(rawRefund) ? rawRefund : 0);
    const shouldRefund = Boolean(refund_deposit) && refundAmt > 0;
    const cleanDate = (refund_date && /^\d{4}-\d{2}-\d{2}$/.test(String(refund_date).trim()))
      ? String(refund_date).trim()
      : new Date().toISOString().slice(0, 10);

    let refundTxId = null;

    await runQuery("BEGIN TRANSACTION");
    try {
      if (shouldRefund) {
        const desc = String(refund_notes || '').trim() || `Devolución de seña por eliminación de Pedido ${order.order_number} (${order.client_name})`;
        const txResult = await runQuery(
          `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
           VALUES ('egreso', 'devolucion_sena', ?, ?, ?, ?, NULL, datetime('now'))`,
          [refundAmt, cleanDate, method, desc]
        );
        refundTxId = txResult.lastID;
      }

      await runQuery("DELETE FROM orders WHERE id = ?", [id]);
      await runQuery("COMMIT");
    } catch (txErr) {
      await runQuery("ROLLBACK");
      throw txErr;
    }

    const refundTx = refundTxId
      ? await getQuery("SELECT * FROM transactions WHERE id = ?", [refundTxId])
      : null;

    res.json({
      success: true,
      refunded: shouldRefund,
      refundAmount: shouldRefund ? refundAmt : 0,
      refundTransaction: refundTx
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM orders WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 5. MOVIMIENTOS DE DINERO (CAJA Y FINANZAS)
// ==========================================
app.get('/api/transactions', async (req, res) => {
  try {
    const { startDate, endDate, category, type, payment_method } = req.query;
    let query = "SELECT t.*, o.order_number, o.client_name FROM transactions t LEFT JOIN orders o ON t.order_id = o.id WHERE 1=1";
    const params = [];

    if (startDate) {
      query += " AND t.date >= ?";
      params.push(startDate);
    }
    if (endDate) {
      query += " AND t.date <= ?";
      params.push(endDate);
    }
    if (category) {
      query += " AND t.category = ?";
      params.push(category);
    }
    if (type) {
      query += " AND t.type = ?";
      params.push(type);
    }
    if (payment_method) {
      query += " AND t.payment_method = ?";
      params.push(payment_method);
    }

    query += " ORDER BY t.date DESC, t.id DESC";
    const transactions = await allQuery(query, params);
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/transactions/adjust-balance', async (req, res) => {
  try {
    const { payment_method, target_balance, date, reason } = req.body || {};
    const validMethods = new Set(['efectivo', 'transferencia', 'mercadopago', 'cheque', 'otro']);
    const method = validMethods.has(payment_method) ? payment_method : null;
    if (!method) {
      return res.status(400).json({ error: 'Seleccioná una caja o medio de pago válido.' });
    }
    if (target_balance === undefined || target_balance === null || target_balance === '' || !Number.isFinite(Number(target_balance))) {
      return res.status(400).json({ error: 'Ingresá un nuevo saldo real válido.' });
    }
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      return res.status(400).json({ error: 'Debés indicar el motivo del ajuste de saldo.' });
    }

    const row = await getQuery(
      `SELECT COALESCE(SUM(CASE WHEN type = 'ingreso' THEN amount ELSE -amount END), 0) AS current_balance
       FROM transactions
       WHERE payment_method = ?`,
      [method]
    );
    const currentBalance = Number(row?.current_balance) || 0;
    const desiredBalance = Math.round(Number(target_balance) * 100) / 100;
    const diff = Math.round((desiredBalance - currentBalance) * 100) / 100;

    if (Math.abs(diff) < 0.01) {
      return res.status(400).json({ error: 'El nuevo saldo coincide con el saldo actual de esta caja. No hay diferencia para ajustar.' });
    }

    const txType = diff > 0 ? 'ingreso' : 'egreso';
    const txAmount = Math.abs(diff);
    const txDate = (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date).trim()))
      ? String(date).trim()
      : new Date().toISOString().slice(0, 10);

    const fmt = (n) => `$ ${Math.round(n).toLocaleString('es-AR')}`;
    const description = `Ajuste de saldo (${fmt(currentBalance)} → ${fmt(desiredBalance)}) · Motivo: ${cleanReason}`;

    const result = await runQuery(
      `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
       VALUES (?, 'ajuste_saldo', ?, ?, ?, ?, NULL, datetime('now'))`,
      [txType, txAmount, txDate, method, description]
    );

    const created = await getQuery(
      "SELECT t.*, o.order_number, o.client_name FROM transactions t LEFT JOIN orders o ON t.order_id = o.id WHERE t.id = ?",
      [result.lastID]
    );

    res.status(201).json({
      success: true,
      previousBalance: currentBalance,
      newBalance: desiredBalance,
      difference: diff,
      transaction: created
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: recalcular seña/cobrado y saldo pendiente de un pedido desde sus movimientos en Caja
async function recalculateOrderPaymentsFromTransactions(orderId) {
  if (!orderId) return;
  const order = await getQuery("SELECT id, total_price FROM orders WHERE id = ?", [orderId]);
  if (!order) return;

  const row = await getQuery(
    `SELECT SUM(amount) as total_paid
     FROM transactions
     WHERE order_id = ? AND type = 'ingreso' AND category IN ('seña_pedido', 'saldo_pedido')`,
    [orderId]
  );
  const totalPaid = Math.round(Number(row?.total_paid) || 0);
  const totalPrice = Number(order.total_price) || 0;
  const balancePending = Math.max(0, Math.round(totalPrice - totalPaid));

  await runQuery(
    "UPDATE orders SET deposit_paid = ?, balance_pending = ?, updated_at = datetime('now') WHERE id = ?",
    [totalPaid, balancePending, orderId]
  );
}

app.post('/api/transactions', async (req, res) => {
  try {
    const { type, category, amount, date, payment_method, description, order_id } = req.body;
    if (!['ingreso', 'egreso'].includes(type)) {
      return res.status(400).json({ error: 'Tipo de movimiento inválido (debe ser ingreso o egreso).' });
    }
    const parsedAmount = Number(amount) || 0;
    if (parsedAmount <= 0) return res.status(400).json({ error: 'El monto debe ser positivo' });

    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    const linkedOrderId = order_id ? Number(order_id) : null;

    const result = await runQuery(
      `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        type,
        category,
        parsedAmount,
        date || todayAr,
        payment_method || 'efectivo',
        description || '',
        linkedOrderId
      ]
    );

    if (linkedOrderId && type === 'ingreso' && ['seña_pedido', 'saldo_pedido'].includes(category)) {
      await recalculateOrderPaymentsFromTransactions(linkedOrderId);
    }

    const created = await getQuery(
      "SELECT t.*, o.order_number, o.client_name FROM transactions t LEFT JOIN orders o ON t.order_id = o.id WHERE t.id = ?",
      [result.lastID]
    );
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/transactions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM transactions WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Movimiento no encontrado' });

    const { type, category, amount, date, payment_method, description, order_id } = req.body;
    if (!['ingreso', 'egreso'].includes(type)) {
      return res.status(400).json({ error: 'Tipo de movimiento inválido (debe ser ingreso o egreso).' });
    }
    const parsedAmount = Number(amount) || 0;
    if (parsedAmount <= 0) return res.status(400).json({ error: 'El monto debe ser positivo' });

    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    const linkedOrderId = order_id ? Number(order_id) : null;

    await runQuery(
      `UPDATE transactions SET type=?, category=?, amount=?, date=?, payment_method=?, description=?, order_id=?
       WHERE id = ?`,
      [
        type,
        category,
        parsedAmount,
        date || existing.date || todayAr,
        payment_method || 'efectivo',
        description || '',
        linkedOrderId,
        id
      ]
    );

    const affectedOrders = new Set();
    if (existing.order_id && existing.type === 'ingreso' && ['seña_pedido', 'saldo_pedido'].includes(existing.category)) {
      affectedOrders.add(Number(existing.order_id));
    }
    if (linkedOrderId && type === 'ingreso' && ['seña_pedido', 'saldo_pedido'].includes(category)) {
      affectedOrders.add(linkedOrderId);
    }
    for (const oid of affectedOrders) {
      await recalculateOrderPaymentsFromTransactions(oid);
    }

    const updated = await getQuery(
      "SELECT t.*, o.order_number, o.client_name FROM transactions t LEFT JOIN orders o ON t.order_id = o.id WHERE t.id = ?",
      [id]
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM transactions WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Movimiento no encontrado' });

    await runQuery("DELETE FROM transactions WHERE id = ?", [id]);

    // Si estaba vinculado a un cobro de pedido, recalcular saldo del pedido
    if (existing.order_id && existing.type === 'ingreso' && ['seña_pedido', 'saldo_pedido'].includes(existing.category)) {
      await recalculateOrderPaymentsFromTransactions(Number(existing.order_id));
    }

    // Si correspondía a una compra programada marcada como comprada, devolverla a pendiente
    await runQuery(
      "UPDATE purchases SET status = 'pendiente', transaction_id = NULL, purchased_at = NULL WHERE transaction_id = ?",
      [id]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 5.1 PROGRAMACIÓN DE COMPRAS
// ==========================================
app.get('/api/purchases', async (req, res) => {
  try {
    const { status, supplier, priority } = req.query;
    let query = `
      SELECT p.*, o.order_number, o.client_name 
      FROM purchases p 
      LEFT JOIN orders o ON p.order_id = o.id 
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== 'all') {
      query += " AND p.status = ?";
      params.push(status);
    }
    if (supplier && supplier !== 'all') {
      query += " AND p.supplier = ?";
      params.push(supplier);
    }
    if (priority && priority !== 'all') {
      query += " AND p.priority = ?";
      params.push(priority);
    }

    query += " ORDER BY p.target_date ASC, p.id DESC";
    const purchases = await allQuery(query, params);
    res.json(purchases);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/purchases', async (req, res) => {
  try {
    const {
      item_name,
      category,
      quantity,
      unit,
      estimated_unit_cost,
      estimated_total,
      supplier,
      target_date,
      priority,
      status,
      notes,
      order_id
    } = req.body;

    const qty = Number(quantity) || 1;
    const unitCost = Number(estimated_unit_cost) || 0;
    const total = Number(estimated_total) || (qty * unitCost);

    const result = await runQuery(
      `INSERT INTO purchases (item_name, category, quantity, unit, estimated_unit_cost, estimated_total, supplier, target_date, priority, status, notes, order_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        item_name,
        category || 'maderas_placas',
        qty,
        unit || 'unidad',
        unitCost,
        total,
        supplier || '',
        target_date || new Date().toISOString().slice(0, 10),
        priority || 'normal',
        status || 'pendiente',
        notes || '',
        order_id ? Number(order_id) : null
      ]
    );

    const created = await getQuery(
      "SELECT p.*, o.order_number, o.client_name FROM purchases p LEFT JOIN orders o ON p.order_id = o.id WHERE p.id = ?",
      [result.lastID]
    );
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/purchases/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      item_name,
      category,
      quantity,
      unit,
      estimated_unit_cost,
      estimated_total,
      supplier,
      target_date,
      priority,
      status,
      notes,
      order_id
    } = req.body;

    const qty = Number(quantity) || 1;
    const unitCost = Number(estimated_unit_cost) || 0;
    const total = Number(estimated_total) || (qty * unitCost);

    await runQuery(
      `UPDATE purchases 
       SET item_name=?, category=?, quantity=?, unit=?, estimated_unit_cost=?, estimated_total=?, supplier=?, target_date=?, priority=?, status=?, notes=?, order_id=?
       WHERE id = ?`,
      [
        item_name,
        category,
        qty,
        unit,
        unitCost,
        total,
        supplier,
        target_date,
        priority,
        status,
        notes,
        order_id ? Number(order_id) : null,
        id
      ]
    );

    const updated = await getQuery(
      "SELECT p.*, o.order_number, o.client_name FROM purchases p LEFT JOIN orders o ON p.order_id = o.id WHERE p.id = ?",
      [id]
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Marcar compra como realizada y opcionalmente registrar gasto en caja
app.post('/api/purchases/:id/mark-purchased', async (req, res) => {
  try {
    const { id } = req.params;
    const { actual_amount, payment_method, date, register_expense } = req.body;

    const purchase = await getQuery("SELECT * FROM purchases WHERE id = ?", [id]);
    if (!purchase) return res.status(404).json({ error: 'Compra no encontrada' });
    if (purchase.status === 'comprado') {
      return res.status(409).json({ error: 'Esta compra ya fue marcada como comprada anteriormente.' });
    }

    const finalAmount = Number(actual_amount) || Number(purchase.estimated_total) || 0;
    const purchaseDate = date || getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    let txId = null;

    if (register_expense && finalAmount > 0) {
      const txResult = await runQuery(
        `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
         VALUES ('egreso', ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          purchase.category || 'maderas_placas',
          finalAmount,
          purchaseDate,
          payment_method || 'transferencia',
          `Compra de ${purchase.item_name} ${purchase.supplier ? `(${purchase.supplier})` : ''}`,
          purchase.order_id || null
        ]
      );
      txId = txResult.lastID;
    }

    await runQuery(
      `UPDATE purchases 
       SET status = 'comprado', purchased_at = ?, transaction_id = ? 
       WHERE id = ?`,
      [purchaseDate, txId, id]
    );

    const updated = await getQuery(
      "SELECT p.*, o.order_number, o.client_name FROM purchases p LEFT JOIN orders o ON p.order_id = o.id WHERE p.id = ?",
      [id]
    );
    res.json({ success: true, purchase: updated, transaction_id: txId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/purchases/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM purchases WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 5.B. COSTOS INDIRECTOS, ACTIVOS (USD) & CARGA FABRIL (OVERHEAD / CIF)
// ==========================================
const BNA_USD_SYNC_INTERVAL_MS = 4 * 60 * 60 * 1000; // cada 4 horas
const historicalUsdCache = new Map();

function parseArsNumber(raw) {
  if (raw === null || raw === undefined) return NaN;
  const cleaned = String(raw).trim().replace(/\./g, '').replace(',', '.');
  return Number(cleaned);
}

async function fetchWithTimeout(url, timeoutMs = 6500, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'TallerKatmandu/2.0 (+https://taller-katmandu-production.up.railway.app)',
        'Accept': 'application/json, text/html;q=0.9, */*;q=0.8',
        ...headers
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBnaOfficialSellRate() {
  // 1. Fuente primaria oficial: sitio del Banco de la Nación Argentina (Dólar Billete Venta)
  try {
    const resp = await fetchWithTimeout('https://www.bna.com.ar/Personas', 6500);
    if (resp.ok) {
      const html = await resp.text();
      const match = html.match(/Dolar\s+U\.S\.A<\/td>\s*<td[^>]*>([\d.,]+)<\/td>\s*<td[^>]*>([\d.,]+)<\/td>/i);
      if (match) {
        const compra = parseArsNumber(match[1]);
        const venta = parseArsNumber(match[2]);
        if (venta > 0 && Number.isFinite(venta)) {
          return {
            compra: Number.isFinite(compra) && compra > 0 ? compra : 0,
            venta,
            source: 'Banco Nación (Oficial Venta)',
            updatedAt: new Date().toISOString()
          };
        }
      }
    }
  } catch (err) {
    console.warn('[USD BNA] Falló consulta directa a bna.com.ar, intentando respaldo DolarAPI:', err.message);
  }

  // 2. Respaldo automático: DolarAPI Oficial (replica cotización oficial BNA)
  const fallbackResp = await fetchWithTimeout('https://dolarapi.com/v1/dolares/oficial', 6500);
  if (!fallbackResp.ok) {
    throw new Error(`No se pudo obtener la cotización del Dólar Oficial Banco Nación (HTTP ${fallbackResp.status}).`);
  }
  const data = await fallbackResp.json();
  const venta = Number(data?.venta);
  const compra = Number(data?.compra) || 0;
  if (!venta || !Number.isFinite(venta) || venta <= 0) {
    throw new Error('La cotización recibida del Dólar Oficial no es válida.');
  }

  return {
    compra,
    venta,
    source: 'Banco Nación (Oficial Venta · vía DolarAPI)',
    updatedAt: data.fechaActualizacion || new Date().toISOString()
  };
}

async function fetchHistoricalBnaSellRate(dateStr) {
  const cleanDate = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const err = new Error('Formato de fecha inválido. Usá AAAA-MM-DD.');
    err.statusCode = 400;
    throw err;
  }

  const [year, month, day] = cleanDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    const err = new Error('La fecha ingresada no es válida.');
    err.statusCode = 400;
    throw err;
  }

  if (year < 2011) {
    const err = new Error('Solo hay cotizaciones históricas oficiales disponibles desde 2011 en adelante.');
    err.statusCode = 400;
    throw err;
  }

  const todayKey = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
  if (cleanDate >= todayKey) {
    const live = await fetchBnaOfficialSellRate();
    return {
      requestedDate: cleanDate,
      rateDate: todayKey,
      venta: live.venta,
      compra: live.compra,
      isExactDate: cleanDate === todayKey,
      source: live.source
    };
  }

  if (historicalUsdCache.has(cleanDate)) {
    return historicalUsdCache.get(cleanDate);
  }

  // Buscar la fecha exacta y, si fue fin de semana o feriado, retroceder hasta 10 días al último día hábil
  for (let offset = 0; offset <= 10; offset += 1) {
    const d = new Date(parsed.getTime() - offset * 86400000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const candidateKey = `${yyyy}-${mm}-${dd}`;

    try {
      const resp = await fetchWithTimeout(
        `https://api.argentinadatos.com/v1/cotizaciones/dolares/oficial/${yyyy}/${mm}/${dd}`,
        5500
      );
      if (resp.ok) {
        const json = await resp.json();
        const venta = Number(json?.venta);
        const compra = Number(json?.compra) || 0;
        if (venta > 0 && Number.isFinite(venta)) {
          const result = {
            requestedDate: cleanDate,
            rateDate: json.fecha || candidateKey,
            venta,
            compra,
            isExactDate: offset === 0,
            source: 'Dólar Oficial Venta Histórico (BNA)'
          };
          if (historicalUsdCache.size >= 500) {
            const firstKey = historicalUsdCache.keys().next().value;
            historicalUsdCache.delete(firstKey);
          }
          historicalUsdCache.set(cleanDate, result);
          return result;
        }
      }
    } catch (e) {
      // Si falla un intento puntual, seguir probando días previos o propagar si falla todo
    }
  }

  throw new Error(`No se encontró cotización oficial histórica para la fecha ${cleanDate}. Podés ingresar el tipo de cambio manualmente.`);
}

async function getUsdExchangeRate() {
  const row = await getQuery("SELECT value FROM settings WHERE key = 'usd_exchange_rate'");
  const rate = Number(row?.value);
  return rate > 0 ? rate : 1200;
}

async function recalculateOverheadSettings() {
  const items = await allQuery("SELECT monthly_cost FROM overhead_items");
  const totalOverhead = items.reduce((sum, i) => sum + (Number(i.monthly_cost) || 0), 0);

  const settingsRows = await allQuery("SELECT key, value FROM settings");
  const map = {};
  settingsRows.forEach(r => { map[r.key] = r.value; });

  const w = Number(map.workshop_workers_count) || 2;
  const dh = Number(map.workshop_daily_hours) || 8;
  const md = Number(map.workshop_monthly_days) || 21;
  const eff = Number(map.workshop_efficiency_percent) || 82;
  const prodHours = (w * dh * md * (eff / 100)) || 1;
  const hourlyRate = Math.round(totalOverhead / prodHours);

  await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_monthly_costs', ?)", [String(totalOverhead)]);
  await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('hourly_overhead_rate', ?)", [String(hourlyRate)]);

  return { totalOverhead, productiveHours: prodHours, hourlyOverheadRate: hourlyRate };
}

async function applyUsdRateToAssets(rate, source = 'Manual', updatedAt = new Date().toISOString()) {
  await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('usd_exchange_rate', ?)", [String(rate)]);
  await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('usd_rate_source', ?)", [String(source)]);
  await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('usd_rate_updated_at', ?)", [String(updatedAt)]);

  const usdAssets = await allQuery(
    "SELECT * FROM overhead_items WHERE category = 'amortizaciones' AND (currency_mode = 'USD' OR purchase_value_usd > 0)"
  );

  for (const asset of usdAssets) {
    const pvUsd = Number(asset.purchase_value_usd) || 0;
    const svUsd = Number(asset.salvage_value_usd) || 0;
    const months = Number(asset.amortization_months) > 0
      ? Number(asset.amortization_months)
      : (Number(asset.useful_years) > 0 ? Math.round(Number(asset.useful_years) * 12) : 0);

    if (pvUsd > 0 && months > 0) {
      const monthlyUsd = Math.max(0, pvUsd - svUsd) / months;
      const monthlyArs = Math.round(monthlyUsd * rate);
      const pvArs = Math.round(pvUsd * rate);
      const svArs = Math.round(svUsd * rate);

      await runQuery(
        `UPDATE overhead_items SET monthly_cost = ?, purchase_value = ?, salvage_value = ?, currency_mode = 'USD' WHERE id = ?`,
        [monthlyArs, pvArs, svArs, asset.id]
      );
    }
  }

  const recalc = await recalculateOverheadSettings();
  return {
    usdExchangeRate: rate,
    source,
    updatedAt,
    updatedAssetsCount: usdAssets.length,
    ...recalc
  };
}

async function syncBnaUsdRate() {
  const live = await fetchBnaOfficialSellRate();
  const applied = await applyUsdRateToAssets(live.venta, live.source, live.updatedAt);
  return {
    success: true,
    compra: live.compra,
    ...applied
  };
}

let bnaUsdSyncTimer = null;
function startBnaUsdAutoSync() {
  syncBnaUsdRate()
    .then((res) => {
      console.log(`  Dólar BNA Oficial Venta sincronizado: $${res.usdExchangeRate} (${res.source}, ${res.updatedAssetsCount} activo(s) actualizados)`);
    })
    .catch((err) => {
      console.warn('[USD BNA] No se pudo sincronizar al iniciar (se conserva último valor guardado):', err.message);
    });

  if (bnaUsdSyncTimer) clearInterval(bnaUsdSyncTimer);
  bnaUsdSyncTimer = setInterval(() => {
    syncBnaUsdRate()
      .then((res) => {
        console.log(`[USD BNA] Actualización periódica: $${res.usdExchangeRate} (${res.source})`);
      })
      .catch((err) => {
        console.warn('[USD BNA] Error en actualización periódica:', err.message);
      });
  }, BNA_USD_SYNC_INTERVAL_MS);
}

app.get('/api/overhead', async (req, res) => {
  try {
    const rawItems = await allQuery("SELECT * FROM overhead_items ORDER BY category ASC, id ASC");
    
    // Obtener parámetros de capacidad de taller y dólar de settings
    const settingsRows = await allQuery("SELECT key, value FROM settings");
    const settingsMap = {};
    settingsRows.forEach(r => { settingsMap[r.key] = r.value; });

    const workers = Number(settingsMap.workshop_workers_count) || 2;
    const dailyHours = Number(settingsMap.workshop_daily_hours) || 8;
    const monthlyDays = Number(settingsMap.workshop_monthly_days) || 21;
    const efficiency = Number(settingsMap.workshop_efficiency_percent) || 82;
    const hourlyRate = Number(settingsMap.hourly_workshop_rate) || 8500;
    const usdExchangeRate = Number(settingsMap.usd_exchange_rate) > 0 ? Number(settingsMap.usd_exchange_rate) : 1200;
    const usdRateSource = settingsMap.usd_rate_source || 'Banco Nación (Oficial Venta)';
    const usdRateUpdatedAt = settingsMap.usd_rate_updated_at || null;

    // Enriquecer ítems con datos de amortización en USD cuando corresponde
    const items = rawItems.map(item => {
      const isUsd = item.currency_mode === 'USD' || Number(item.purchase_value_usd) > 0;
      const months = Number(item.amortization_months) > 0
        ? Number(item.amortization_months)
        : (Number(item.useful_years) > 0 ? Math.round(Number(item.useful_years) * 12) : 0);
      const pvUsd = isUsd
        ? (Number(item.purchase_value_usd) || 0)
        : (Number(item.purchase_value) > 0 ? Math.round((Number(item.purchase_value) / usdExchangeRate) * 100) / 100 : 0);
      const svUsd = isUsd
        ? (Number(item.salvage_value_usd) || 0)
        : (Number(item.salvage_value) > 0 ? Math.round((Number(item.salvage_value) / usdExchangeRate) * 100) / 100 : 0);
      const monthlyUsd = item.category === 'amortizaciones'
        ? (months > 0 && pvUsd > 0
            ? Math.round((Math.max(0, pvUsd - svUsd) / months) * 100) / 100
            : Math.round(((Number(item.monthly_cost) || 0) / usdExchangeRate) * 100) / 100)
        : 0;

      return {
        ...item,
        currency_mode: isUsd ? 'USD' : (item.currency_mode || 'ARS'),
        amortization_months: months,
        purchase_value_usd: Number(item.purchase_value_usd) || 0,
        salvage_value_usd: Number(item.salvage_value_usd) || 0,
        purchase_date: item.purchase_date || null,
        purchase_price_ars: Number(item.purchase_price_ars) || 0,
        purchase_usd_rate: Number(item.purchase_usd_rate) || 0,
        effective_purchase_usd: pvUsd,
        effective_salvage_usd: svUsd,
        monthly_amortization_usd: monthlyUsd
      };
    });

    // Calcular costos totales y subtotales por categoría
    let totalMonthlyOverhead = 0;
    const byCategory = {
      alquiler: 0,
      servicios: 0,
      amortizaciones: 0,
      insumos_indirectos: 0,
      mantenimiento: 0,
      otros: 0
    };

    items.forEach(item => {
      const cost = Number(item.monthly_cost) || 0;
      totalMonthlyOverhead += cost;
      if (byCategory[item.category] !== undefined) {
        byCategory[item.category] += cost;
      } else {
        byCategory.otros += cost;
      }
    });

    // Resumen específico de Activos del Taller (USD + ARS)
    const assets = items.filter(i => i.category === 'amortizaciones');
    const assetsSummary = assets.reduce((acc, a) => {
      acc.count += 1;
      acc.totalPurchaseUsd += a.effective_purchase_usd || 0;
      acc.totalSalvageUsd += a.effective_salvage_usd || 0;
      acc.totalMonthlyAmortizationUsd += a.monthly_amortization_usd || 0;
      acc.totalMonthlyAmortizationArs += Number(a.monthly_cost) || 0;
      return acc;
    }, {
      count: 0,
      totalPurchaseUsd: 0,
      totalSalvageUsd: 0,
      totalDepreciableUsd: 0,
      totalMonthlyAmortizationUsd: 0,
      totalMonthlyAmortizationArs: 0
    });
    assetsSummary.totalPurchaseUsd = Math.round(assetsSummary.totalPurchaseUsd * 100) / 100;
    assetsSummary.totalSalvageUsd = Math.round(assetsSummary.totalSalvageUsd * 100) / 100;
    assetsSummary.totalDepreciableUsd = Math.round(Math.max(0, assetsSummary.totalPurchaseUsd - assetsSummary.totalSalvageUsd) * 100) / 100;
    assetsSummary.totalMonthlyAmortizationUsd = Math.round(assetsSummary.totalMonthlyAmortizationUsd * 100) / 100;

    // Cálculos de Capacidad Productiva y Tasa de Carga Fabril
    const grossMonthlyHours = workers * dailyHours * monthlyDays;
    const productiveMonthlyHours = Math.round((grossMonthlyHours * (efficiency / 100)) * 10) / 10;
    const hourlyOverheadRate = productiveMonthlyHours > 0 
      ? Math.round(totalMonthlyOverhead / productiveMonthlyHours) 
      : 0;
    
    const monthlyLaborBudget = productiveMonthlyHours * hourlyRate;
    const overheadPercentOnLabor = monthlyLaborBudget > 0
      ? Math.round((totalMonthlyOverhead / monthlyLaborBudget) * 1000) / 10
      : 0;

    res.json({
      items,
      assets,
      summary: {
        totalMonthlyOverhead,
        byCategory,
        usdExchangeRate,
        usdRateSource,
        usdRateUpdatedAt,
        assetsSummary,
        capacity: {
          workers,
          dailyHours,
          monthlyDays,
          efficiency,
          hourlyRate
        },
        grossMonthlyHours,
        productiveMonthlyHours,
        hourlyOverheadRate,
        overheadPercentOnLabor,
        monthlyLaborBudget
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/overhead', async (req, res) => {
  try {
    const {
      category,
      name,
      monthly_cost,
      purchase_value,
      useful_years,
      salvage_value,
      purchase_value_usd,
      salvage_value_usd,
      amortization_months,
      currency_mode,
      purchase_date,
      purchase_price_ars,
      purchase_usd_rate,
      notes
    } = req.body;

    let cost = Number(monthly_cost) || 0;
    let pv = Number(purchase_value) || 0;
    let sv = Number(salvage_value) || 0;
    let pvUsd = Number(purchase_value_usd) || 0;
    let svUsd = Number(salvage_value_usd) || 0;
    let months = Number(amortization_months) || 0;
    let uy = Number(useful_years) || 0;
    const cleanPurchaseDate = (purchase_date && /^\d{4}-\d{2}-\d{2}$/.test(String(purchase_date).trim()))
      ? String(purchase_date).trim()
      : null;
    const purchasePriceArs = Math.max(0, Number(purchase_price_ars) || 0);
    const purchaseUsdRate = Math.max(0, Number(purchase_usd_rate) || 0);

    // Si se cargó precio en pesos + cotización histórica de la fecha de compra, calcular USD automáticamente
    if (category === 'amortizaciones' && purchasePriceArs > 0 && purchaseUsdRate > 0) {
      pvUsd = Math.round((purchasePriceArs / purchaseUsdRate) * 100) / 100;
    }

    const isUsd = category === 'amortizaciones' && (currency_mode === 'USD' || pvUsd > 0);

    if (months > 0 && uy <= 0) {
      uy = Math.round((months / 12) * 100) / 100;
    } else if (uy > 0 && months <= 0) {
      months = Math.round(uy * 12);
    }

    if (category === 'amortizaciones' && isUsd && pvUsd > 0 && months > 0) {
      const rate = await getUsdExchangeRate();
      const monthlyUsd = Math.max(0, pvUsd - svUsd) / months;
      cost = Math.round(monthlyUsd * rate);
      pv = Math.round(pvUsd * rate);
      sv = Math.round(svUsd * rate);
    } else if (category === 'amortizaciones' && pv > 0 && months > 0) {
      cost = Math.round(Math.max(0, pv - sv) / months);
    }

    const result = await runQuery(
      `INSERT INTO overhead_items (category, name, monthly_cost, purchase_value, useful_years, salvage_value, notes, created_at, purchase_value_usd, salvage_value_usd, amortization_months, currency_mode, purchase_date, purchase_price_ars, purchase_usd_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?)`,
      [
        category || 'otros',
        name,
        cost,
        pv,
        uy,
        sv,
        notes || '',
        isUsd ? pvUsd : 0,
        isUsd ? svUsd : 0,
        months,
        isUsd ? 'USD' : 'ARS',
        cleanPurchaseDate,
        purchasePriceArs,
        purchaseUsdRate
      ]
    );

    await recalculateOverheadSettings();

    const created = await getQuery("SELECT * FROM overhead_items WHERE id = ?", [result.lastID]);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/overhead/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      category,
      name,
      monthly_cost,
      purchase_value,
      useful_years,
      salvage_value,
      purchase_value_usd,
      salvage_value_usd,
      amortization_months,
      currency_mode,
      purchase_date,
      purchase_price_ars,
      purchase_usd_rate,
      notes
    } = req.body;

    let cost = Number(monthly_cost) || 0;
    let pv = Number(purchase_value) || 0;
    let sv = Number(salvage_value) || 0;
    let pvUsd = Number(purchase_value_usd) || 0;
    let svUsd = Number(salvage_value_usd) || 0;
    let months = Number(amortization_months) || 0;
    let uy = Number(useful_years) || 0;
    const cleanPurchaseDate = (purchase_date && /^\d{4}-\d{2}-\d{2}$/.test(String(purchase_date).trim()))
      ? String(purchase_date).trim()
      : null;
    const purchasePriceArs = Math.max(0, Number(purchase_price_ars) || 0);
    const purchaseUsdRate = Math.max(0, Number(purchase_usd_rate) || 0);

    if (category === 'amortizaciones' && purchasePriceArs > 0 && purchaseUsdRate > 0) {
      pvUsd = Math.round((purchasePriceArs / purchaseUsdRate) * 100) / 100;
    }

    const isUsd = category === 'amortizaciones' && (currency_mode === 'USD' || pvUsd > 0);

    if (months > 0) {
      uy = Math.round((months / 12) * 100) / 100;
    } else if (uy > 0) {
      months = Math.round(uy * 12);
    }

    if (category === 'amortizaciones' && isUsd && pvUsd > 0 && months > 0) {
      const rate = await getUsdExchangeRate();
      const monthlyUsd = Math.max(0, pvUsd - svUsd) / months;
      cost = Math.round(monthlyUsd * rate);
      pv = Math.round(pvUsd * rate);
      sv = Math.round(svUsd * rate);
    } else if (category === 'amortizaciones' && pv > 0 && months > 0) {
      cost = Math.round(Math.max(0, pv - sv) / months);
    }

    await runQuery(
      `UPDATE overhead_items 
       SET category = ?, name = ?, monthly_cost = ?, purchase_value = ?, useful_years = ?, salvage_value = ?, notes = ?, purchase_value_usd = ?, salvage_value_usd = ?, amortization_months = ?, currency_mode = ?, purchase_date = ?, purchase_price_ars = ?, purchase_usd_rate = ?
       WHERE id = ?`,
      [
        category,
        name,
        cost,
        pv,
        uy,
        sv,
        notes || '',
        isUsd ? pvUsd : 0,
        isUsd ? svUsd : 0,
        months,
        isUsd ? 'USD' : 'ARS',
        cleanPurchaseDate,
        purchasePriceArs,
        purchaseUsdRate,
        id
      ]
    );

    await recalculateOverheadSettings();

    const updated = await getQuery("SELECT * FROM overhead_items WHERE id = ?", [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/overhead/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM overhead_items WHERE id = ?", [req.params.id]);
    await recalculateOverheadSettings();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sincronizar cotización del Dólar Oficial Banco Nación Venta en vivo y recalcular amortizaciones
app.post('/api/overhead/usd-rate/sync-bna', async (req, res) => {
  try {
    const result = await syncBnaUsdRate();
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err.message || 'No se pudo consultar el Dólar Oficial Banco Nación.' });
  }
});

// Consultar cotización histórica del Dólar Oficial Venta para una fecha de compra (YYYY-MM-DD)
app.get('/api/overhead/usd-rate/historical', async (req, res) => {
  try {
    const dateParam = req.query?.date;
    if (!dateParam) {
      return res.status(400).json({ error: 'Indicá una fecha de compra (parámetro date=AAAA-MM-DD).' });
    }
    const result = await fetchHistoricalBnaSellRate(dateParam);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 502).json({ error: err.message });
  }
});

// Actualizar cotización del dólar (USD) manualmente y recalcular automáticamente las amortizaciones en USD
app.post('/api/overhead/usd-rate', async (req, res) => {
  try {
    const rate = Number(req.body?.usd_exchange_rate);
    if (!rate || rate <= 0) {
      return res.status(400).json({ error: 'Ingresá una cotización de dólar válida mayor a 0' });
    }

    const applied = await applyUsdRateToAssets(rate, 'Manual');
    res.json({
      success: true,
      ...applied
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Actualizar parámetros de capacidad productiva de taller
app.post('/api/overhead/capacity', async (req, res) => {
  try {
    const { workers, daily_hours, monthly_days, efficiency_percent } = req.body;

    if (workers !== undefined) {
      await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('workshop_workers_count', ?)", [String(workers)]);
    }
    if (daily_hours !== undefined) {
      await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('workshop_daily_hours', ?)", [String(daily_hours)]);
    }
    if (monthly_days !== undefined) {
      await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('workshop_monthly_days', ?)", [String(monthly_days)]);
    }
    if (efficiency_percent !== undefined) {
      await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('workshop_efficiency_percent', ?)", [String(efficiency_percent)]);
    }

    // Recalcular y actualizar fixed_monthly_costs y hourly_overhead_rate
    const items = await allQuery("SELECT monthly_cost FROM overhead_items");
    const totalOverhead = items.reduce((sum, i) => sum + (Number(i.monthly_cost) || 0), 0);

    const w = Number(workers) || 2;
    const dh = Number(daily_hours) || 8;
    const md = Number(monthly_days) || 21;
    const eff = Number(efficiency_percent) || 82;
    const prodHours = (w * dh * md * (eff / 100)) || 1;
    const hourlyRate = Math.round(totalOverhead / prodHours);

    await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_monthly_costs', ?)", [String(totalOverhead)]);
    await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('hourly_overhead_rate', ?)", [String(hourlyRate)]);

    res.json({
      success: true,
      totalOverhead,
      productiveHours: prodHours,
      hourlyOverheadRate: hourlyRate
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sincronizar Carga Fabril calculada con Cotizador de Presupuestos
app.post('/api/overhead/sync-estimator', async (req, res) => {
  try {
    const items = await allQuery("SELECT monthly_cost FROM overhead_items");
    const totalOverhead = items.reduce((sum, i) => sum + (Number(i.monthly_cost) || 0), 0);

    const settingsRows = await allQuery("SELECT key, value FROM settings");
    const map = {};
    settingsRows.forEach(r => { map[r.key] = r.value; });

    const w = Number(map.workshop_workers_count) || 2;
    const dh = Number(map.workshop_daily_hours) || 8;
    const md = Number(map.workshop_monthly_days) || 21;
    const eff = Number(map.workshop_efficiency_percent) || 82;
    const prodHours = (w * dh * md * (eff / 100)) || 1;
    const hourlyRate = Math.round(totalOverhead / prodHours);

    await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_monthly_costs', ?)", [String(totalOverhead)]);
    await runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES ('hourly_overhead_rate', ?)", [String(hourlyRate)]);

    res.json({
      success: true,
      message: 'Carga fabril y costos fijos sincronizados exitosamente con el cotizador de presupuestos',
      totalOverhead,
      hourlyOverheadRate: hourlyRate
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ==========================================
// 6. POSICIÓN ECONÓMICA Y FINANCIERA (DASHBOARD)
// ==========================================
app.get('/api/financial-position', async (req, res) => {
  try {
    // 1. Resumen de Dinero Real en Caja / Finanzas
    const totalsByType = await allQuery(`
      SELECT 
        type,
        payment_method,
        SUM(amount) as total
      FROM transactions
      GROUP BY type, payment_method
    `);

    let totalIngresos = 0;
    let totalEgresos = 0;
    const balanceByMethod = {
      efectivo: 0,
      transferencia: 0,
      mercadopago: 0,
      cheque: 0,
      otro: 0
    };

    totalsByType.forEach(r => {
      const amt = Number(r.total) || 0;
      if (r.type === 'ingreso') {
        totalIngresos += amt;
        balanceByMethod[r.payment_method] = (balanceByMethod[r.payment_method] || 0) + amt;
      } else {
        totalEgresos += amt;
        balanceByMethod[r.payment_method] = (balanceByMethod[r.payment_method] || 0) - amt;
      }
    });

    const saldoTotalCaja = totalIngresos - totalEgresos;

    // 2. Cuentas a Cobrar (Saldos pendientes de pedidos activos o entregados impagos)
    const pendingOrders = await allQuery(`
      SELECT 
        COUNT(*) as count,
        SUM(balance_pending) as total_a_cobrar,
        SUM(total_price) as total_pedidos_activos
      FROM orders
      WHERE status NOT IN ('cancelado', 'presupuesto', 'no_aprobado') AND balance_pending > 0
    `);

    const totalCuentasACobrar = Number(pendingOrders[0]?.total_a_cobrar) || 0;

    // 3. Posición Económica (Ingresos Devengados vs Costos de Producción y Gastos Fijos)
    const settingsRows = await allQuery("SELECT key, value FROM settings");
    const settings = {};
    settingsRows.forEach(r => settings[r.key] = r.value);
    const fixedMonthlyCosts = Number(settings.fixed_monthly_costs) || 0;

    // Desglose de Gastos por Categoría
    const expensesByCategory = await allQuery(`
      SELECT category, SUM(amount) as total
      FROM transactions
      WHERE type = 'egreso'
      GROUP BY category
      ORDER BY total DESC
    `);

    // Ingresos y Egresos agrupados por Mes (Últimos 6 meses)
    const monthlyHistory = await allQuery(`
      SELECT 
        strftime('%Y-%m', date) as month,
        SUM(CASE WHEN type = 'ingreso' THEN amount ELSE 0 END) as ingresos,
        SUM(CASE WHEN type = 'egreso' THEN amount ELSE 0 END) as egresos
      FROM transactions
      GROUP BY month
      ORDER BY month ASC
    `);

    // Margen Bruto estimado sobre pedidos confirmados/entregados (unificado con Indicadores: solo pedidos con costo > 0 para %)
    const productionEconomics = await allQuery(`
      SELECT 
        SUM(total_price) as total_ventas,
        SUM(estimated_cost) as total_costo_directo,
        SUM(CASE WHEN estimated_cost > 0 THEN total_price ELSE 0 END) as ventas_con_costo,
        SUM(CASE WHEN estimated_cost > 0 THEN estimated_cost ELSE 0 END) as costos_con_costo
      FROM orders
      WHERE status NOT IN ('cancelado', 'presupuesto', 'no_aprobado')
    `);

    const ventasDevengadas = Number(productionEconomics[0]?.total_ventas) || 0;
    const costosDirectosDevengados = Number(productionEconomics[0]?.total_costo_directo) || 0;
    const ventasConCosto = Number(productionEconomics[0]?.ventas_con_costo) || 0;
    const costosConCosto = Number(productionEconomics[0]?.costos_con_costo) || 0;
    const margenBrutoDevengado = ventasDevengadas - costosDirectosDevengados;
    const margenBrutoPorcentaje = ventasConCosto > 0
      ? ((ventasConCosto - costosConCosto) / ventasConCosto) * 100
      : 0;

    // Punto de equilibrio mensual estimado: Costos Fijos / Margen de Contribución %
    const usaMargenReferencia = !(margenBrutoPorcentaje > 0);
    const contributionMargin = !usaMargenReferencia ? (margenBrutoPorcentaje / 100) : 0.40;
    const margenPuntoEquilibrioUsado = Math.round(contributionMargin * 1000) / 10;
    const breakEvenSales = contributionMargin > 0 ? (fixedMonthlyCosts / contributionMargin) : 0;

    // Rentabilidad Neta Real del Negocio (Total Ingresos reales - Total Egresos reales)
    const resultadoNetoOperativo = saldoTotalCaja;
    const rentabilidadSobreIngresos = totalIngresos > 0 ? ((saldoTotalCaja / totalIngresos) * 100) : 0;

    // Conteo de pedidos por estado para el pipeline
    const ordersByStatus = await allQuery(`
      SELECT status, COUNT(*) as count, SUM(total_price) as total_amount
      FROM orders
      GROUP BY status
    `);

    // 4. Indicadores Comerciales y Tasa de Presupuestos Aprobados (Win Rate)
    const allQuotes = await allQuery("SELECT * FROM quotes ORDER BY id DESC");
    const totalQuotes = allQuotes.length;
    const approvedQuotes = allQuotes.filter(q => q.status === 'aprobado');
    const rejectedQuotes = allQuotes.filter(q => q.status === 'no_aprobado' || q.status === 'rechazado');
    const pendingQuotes = allQuotes.filter(q => !['aprobado', 'no_aprobado', 'rechazado'].includes(q.status));

    const totalCotizado = allQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoAprobado = approvedQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoRechazado = rejectedQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoPendiente = pendingQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);

    const totalDecididos = approvedQuotes.length + rejectedQuotes.length;
    const tasaAprobacion = totalDecididos > 0 
      ? Math.round((approvedQuotes.length / totalDecididos) * 1000) / 10 
      : 0;
    const tasaAprobacionTotal = totalQuotes > 0 
      ? Math.round((approvedQuotes.length / totalQuotes) * 1000) / 10 
      : 0;

    // Desglose de motivos de no aprobación
    const motivosMap = {};
    rejectedQuotes.forEach(q => {
      const reason = q.rejection_reason || 'Sin especificar';
      if (!motivosMap[reason]) {
        motivosMap[reason] = { reason, count: 0, amount: 0 };
      }
      motivosMap[reason].count += 1;
      motivosMap[reason].amount += (Number(q.final_price) || 0);
    });
    const motivosRechazo = Object.values(motivosMap).sort((a, b) => b.count - a.count);

    const quotesStats = {
      totalQuotes,
      approvedCount: approvedQuotes.length,
      rejectedCount: rejectedQuotes.length,
      pendingCount: pendingQuotes.length,
      totalCotizado,
      montoAprobado,
      montoRechazado,
      montoPendiente,
      tasaAprobacion,
      tasaAprobacionTotal,
      motivosRechazo
    };

    res.json({
      financiera: {
        saldoTotalDisponible: saldoTotalCaja,
        totalIngresos,
        totalEgresos,
        saldoPorMedio: balanceByMethod,
        cuentasACobrar: totalCuentasACobrar,
        pedidosPendientesCobro: pendingOrders[0]?.count || 0,
        liquidezInmediata: (balanceByMethod.efectivo || 0) + (balanceByMethod.transferencia || 0) + (balanceByMethod.mercadopago || 0)
      },
      economica: {
        ventasTotalesDevengadas: ventasDevengadas,
        costosDirectosEstimados: costosDirectosDevengados,
        margenBrutoTotal: margenBrutoDevengado,
        margenBrutoPorcentaje: Math.round(margenBrutoPorcentaje * 10) / 10,
        gastosFijosMensualesEstimados: fixedMonthlyCosts,
        puntoDeEquilibrioMensual: Math.round(breakEvenSales),
        margenPuntoEquilibrioUsado,
        usaMargenReferencia,
        resultadoNetoCaja: resultadoNetoOperativo,
        rentabilidadSobreVentas: Math.round(rentabilidadSobreIngresos * 10) / 10,
        desgloseEgresos: expensesByCategory,
        historicoMensual: monthlyHistory
      },
      pipeline: {
        estados: ordersByStatus
      },
      comercial: quotesStats
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 6.1 INDICADORES DEL NEGOCIO (BI & ANALYTICS)
// ==========================================
app.get('/api/business-indicators', async (req, res) => {
  try {
    const nowParts = getLocalTimeParts(new Date(), BACKUP_TIMEZONE);
    const currentMonth = `${nowParts.year}-${nowParts.month}`;
    const todayKey = nowParts.dateKey;

    const requestedMonth = String(req.query.month || currentMonth).trim();
    const isAllTime = requestedMonth === 'all';
    const selectedMonth = isAllTime
      ? 'all'
      : (/^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : currentMonth);

    const [allOrdersRaw, allQuotesRaw, allTransactions, settingsRows, allMarketingSpends] = await Promise.all([
      allQuery("SELECT * FROM orders ORDER BY id DESC"),
      allQuery("SELECT * FROM quotes ORDER BY id DESC"),
      allQuery("SELECT * FROM transactions ORDER BY date DESC, id DESC"),
      allQuery("SELECT key, value FROM settings"),
      allQuery("SELECT * FROM marketing_spends ORDER BY month DESC, amount DESC")
    ]);

    const settings = {};
    settingsRows.forEach(r => { settings[r.key] = r.value; });

    const allOrders = allOrdersRaw.map(o => ({
      ...o,
      items: (() => { try { return o.items ? JSON.parse(o.items) : []; } catch { return []; } })()
    }));

    // Meses disponibles ordenados desc
    const monthSet = new Set([currentMonth]);
    const extractMonth = (d) => (typeof d === 'string' && /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : null);
    allOrders.forEach(o => { const m = extractMonth(o.order_date || o.created_at); if (m) monthSet.add(m); });
    allQuotesRaw.forEach(q => { const m = extractMonth(q.date || q.created_at); if (m) monthSet.add(m); });
    allTransactions.forEach(t => { const m = extractMonth(t.date || t.created_at); if (m) monthSet.add(m); });
    allMarketingSpends.forEach(ms => { const m = extractMonth(ms.month); if (m) monthSet.add(m); });
    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    const matchesPeriod = (dateStr) => {
      if (isAllTime) return true;
      return extractMonth(dateStr) === selectedMonth;
    };

    const APPROVED_ORDER_STATUSES = new Set([
      'confirmado', 'en_planos', 'materiales_listos', 'en_corte',
      'en_armado', 'listo_entrega', 'entregado'
    ]);
    const REJECTED_ORDER_STATUSES = new Set(['no_aprobado', 'cancelado']);

    // Detectar pedidos que nacieron de una cotización para no duplicar consultas
    const quoteNumberSet = new Set(allQuotesRaw.map(q => q.quote_number).filter(Boolean));
    const isOrderLinkedToQuote = (o) => {
      if (o.source_quote_id) return true;
      const notes = String(o.notes || '');
      const match = notes.match(/COT-\d{4}-\d+/);
      if (match && quoteNumberSet.has(match[0])) return true;
      return false;
    };

    const periodQuotes = allQuotesRaw.filter(q => matchesPeriod(q.date || q.created_at));
    const periodOrders = allOrders.filter(o => matchesPeriod(o.order_date || o.created_at));
    const periodTransactions = allTransactions.filter(t => matchesPeriod(t.date || t.created_at));
    const periodMarketingSpends = allMarketingSpends.filter(ms => matchesPeriod(ms.month));

    // 1. CONSULTAS Y ACEPTACIÓN POR CANAL DE CONTACTO (sin duplicar quote -> order)
    const channelMap = {};
    const ensureChannel = (rawCh) => {
      const ch = String(rawCh || '').trim() || 'sin_especificar';
      if (!channelMap[ch]) {
        channelMap[ch] = {
          channel: ch,
          consultas: 0,
          aceptados: 0,
          rechazados: 0,
          pendientes: 0,
          facturacionAprobada: 0,
          montoCotizadoTotal: 0
        };
      }
      return channelMap[ch];
    };

    let totalConsultas = 0;
    let totalAceptados = 0;
    let totalRechazados = 0;
    let totalPendientes = 0;
    let pipelineAbiertoMonto = 0;
    let pipelineAbiertoCantidad = 0;
    const motivosMap = {};

    const registerRejectionReason = (reasonRaw, amount) => {
      const reason = String(reasonRaw || '').trim() || 'Sin especificar';
      if (!motivosMap[reason]) motivosMap[reason] = { reason, count: 0, amount: 0 };
      motivosMap[reason].count += 1;
      motivosMap[reason].amount += Number(amount) || 0;
    };

    // Contar cotizaciones del período
    periodQuotes.forEach(q => {
      const entry = ensureChannel(q.contact_channel);
      const amt = Number(q.final_price) || 0;
      entry.consultas += 1;
      entry.montoCotizadoTotal += amt;
      totalConsultas += 1;

      if (q.status === 'aprobado') {
        entry.aceptados += 1;
        entry.facturacionAprobada += amt;
        totalAceptados += 1;
      } else if (q.status === 'no_aprobado' || q.status === 'rechazado') {
        entry.rechazados += 1;
        totalRechazados += 1;
        registerRejectionReason(q.rejection_reason, amt);
      } else {
        entry.pendientes += 1;
        totalPendientes += 1;
        pipelineAbiertoCantidad += 1;
        pipelineAbiertoMonto += amt;
      }
    });

    // Contar pedidos directos (que NO provienen de una cotización existente)
    periodOrders.forEach(o => {
      if (isOrderLinkedToQuote(o)) return;
      const entry = ensureChannel(o.contact_channel);
      const amt = Number(o.total_price) || 0;
      entry.consultas += 1;
      entry.montoCotizadoTotal += amt;
      totalConsultas += 1;

      if (APPROVED_ORDER_STATUSES.has(o.status)) {
        entry.aceptados += 1;
        entry.facturacionAprobada += amt;
        totalAceptados += 1;
      } else if (REJECTED_ORDER_STATUSES.has(o.status)) {
        entry.rechazados += 1;
        totalRechazados += 1;
        registerRejectionReason(o.rejection_reason, amt);
      } else {
        entry.pendientes += 1;
        totalPendientes += 1;
        pipelineAbiertoCantidad += 1;
        pipelineAbiertoMonto += amt;
      }
    });

    // Agregar inversión publicitaria del período por canal (asegurando visibilidad incluso si hubo 0 consultas)
    const spendByChannel = {};
    periodMarketingSpends.forEach(ms => {
      const ch = String(ms.channel || '').trim() || 'otro';
      const amt = Number(ms.amount) || 0;
      if (amt > 0) {
        spendByChannel[ch] = (spendByChannel[ch] || 0) + amt;
        ensureChannel(ch);
      }
    });

    const channelStats = Object.values(channelMap)
      .map(c => {
        const decididos = c.aceptados + c.rechazados;
        const inversionPublicidad = Math.round(spendByChannel[c.channel] || 0);
        const cpl = inversionPublicidad > 0 && c.consultas > 0
          ? Math.round(inversionPublicidad / c.consultas)
          : null;
        const cac = inversionPublicidad > 0 && c.aceptados > 0
          ? Math.round(inversionPublicidad / c.aceptados)
          : null;
        const roas = inversionPublicidad > 0
          ? Math.round((c.facturacionAprobada / inversionPublicidad) * 100) / 100
          : null;
        const roiPct = inversionPublicidad > 0
          ? Math.round(((c.facturacionAprobada - inversionPublicidad) / inversionPublicidad) * 1000) / 10
          : null;

        return {
          ...c,
          facturacionAprobada: Math.round(c.facturacionAprobada),
          tasaAceptacion: c.consultas > 0 ? Math.round((c.aceptados / c.consultas) * 1000) / 10 : 0,
          tasaSobreDecididos: decididos > 0 ? Math.round((c.aceptados / decididos) * 1000) / 10 : null,
          ticketPromedio: c.aceptados > 0 ? Math.round(c.facturacionAprobada / c.aceptados) : 0,
          inversionPublicidad,
          cpl,
          cac,
          roas,
          roiPct
        };
      })
      .sort((a, b) => (b.consultas - a.consultas) || (b.inversionPublicidad - a.inversionPublicidad) || (b.facturacionAprobada - a.facturacionAprobada));

    const totalDecididosGlobal = totalAceptados + totalRechazados;
    const tasaAceptacionGlobal = totalConsultas > 0
      ? Math.round((totalAceptados / totalConsultas) * 1000) / 10
      : 0;
    const tasaSobreDecididosGlobal = totalDecididosGlobal > 0
      ? Math.round((totalAceptados / totalDecididosGlobal) * 1000) / 10
      : 0;

    // 2. PRODUCTOS MÁS VENDIDOS & MONTO MEDIO DE COMPRA (TICKET PROMEDIO)
    const approvedOrdersPeriod = periodOrders.filter(o => APPROVED_ORDER_STATUSES.has(o.status));
    const approvedOrdersAllTime = allOrders.filter(o => APPROVED_ORDER_STATUSES.has(o.status));

    const computeTicketMetrics = (ordersList) => {
      const prices = ordersList.map(o => Number(o.total_price) || 0).filter(v => v > 0).sort((a, b) => a - b);
      const totalFacturado = prices.reduce((s, v) => s + v, 0);
      const count = prices.length;
      const avg = count > 0 ? Math.round(totalFacturado / count) : 0;
      const median = count > 0
        ? (count % 2 === 1 ? Math.round(prices[Math.floor(count / 2)]) : Math.round((prices[count / 2 - 1] + prices[count / 2]) / 2))
        : 0;
      return {
        cantidadPedidosAprobados: ordersList.length,
        facturacionTotalPedidos: Math.round(totalFacturado),
        ticketPromedio: avg,
        ticketMediano: median,
        ticketMinimo: count > 0 ? Math.round(prices[0]) : 0,
        ticketMaximo: count > 0 ? Math.round(prices[count - 1]) : 0
      };
    };

    const ticketPeriod = computeTicketMetrics(approvedOrdersPeriod);
    const ticketAllTime = computeTicketMetrics(approvedOrdersAllTime);

    const productsMap = {};
    approvedOrdersPeriod.forEach(o => {
      const orderTotal = Number(o.total_price) || 0;
      const orderCost = Number(o.estimated_cost) || 0;
      const items = Array.isArray(o.items) && o.items.length > 0
        ? o.items
        : [{ name: o.title || 'Trabajo a medida', qty: 1 }];
      const totalQtyInOrder = items.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;

      items.forEach(it => {
        const displayName = String(it.name || o.title || 'Trabajo a medida').trim();
        const key = displayName.toLowerCase().replace(/\s+/g, ' ');
        const qty = Number(it.qty) || 1;
        const share = qty / totalQtyInOrder;

        if (!productsMap[key]) {
          productsMap[key] = {
            name: displayName,
            unidades: 0,
            pedidos: 0,
            facturacionTotal: 0,
            costoTotal: 0
          };
        }
        productsMap[key].unidades += qty;
        productsMap[key].pedidos += 1;
        productsMap[key].facturacionTotal += orderTotal * share;
        productsMap[key].costoTotal += orderCost * share;
      });
    });

    const topProducts = Object.values(productsMap)
      .map(p => ({
        name: p.name,
        unidades: Math.round(p.unidades * 10) / 10,
        pedidos: p.pedidos,
        facturacionTotal: Math.round(p.facturacionTotal),
        precioPromedio: p.unidades > 0 ? Math.round(p.facturacionTotal / p.unidades) : 0,
        margenPromedioPorcentaje: p.facturacionTotal > 0 && p.costoTotal > 0
          ? Math.round(((p.facturacionTotal - p.costoTotal) / p.facturacionTotal) * 1000) / 10
          : null
      }))
      .sort((a, b) => (b.unidades - a.unidades) || (b.facturacionTotal - a.facturacionTotal))
      .slice(0, 12);

    // 3. GASTOS E INGRESOS DEL MES (CAJA REAL) + COMPARATIVA MES ANTERIOR
    const summarizeTx = (txList) => {
      let ingresos = 0;
      let egresos = 0;
      let ingresosOperativos = 0;
      let egresosOperativos = 0;
      const egresosCatMap = {};
      const ingresosMedioMap = {};

      txList.forEach(t => {
        const amt = Number(t.amount) || 0;
        const isAdj = t.category === 'ajuste_saldo';
        if (t.type === 'ingreso') {
          ingresos += amt;
          if (!isAdj) ingresosOperativos += amt;
          const pm = t.payment_method || 'otro';
          ingresosMedioMap[pm] = (ingresosMedioMap[pm] || 0) + amt;
        } else {
          egresos += amt;
          if (!isAdj) egresosOperativos += amt;
          const cat = t.category || 'otros_gastos';
          egresosCatMap[cat] = (egresosCatMap[cat] || 0) + amt;
        }
      });

      const egresosPorCategoria = Object.entries(egresosCatMap)
        .map(([category, total]) => ({
          category,
          total: Math.round(total),
          porcentaje: egresos > 0 ? Math.round((total / egresos) * 1000) / 10 : 0
        }))
        .sort((a, b) => b.total - a.total);

      const ingresosPorMedio = Object.entries(ingresosMedioMap)
        .map(([method, total]) => ({
          method,
          total: Math.round(total),
          porcentaje: ingresos > 0 ? Math.round((total / ingresos) * 1000) / 10 : 0
        }))
        .sort((a, b) => b.total - a.total);

      return {
        ingresos: Math.round(ingresos),
        egresos: Math.round(egresos),
        resultadoNeto: Math.round(ingresos - egresos),
        ingresosOperativos: Math.round(ingresosOperativos),
        egresosOperativos: Math.round(egresosOperativos),
        egresosPorCategoria,
        ingresosPorMedio
      };
    };

    const cashflowPeriod = summarizeTx(periodTransactions);

    // Mes anterior (solo si hay mes específico seleccionado)
    let prevMonthSummary = null;
    if (!isAllTime) {
      const [yStr, mStr] = selectedMonth.split('-');
      const prevDate = new Date(Number(yStr), Number(mStr) - 2, 1);
      const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      const prevTx = allTransactions.filter(t => extractMonth(t.date || t.created_at) === prevMonthKey);
      const prevData = summarizeTx(prevTx);
      const pctDelta = (curr, prev) => (prev > 0 ? Math.round(((curr - prev) / prev) * 1000) / 10 : null);
      prevMonthSummary = {
        month: prevMonthKey,
        ingresos: prevData.ingresos,
        egresos: prevData.egresos,
        resultadoNeto: prevData.resultadoNeto,
        variacionIngresosPct: pctDelta(cashflowPeriod.ingresos, prevData.ingresos),
        variacionEgresosPct: pctDelta(cashflowPeriod.egresos, prevData.egresos)
      };
    }

    // Tendencia últimos 6 meses (terminando en selectedMonth o currentMonth)
    const anchorMonth = isAllTime ? currentMonth : selectedMonth;
    const [ay, am] = anchorMonth.split('-').map(Number);
    const trendMonths = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(ay, am - 1 - i, 1);
      trendMonths.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const tendenciaMensual = trendMonths.map(mk => {
      const mTx = allTransactions.filter(t => extractMonth(t.date || t.created_at) === mk);
      const mIng = mTx.filter(t => t.type === 'ingreso').reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const mEgr = mTx.filter(t => t.type === 'egreso').reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const mOrd = allOrders.filter(o => extractMonth(o.order_date || o.created_at) === mk && APPROVED_ORDER_STATUSES.has(o.status));
      const mQuotes = allQuotesRaw.filter(q => extractMonth(q.date || q.created_at) === mk);
      const mDirect = allOrders.filter(o => extractMonth(o.order_date || o.created_at) === mk && !isOrderLinkedToQuote(o));
      return {
        month: mk,
        ingresos: Math.round(mIng),
        egresos: Math.round(mEgr),
        neto: Math.round(mIng - mEgr),
        pedidosAprobados: mOrd.length,
        consultas: mQuotes.length + mDirect.length
      };
    });

    // 4. INDICADORES COMPLEMENTARIOS DE TALLER
    // 4a. Cumplimiento de fechas de entrega & plazo promedio de fabricación
    const deliveredOrders = (isAllTime ? allOrders : periodOrders).filter(o => o.status === 'entregado');
    let entregasATiempo = 0;
    let entregasConDemora = 0;
    let sumProdDays = 0;
    let countProdDays = 0;

    deliveredOrders.forEach(o => {
      const done = (o.completion_date || '').slice(0, 10);
      const promised = (o.delivery_date_promised || '').slice(0, 10);
      const started = (o.order_date || o.created_at || '').slice(0, 10);
      if (done && promised) {
        if (done <= promised) entregasATiempo += 1;
        else entregasConDemora += 1;
      }
      if (done && started) {
        const diff = Math.round((new Date(`${done}T00:00:00Z`) - new Date(`${started}T00:00:00Z`)) / 86400000);
        if (diff >= 0 && diff <= 365) {
          sumProdDays += diff;
          countProdDays += 1;
        }
      }
    });

    const entregasEvaluadas = entregasATiempo + entregasConDemora;
    const tasaCumplimientoEntregas = entregasEvaluadas > 0
      ? Math.round((entregasATiempo / entregasEvaluadas) * 1000) / 10
      : null;
    const diasPromedioProduccion = countProdDays > 0
      ? Math.round((sumProdDays / countProdDays) * 10) / 10
      : null;

    const pedidosAtrasadosActuales = allOrders.filter(o => {
      if (['entregado', 'cancelado', 'no_aprobado', 'presupuesto'].includes(o.status)) return false;
      const promised = (o.delivery_date_promised || '').slice(0, 10);
      return promised && promised < todayKey;
    }).length;

    // 4b. Fidelización / Clientes Recurrentes (histórico sobre pedidos aprobados)
    const clientMap = {};
    approvedOrdersAllTime.forEach(o => {
      const digits = String(o.client_phone || '').replace(/\D/g, '');
      const cleanName = String(o.client_name || '').trim().toLowerCase();
      const key = digits.length >= 7 ? `tel:${digits.slice(-8)}` : `name:${cleanName || o.id}`;
      if (!clientMap[key]) {
        clientMap[key] = {
          name: o.client_name || 'Cliente',
          phone: o.client_phone || '',
          pedidos: 0,
          facturacion: 0
        };
      }
      clientMap[key].pedidos += 1;
      clientMap[key].facturacion += Number(o.total_price) || 0;
    });
    const allClients = Object.values(clientMap);
    const clientesRecurrentes = allClients.filter(c => c.pedidos > 1).length;
    const tasaRecurrencia = allClients.length > 0
      ? Math.round((clientesRecurrentes / allClients.length) * 1000) / 10
      : 0;
    const topClientes = [...allClients]
      .sort((a, b) => b.facturacion - a.facturacion)
      .slice(0, 5)
      .map(c => ({ ...c, facturacion: Math.round(c.facturacion) }));

    // 4c. Margen bruto promedio del período & cobertura del Punto de Equilibrio mensual
    const totalVentasConCosto = approvedOrdersPeriod
      .filter(o => Number(o.estimated_cost) > 0 && Number(o.total_price) > 0)
      .reduce((acc, o) => {
        acc.ventas += Number(o.total_price) || 0;
        acc.costos += Number(o.estimated_cost) || 0;
        return acc;
      }, { ventas: 0, costos: 0 });
    const margenBrutoRealPct = totalVentasConCosto.ventas > 0
      ? Math.round(((totalVentasConCosto.ventas - totalVentasConCosto.costos) / totalVentasConCosto.ventas) * 1000) / 10
      : null;

    const fixedMonthlyCosts = Number(settings.fixed_monthly_costs) || 0;
    const contribMarginRatio = (margenBrutoRealPct && margenBrutoRealPct > 0) ? (margenBrutoRealPct / 100) : 0.40;
    const puntoEquilibrioMensual = fixedMonthlyCosts > 0 ? Math.round(fixedMonthlyCosts / contribMarginRatio) : 0;
    const coberturaEquilibrioPct = (!isAllTime && puntoEquilibrioMensual > 0)
      ? Math.round((ticketPeriod.facturacionTotalPedidos / puntoEquilibrioMensual) * 1000) / 10
      : null;

    const motivosRechazo = Object.values(motivosMap)
      .map(m => ({ ...m, amount: Math.round(m.amount) }))
      .sort((a, b) => b.count - a.count);

    // 5. RESUMEN MARKETING: INVERSIÓN PUBLICITARIA, CPL, CAC Y ROAS
    const totalInversionPublicidad = Math.round(
      periodMarketingSpends.reduce((s, ms) => s + (Number(ms.amount) || 0), 0)
    );
    const paidChannels = channelStats.filter(c => c.inversionPublicidad > 0);
    const consultasPauta = paidChannels.reduce((s, c) => s + c.consultas, 0);
    const aceptadosPauta = paidChannels.reduce((s, c) => s + c.aceptados, 0);
    const facturacionPauta = Math.round(paidChannels.reduce((s, c) => s + c.facturacionAprobada, 0));

    const cplPauta = totalInversionPublicidad > 0 && consultasPauta > 0
      ? Math.round(totalInversionPublicidad / consultasPauta)
      : null;
    const cacPauta = totalInversionPublicidad > 0 && aceptadosPauta > 0
      ? Math.round(totalInversionPublicidad / aceptadosPauta)
      : null;
    const roasPauta = totalInversionPublicidad > 0
      ? Math.round((facturacionPauta / totalInversionPublicidad) * 100) / 100
      : null;
    const cacGlobal = totalInversionPublicidad > 0 && totalAceptados > 0
      ? Math.round(totalInversionPublicidad / totalAceptados)
      : null;
    const roasGlobal = totalInversionPublicidad > 0
      ? Math.round((ticketPeriod.facturacionTotalPedidos / totalInversionPublicidad) * 100) / 100
      : null;
    const cacBaseForRatio = cacPauta || cacGlobal;
    const relacionTicketCac = cacBaseForRatio && ticketPeriod.ticketPromedio > 0
      ? Math.round((ticketPeriod.ticketPromedio / cacBaseForRatio) * 10) / 10
      : null;

    res.json({
      period: {
        selectedMonth,
        currentMonth,
        isAllTime,
        availableMonths
      },
      resumenComercial: {
        totalConsultas,
        totalAceptados,
        totalRechazados,
        totalPendientes,
        tasaAceptacionGlobal,
        tasaSobreDecididosGlobal,
        pipelineAbiertoCantidad,
        pipelineAbiertoMonto: Math.round(pipelineAbiertoMonto),
        motivosRechazo
      },
      canales: channelStats,
      marketing: {
        totalInversion: totalInversionPublicidad,
        canalesConPauta: paidChannels.length,
        consultasPauta,
        aceptadosPauta,
        facturacionPauta,
        cplPauta,
        cacPauta,
        roasPauta,
        cacGlobal,
        roasGlobal,
        relacionTicketCac,
        spends: periodMarketingSpends
      },
      productosMasVendidos: topProducts,
      ticket: {
        ...ticketPeriod,
        ticketPromedioHistorico: ticketAllTime.ticketPromedio,
        cantidadPedidosHistorico: ticketAllTime.cantidadPedidosAprobados
      },
      caja: {
        ...cashflowPeriod,
        mesAnterior: prevMonthSummary,
        tendenciaMensual
      },
      operacion: {
        entregadosCount: deliveredOrders.length,
        entregasATiempo,
        entregasConDemora,
        tasaCumplimientoEntregas,
        diasPromedioProduccion,
        pedidosAtrasadosActuales,
        margenBrutoRealPct,
        fixedMonthlyCosts: Math.round(fixedMonthlyCosts),
        puntoEquilibrioMensual,
        coberturaEquilibrioPct
      },
      clientes: {
        clientesUnicos: allClients.length,
        clientesRecurrentes,
        tasaRecurrencia,
        topClientes
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CRUD de Inversión Publicitaria por Canal y Mes (para cálculo de CAC y ROAS)
app.get('/api/marketing-spends', async (req, res) => {
  try {
    const month = String(req.query.month || '').trim();
    const rows = month && /^\d{4}-\d{2}$/.test(month)
      ? await allQuery("SELECT * FROM marketing_spends WHERE month = ? ORDER BY amount DESC", [month])
      : await allQuery("SELECT * FROM marketing_spends ORDER BY month DESC, amount DESC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/marketing-spends', async (req, res) => {
  try {
    const month = String(req.body?.month || '').trim();
    const channel = String(req.body?.channel || '').trim();
    const amount = Number(req.body?.amount);
    const notes = String(req.body?.notes || '').trim();

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: 'Mes inválido. Usá el formato AAAA-MM.' });
    }
    if (!channel) {
      return res.status(400).json({ error: 'Seleccioná un canal de publicidad.' });
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'Ingresá un monto de inversión válido.' });
    }

    await runQuery(
      `INSERT INTO marketing_spends (month, channel, amount, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(month, channel) DO UPDATE SET
         amount = excluded.amount,
         notes = excluded.notes,
         updated_at = datetime('now')`,
      [month, channel, amount, notes]
    );

    const saved = await getQuery(
      "SELECT * FROM marketing_spends WHERE month = ? AND channel = ?",
      [month, channel]
    );
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/marketing-spends/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM marketing_spends WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 7. COTIZADOR Y PRESUPUESTOS (QUOTES)
// ==========================================
app.get('/api/quotes', async (req, res) => {
  try {
    const quotes = await allQuery("SELECT * FROM quotes ORDER BY id DESC");
    const parsed = quotes.map(q => ({
      ...q,
      details: safeJsonParse(q.details, {})
    }));
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Estadísticas de presupuestos (Win Rate, montos, motivos de rechazo)
app.get('/api/quotes/stats', async (req, res) => {
  try {
    const allQuotes = await allQuery("SELECT * FROM quotes ORDER BY id DESC");
    const totalQuotes = allQuotes.length;
    const approvedQuotes = allQuotes.filter(q => q.status === 'aprobado');
    const rejectedQuotes = allQuotes.filter(q => q.status === 'no_aprobado' || q.status === 'rechazado');
    const pendingQuotes = allQuotes.filter(q => !['aprobado', 'no_aprobado', 'rechazado'].includes(q.status));

    const totalCotizado = allQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoAprobado = approvedQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoRechazado = rejectedQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);
    const montoPendiente = pendingQuotes.reduce((sum, q) => sum + (Number(q.final_price) || 0), 0);

    const totalDecididos = approvedQuotes.length + rejectedQuotes.length;
    const tasaAprobacion = totalDecididos > 0 
      ? Math.round((approvedQuotes.length / totalDecididos) * 1000) / 10 
      : 0;
    const tasaAprobacionTotal = totalQuotes > 0 
      ? Math.round((approvedQuotes.length / totalQuotes) * 1000) / 10 
      : 0;

    const motivosMap = {};
    rejectedQuotes.forEach(q => {
      const reason = q.rejection_reason || 'Sin especificar';
      if (!motivosMap[reason]) {
        motivosMap[reason] = { reason, count: 0, amount: 0 };
      }
      motivosMap[reason].count += 1;
      motivosMap[reason].amount += (Number(q.final_price) || 0);
    });
    const motivosRechazo = Object.values(motivosMap).sort((a, b) => b.count - a.count);

    res.json({
      totalQuotes,
      approvedCount: approvedQuotes.length,
      rejectedCount: rejectedQuotes.length,
      pendingCount: pendingQuotes.length,
      totalCotizado,
      montoAprobado,
      montoRechazado,
      montoPendiente,
      tasaAprobacion,
      tasaAprobacionTotal,
      motivosRechazo
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/quotes', async (req, res) => {
  try {
    const {
      quote_number,
      client_name,
      client_phone,
      client_address,
      project_title,
      date,
      valid_until,
      materials_cost,
      hardware_cost,
      labor_cost,
      overhead_cost,
      total_cost,
      markup_percent,
      subtotal,
      discount_amount,
      final_price,
      status,
      details,
      notes,
      rejection_reason,
      contact_channel,
      client_id
    } = req.body;

    const todayArQuote = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    const quoteShortYear = todayArQuote.slice(2, 4);
    const finalNumber = (quote_number && String(quote_number).trim())
      ? String(quote_number).trim().toUpperCase()
      : await getNextSequentialDocNumber('quotes', 'quote_number', `PRE-${quoteShortYear}-`);
    const finalStatus = status || 'enviado';
    let rejectedAt = null;
    let approvedAt = null;

    if (finalStatus === 'no_aprobado' || finalStatus === 'rechazado') {
      rejectedAt = new Date().toISOString().slice(0, 10);
    } else if (finalStatus === 'aprobado') {
      approvedAt = new Date().toISOString().slice(0, 10);
    }

    const resolvedClientId = await findOrCreateClient({
      client_id,
      client_name,
      client_phone,
      client_address,
      contact_channel
    });

    const result = await runQuery(
      `INSERT INTO quotes (quote_number, client_name, client_phone, client_address, project_title, date, valid_until, materials_cost, hardware_cost, labor_cost, overhead_cost, total_cost, markup_percent, subtotal, discount_amount, final_price, status, details, notes, rejection_reason, rejected_at, approved_at, contact_channel, client_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        finalNumber,
        client_name,
        client_phone,
        client_address,
        project_title,
        date || new Date().toISOString().slice(0, 10),
        valid_until || '',
        Number(materials_cost) || 0,
        Number(hardware_cost) || 0,
        Number(labor_cost) || 0,
        Number(overhead_cost) || 0,
        Number(total_cost) || 0,
        markup_percent !== undefined && markup_percent !== '' ? Number(markup_percent) : 40,
        Number(subtotal) || 0,
        Number(discount_amount) || 0,
        Number(final_price) || 0,
        finalStatus,
        JSON.stringify(details || {}),
        notes || '',
        rejection_reason || null,
        rejectedAt,
        approvedAt,
        String(contact_channel || '').trim(),
        resolvedClientId
      ]
    );

    const created = await getQuery("SELECT * FROM quotes WHERE id = ?", [result.lastID]);
    res.status(201).json({
      ...created,
      details: JSON.parse(created.details || '{}')
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Modificar presupuesto existente
app.put('/api/quotes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM quotes WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado' });

    const {
      client_name,
      client_phone,
      client_address,
      project_title,
      date,
      valid_until,
      materials_cost,
      hardware_cost,
      labor_cost,
      overhead_cost,
      total_cost,
      markup_percent,
      subtotal,
      discount_amount,
      final_price,
      status,
      details,
      notes,
      rejection_reason,
      contact_channel,
      client_id
    } = req.body;

    const nextStatus = status ?? existing.status;
    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    let nextApprovedAt = existing.approved_at || null;
    let nextRejectedAt = existing.rejected_at || null;
    if (nextStatus === 'aprobado' && !nextApprovedAt) nextApprovedAt = todayAr;
    if ((nextStatus === 'no_aprobado' || nextStatus === 'rechazado') && !nextRejectedAt) nextRejectedAt = todayAr;

    const resolvedClientId = await findOrCreateClient({
      client_id: client_id !== undefined ? client_id : existing.client_id,
      client_name: client_name ?? existing.client_name,
      client_phone: client_phone ?? existing.client_phone,
      client_address: client_address ?? existing.client_address,
      contact_channel: contact_channel !== undefined ? contact_channel : existing.contact_channel
    });

    await runQuery(
      `UPDATE quotes 
       SET client_name=?, client_phone=?, client_address=?, project_title=?, date=?, valid_until=?, materials_cost=?, hardware_cost=?, labor_cost=?, overhead_cost=?, total_cost=?, markup_percent=?, subtotal=?, discount_amount=?, final_price=?, status=?, details=?, notes=?, rejection_reason=?, contact_channel=?, client_id=?, approved_at=?, rejected_at=?
       WHERE id = ?`,
      [
        client_name ?? existing.client_name,
        client_phone ?? existing.client_phone,
        client_address ?? existing.client_address,
        project_title ?? existing.project_title,
        date ?? existing.date,
        valid_until ?? existing.valid_until,
        materials_cost !== undefined ? (Number(materials_cost) || 0) : existing.materials_cost,
        hardware_cost !== undefined ? (Number(hardware_cost) || 0) : existing.hardware_cost,
        labor_cost !== undefined ? (Number(labor_cost) || 0) : existing.labor_cost,
        overhead_cost !== undefined ? (Number(overhead_cost) || 0) : existing.overhead_cost,
        total_cost !== undefined ? (Number(total_cost) || 0) : existing.total_cost,
        markup_percent !== undefined && markup_percent !== '' ? Number(markup_percent) : (existing.markup_percent ?? 40),
        subtotal !== undefined ? (Number(subtotal) || 0) : existing.subtotal,
        discount_amount !== undefined ? (Number(discount_amount) || 0) : existing.discount_amount,
        final_price !== undefined ? (Number(final_price) || 0) : existing.final_price,
        nextStatus,
        details !== undefined ? JSON.stringify(details || {}) : (existing.details || '{}'),
        notes !== undefined ? (notes || '') : (existing.notes || ''),
        rejection_reason !== undefined ? (rejection_reason || null) : existing.rejection_reason,
        contact_channel !== undefined ? String(contact_channel || '').trim() : (existing.contact_channel || ''),
        resolvedClientId,
        nextApprovedAt,
        nextRejectedAt,
        id
      ]
    );

    const updated = await getQuery("SELECT * FROM quotes WHERE id = ?", [id]);
    res.json({
      ...updated,
      details: JSON.parse(updated.details || '{}')
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Actualizar estado de presupuesto (Aprobado, No Aprobado con motivo, etc.)
app.patch('/api/quotes/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await getQuery("SELECT * FROM quotes WHERE id = ?", [id]);
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado' });

    const { status, rejection_reason, notes } = req.body;
    let extraSql = '';
    const params = [status];

    if (status === 'no_aprobado' || status === 'rechazado') {
      extraSql = ", rejected_at = datetime('now'), rejection_reason = ?";
      params.push(rejection_reason || 'Sin especificar');
    } else if (status === 'aprobado') {
      extraSql = ", approved_at = datetime('now'), rejection_reason = NULL";
    }
    if (notes !== undefined) {
      extraSql += ", notes = ?";
      params.push(String(notes || ''));
    }
    params.push(id);

    await runQuery(`UPDATE quotes SET status = ? ${extraSql} WHERE id = ?`, params);

    const updated = await getQuery("SELECT * FROM quotes WHERE id = ?", [id]);
    res.json({
      ...updated,
      details: JSON.parse(updated.details || '{}')
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Eliminar presupuesto
app.delete('/api/quotes/:id', async (req, res) => {
  try {
    await runQuery("DELETE FROM quotes WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Convertir presupuesto aprobado directamente en pedido de producción (atómico + ingreso de seña en Caja)
app.post('/api/quotes/:id/convert-to-order', async (req, res) => {
  try {
    const { id } = req.params;
    const quote = await getQuery("SELECT * FROM quotes WHERE id = ?", [id]);
    if (!quote) return res.status(404).json({ error: 'Presupuesto no encontrado' });

    // Prevenir duplicados por doble clic o re-aprobación
    const existingOrder = await getQuery("SELECT id, order_number FROM orders WHERE source_quote_id = ?", [quote.id]);
    if (existingOrder || quote.status === 'aprobado') {
      return res.status(409).json({
        error: existingOrder
          ? `Este presupuesto ya fue convertido en el pedido ${existingOrder.order_number}.`
          : 'Este presupuesto ya figura como aprobado.'
      });
    }

    const todayAr = getLocalTimeParts(new Date(), BACKUP_TIMEZONE).dateKey;
    const orderNumber = await getNextSequentialDocNumber('orders', 'order_number', `TK-${todayAr.slice(2, 4)}-`);
    const details = quote.details ? JSON.parse(quote.details) : {};
    const totalPrice = Number(quote.final_price) || 0;
    const depositPaid = req.body?.deposit_paid !== undefined && req.body?.deposit_paid !== ''
      ? Math.max(0, Math.round(Number(req.body.deposit_paid) || 0))
      : Math.round(totalPrice * 0.5);
    const balancePending = Math.max(0, Math.round(totalPrice - depositPaid));

    const validPayMethods = new Set(['efectivo', 'transferencia', 'mercadopago', 'cheque', 'otro']);
    const depositMethod = validPayMethods.has(req.body?.deposit_payment_method)
      ? req.body.deposit_payment_method
      : 'transferencia';
    const deliveryPromised = req.body?.delivery_date_promised || new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10);
    const priority = ['normal', 'alta', 'urgente'].includes(req.body?.priority) ? req.body.priority : 'normal';
    const installRequired = req.body?.installation_required !== undefined
      ? (req.body.installation_required ? 1 : 0)
      : (Number(details.installHours) > 0 ? 1 : 0);

    const resolvedClientId = await findOrCreateClient({
      client_id: quote.client_id,
      client_name: quote.client_name,
      client_phone: quote.client_phone,
      client_address: quote.client_address,
      contact_channel: quote.contact_channel
    });

    const orderResult = await withTransaction(async () => {
      await runQuery(
        "UPDATE quotes SET status = 'aprobado', approved_at = datetime('now'), client_id = COALESCE(client_id, ?) WHERE id = ?",
        [resolvedClientId, id]
      );

      const inserted = await runQuery(
        `INSERT INTO orders (order_number, client_name, client_phone, client_address, title, status, priority, total_price, deposit_paid, balance_pending, estimated_cost, order_date, delivery_date_promised, notes, installation_required, items, cutlist, blueprints, contact_channel, source_quote_id, client_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'confirmado', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
        [
          orderNumber,
          quote.client_name,
          quote.client_phone,
          quote.client_address,
          quote.project_title,
          priority,
          totalPrice,
          depositPaid,
          balancePending,
          Number(quote.total_cost) || 0,
          todayAr,
          deliveryPromised,
          req.body?.notes || `Generado automáticamente desde presupuesto formal ${quote.quote_number}.\n${quote.notes || ''}`,
          installRequired,
          JSON.stringify(details.items || [{ name: quote.project_title, qty: 1 }]),
          JSON.stringify(details.cutlist || []),
          JSON.stringify([]),
          String(quote.contact_channel || '').trim(),
          quote.id,
          resolvedClientId
        ]
      );

      if (depositPaid > 0) {
        await runQuery(
          `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, created_at)
           VALUES ('ingreso', 'seña_pedido', ?, ?, ?, ?, ?, datetime('now'))`,
          [depositPaid, todayAr, depositMethod, `Seña inicial por Pedido ${orderNumber} (${quote.client_name})`, inserted.lastID]
        );
      }

      return inserted;
    });

    const newOrder = await getQuery("SELECT * FROM orders WHERE id = ?", [orderResult.lastID]);
    res.json({
      success: true,
      message: 'Presupuesto aprobado y convertido en Pedido de Producción con éxito',
      order: {
        ...newOrder,
        items: JSON.parse(newOrder.items || '[]'),
        cutlist: JSON.parse(newOrder.cutlist || '[]'),
        blueprints: JSON.parse(newOrder.blueprints || '[]'),
        cut_layout: newOrder.cut_layout ? JSON.parse(newOrder.cut_layout) : null
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manejador global de errores (oculta detalles internos en producción y devuelve JSON limpio en rechazos de multer/JSON)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Error al subir archivo: ${err.message}` });
  }
  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error('[Server Error]', err);
    return res.status(500).json({ error: IS_PRODUCTION ? 'Error interno del servidor.' : err.message });
  }
  return res.status(status).json({ error: err.message || 'Solicitud inválida.' });
});

// Serve frontend in production
const distDir = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });
}


// Iniciar servidor y base de datos
async function startServer() {
  await initDatabase();
  const HOST = process.env.HOST || '0.0.0.0';
  const server = app.listen(PORT, HOST, () => {
    console.log(`=======================================================`);
    console.log(`  Taller Katmandú - Servidor Backend Activo`);
    console.log(`  Puerto: http://${HOST}:${PORT}`);
    console.log(`  Base de datos: SQLite en ${dataDir}`);
    startDailyBackupScheduler();
    startBnaUsdAutoSync();
    console.log(`=======================================================`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Puerto ${PORT} ya en uso. Una instancia del servidor ya está activa.`);
    } else {
      console.error('Error en el servidor:', err);
    }
  });

  // Cierre ordenado ante SIGTERM / SIGINT (Railway redeploys)
  let shuttingDown = false;
  const gracefulShutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Shutdown] Señal ${signal} recibida. Cerrando servidor y SQLite...`);
    if (dailyBackupTimer) clearInterval(dailyBackupTimer);
    if (bnaUsdSyncTimer) clearInterval(bnaUsdSyncTimer);
    server.close(() => {
      db.close((closeErr) => {
        if (closeErr) console.error('[Shutdown] Error cerrando SQLite:', closeErr.message);
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch(err => {
  console.error('Error fatal al iniciar el servidor:', err);
  process.exit(1);
});
