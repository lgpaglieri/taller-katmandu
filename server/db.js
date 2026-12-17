const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

let dataDir;
if (process.env.APP_DATA_DIR) {
  dataDir = process.env.APP_DATA_DIR;
} else if (process.env.RAILWAY_VOLUME_MOUNT_PATH) {
  dataDir = process.env.RAILWAY_VOLUME_MOUNT_PATH;
} else {
  dataDir = path.join(__dirname, '..', 'data');
}

const uploadsDir = path.join(dataDir, 'uploads');
const blueprintsDir = path.join(uploadsDir, 'blueprints');
const photosDir = path.join(uploadsDir, 'photos');
const receiptsDir = path.join(uploadsDir, 'receipts');
const backupsDir = path.join(dataDir, 'backups');

[dataDir, uploadsDir, blueprintsDir, photosDir, receiptsDir, backupsDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const dbPath = path.join(dataDir, 'taller_katmandu.db');

// Si no existe la base de datos en el directorio de datos del usuario, copiar la base inicial
if (!fs.existsSync(dbPath)) {
  const seedCandidates = [
    process.env.APP_RESOURCES_DIR ? path.join(process.env.APP_RESOURCES_DIR, 'data', 'taller_katmandu.db') : null,
    process.env.APP_RESOURCES_DIR ? path.join(process.env.APP_RESOURCES_DIR, 'app', 'data', 'taller_katmandu.db') : null,
    path.join(__dirname, '..', 'data', 'taller_katmandu.db')
  ].filter(Boolean);

  for (const candidate of seedCandidates) {
    if (fs.existsSync(candidate) && path.resolve(candidate) !== path.resolve(dbPath)) {
      try {
        fs.copyFileSync(candidate, dbPath);
        console.log('Base de datos inicial copiada con éxito desde:', candidate);
        break;
      } catch (err) {
        console.warn('Advertencia al copiar base de datos inicial:', err.message);
      }
    }
  }
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error al conectar con SQLite:', err.message);
  } else {
    console.log('Conectado a la base de datos SQLite:', dbPath);
  }
});

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function allQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Cola serializada para transacciones SQLite (evita colisiones "cannot start a transaction within a transaction")
let txQueue = Promise.resolve();
function withTransaction(fn) {
  const run = txQueue.then(async () => {
    await runQuery('BEGIN TRANSACTION');
    try {
      const result = await fn();
      await runQuery('COMMIT');
      return result;
    } catch (err) {
      try { await runQuery('ROLLBACK'); } catch {}
      throw err;
    }
  });
  txQueue = run.catch(() => {});
  return run;
}

async function initDatabase() {
  // Configuración de robustez, concurrencia e integridad referencial en SQLite
  await runQuery('PRAGMA journal_mode = WAL');
  await runQuery('PRAGMA synchronous = NORMAL');
  await runQuery('PRAGMA busy_timeout = 5000');
  await runQuery('PRAGMA foreign_keys = ON');

  // Configuración del taller
  await runQuery(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  // Materiales e Insumos
  await runQuery(`
    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL, -- 'placas', 'maderas', 'tapacantos', 'herrajes', 'acabados', 'consumibles', 'otros'
      unit TEXT NOT NULL,      -- 'placa', 'm2', 'metro', 'unidad', 'par', 'litro', 'kg'
      unit_cost REAL NOT NULL DEFAULT 0,
      supplier TEXT,
      dimensions TEXT,        -- ej: '2750 x 1830 x 18 mm'
      stock_quantity REAL DEFAULT 0,
      min_stock REAL DEFAULT 0,
      notes TEXT,
      updated_at TEXT
    )
  `);

  // Catálogo de Productos y Diseños con Planos y Despieces
  await runQuery(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      dimensions TEXT,       -- ej: 'Alto 850 x Ancho 1400 x Prof 600 mm'
      estimated_hours REAL DEFAULT 0,
      base_cost REAL DEFAULT 0,
      sale_price REAL DEFAULT 0,
      images TEXT,           -- JSON array
      blueprints TEXT,       -- JSON array [{ name, path, type, size, upload_date }]
      cutlist TEXT,          -- JSON array [{ piece_name, qty, length, width, thickness, material, grain, edge_L1, edge_L2, edge_W1, edge_W2, notes }]
      fittings TEXT,         -- JSON array [{ name, qty, unit_cost }]
      created_at TEXT,
      updated_at TEXT
    )
  `);

  // Pedidos en Taller (Pipeline / Producción)
  await runQuery(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE,
      client_name TEXT NOT NULL,
      client_phone TEXT,
      client_email TEXT,
      client_address TEXT,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'presupuesto',
      -- 'presupuesto', 'confirmado', 'en_planos', 'materiales_listos', 'en_corte', 'en_armado', 'listo_entrega', 'entregado', 'cancelado'
      priority TEXT DEFAULT 'normal', -- 'normal', 'alta', 'urgente'
      total_price REAL NOT NULL DEFAULT 0,
      deposit_paid REAL NOT NULL DEFAULT 0,
      balance_pending REAL NOT NULL DEFAULT 0,
      estimated_cost REAL DEFAULT 0,
      order_date TEXT,
      delivery_date_promised TEXT,
      completion_date TEXT,
      notes TEXT,
      installation_required INTEGER DEFAULT 0,
      items TEXT,             -- JSON array de muebles
      cutlist TEXT,           -- JSON array de despiece consolidado para taller
      blueprints TEXT,        -- JSON array de planos específicos del pedido
      created_at TEXT,
      updated_at TEXT
    )
  `);

  // Movimientos de Dinero (Ingresos y Egresos de Caja)
  await runQuery(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,     -- 'ingreso' | 'egreso'
      category TEXT NOT NULL, 
      -- Ingresos: 'seña_pedido', 'saldo_pedido', 'venta_stock', 'otros_ingresos'
      -- Egresos: 'maderas_placas', 'herrajes', 'insumos_taller', 'maquinaria_herramientas', 'alquiler_taller', 'servicios_luz', 'sueldos_mano_obra', 'flete_traslado', 'retiro_ganancias', 'mantenimiento', 'otros_gastos'
      amount REAL NOT NULL,
      date TEXT NOT NULL,     -- 'YYYY-MM-DD'
      payment_method TEXT NOT NULL, -- 'efectivo', 'transferencia', 'mercadopago', 'cheque', 'otro'
      description TEXT,
      order_id INTEGER,
      receipt_file TEXT,
      created_at TEXT,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
    )
  `);

  // Presupuestos cotizados
  await runQuery(`
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_number TEXT UNIQUE,
      client_name TEXT NOT NULL,
      client_phone TEXT,
      client_address TEXT,
      project_title TEXT NOT NULL,
      date TEXT NOT NULL,
      valid_until TEXT,
      materials_cost REAL DEFAULT 0,
      hardware_cost REAL DEFAULT 0,
      labor_cost REAL DEFAULT 0,
      overhead_cost REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      markup_percent REAL DEFAULT 40,
      subtotal REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      final_price REAL DEFAULT 0,
      status TEXT DEFAULT 'borrador', -- 'borrador', 'enviado', 'aprobado', 'rechazado'
      details TEXT,                   -- JSON cálculo detallado
      notes TEXT,
      created_at TEXT
    )
  `);

  // Programación de Compras de Taller
  await runQuery(`
    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL, -- 'maderas_placas', 'herrajes', 'insumos_taller', 'maquinaria_herramientas', 'otros'
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'unidad',
      estimated_unit_cost REAL DEFAULT 0,
      estimated_total REAL DEFAULT 0,
      supplier TEXT,
      target_date TEXT,      -- YYYY-MM-DD
      priority TEXT DEFAULT 'normal', -- 'baja', 'normal', 'urgente'
      status TEXT DEFAULT 'pendiente', -- 'pendiente', 'presupuestado', 'comprado', 'cancelado'
      notes TEXT,
      order_id INTEGER,
      created_at TEXT,
      purchased_at TEXT,
      transaction_id INTEGER,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL
    )
  `);

  // Costos Indirectos y Carga Fabril del Taller
  await runQuery(`
    CREATE TABLE IF NOT EXISTS overhead_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL, -- 'alquiler', 'servicios', 'amortizaciones', 'insumos_indirectos', 'mantenimiento', 'otros'
      name TEXT NOT NULL,
      monthly_cost REAL DEFAULT 0,
      purchase_value REAL DEFAULT 0,
      useful_years REAL DEFAULT 0,
      salvage_value REAL DEFAULT 0,
      notes TEXT,
      created_at TEXT
    )
  `);

  // Inversión Publicitaria por Canal y Mes (para CAC y ROAS)
  await runQuery(`
    CREATE TABLE IF NOT EXISTS marketing_spends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,         -- 'YYYY-MM'
      channel TEXT NOT NULL,       -- 'instagram', 'facebook', 'google', 'mercadolibre', 'whatsapp', 'web', 'otro'
      amount REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT,
      updated_at TEXT,
      UNIQUE(month, channel)
    )
  `);

  // Migraciones automáticas seguras para columnas de aprobación/rechazo
  try {
    await runQuery(`ALTER TABLE quotes ADD COLUMN rejection_reason TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE quotes ADD COLUMN rejected_at TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE quotes ADD COLUMN approved_at TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN rejection_reason TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN rejected_at TEXT`);
  } catch (e) {}

  // Migraciones automáticas seguras para activos de taller en USD en overhead_items
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN purchase_value_usd REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN salvage_value_usd REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN amortization_months REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN currency_mode TEXT DEFAULT 'ARS'`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN purchase_date TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN purchase_price_ars REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE overhead_items ADD COLUMN purchase_usd_rate REAL DEFAULT 0`);
  } catch (e) {}

  // Migraciones automáticas seguras para estructura de costos y margen en catálogo (products)
  try {
    await runQuery(`ALTER TABLE products ADD COLUMN materials_cost REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE products ADD COLUMN overhead_cost REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE products ADD COLUMN labor_cost REAL DEFAULT 0`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE products ADD COLUMN markup_percent REAL DEFAULT 45`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE products ADD COLUMN cut_layout TEXT`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN cut_layout TEXT`);
  } catch (e) {}

  // Maestro de Clientes
  await runQuery(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      contact_channel TEXT DEFAULT '',
      observations TEXT DEFAULT '',
      status TEXT DEFAULT 'normal', -- 'normal' | 'vip' | 'no_vender'
      created_at TEXT,
      updated_at TEXT
    )
  `);

  // Migraciones automáticas seguras para canal de contacto, vínculo presupuesto -> pedido y maestro de clientes
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN contact_channel TEXT DEFAULT ''`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN source_quote_id INTEGER`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE orders ADD COLUMN client_id INTEGER`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE quotes ADD COLUMN contact_channel TEXT DEFAULT ''`);
  } catch (e) {}
  try {
    await runQuery(`ALTER TABLE quotes ADD COLUMN client_id INTEGER`);
  } catch (e) {}

  // Sincronización automática inicial: importar clientes desde pedidos/cotizaciones previos si clients está vacío
  const existingClientsCount = await getQuery("SELECT COUNT(*) as count FROM clients");
  if ((existingClientsCount?.count || 0) === 0) {
    const existingOrders = await allQuery("SELECT id, client_name, client_phone, client_email, client_address, contact_channel FROM orders ORDER BY id ASC");
    const existingQuotes = await allQuery("SELECT id, client_name, client_phone, client_address, contact_channel FROM quotes ORDER BY id ASC");

    const clientCache = new Map();
    const getNormKey = (name, phone) => {
      const digits = String(phone || '').replace(/\D/g, '');
      if (digits.length >= 7) return `tel:${digits.slice(-8)}`;
      const clean = String(name || '').trim().toLowerCase();
      return clean ? `name:${clean}` : null;
    };

    for (const o of existingOrders) {
      const cleanName = String(o.client_name || '').trim();
      if (!cleanName) continue;
      const key = getNormKey(cleanName, o.client_phone);
      let cid = key ? clientCache.get(key) : null;
      if (!cid) {
        const res = await runQuery(
          `INSERT INTO clients (name, phone, email, address, contact_channel, observations, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '', 'normal', datetime('now'), datetime('now'))`,
          [cleanName, o.client_phone || '', o.client_email || '', o.client_address || '', o.contact_channel || '']
        );
        cid = res.lastID;
        if (key) clientCache.set(key, cid);
      }
      await runQuery("UPDATE orders SET client_id = ? WHERE id = ?", [cid, o.id]);
    }

    for (const q of existingQuotes) {
      const cleanName = String(q.client_name || '').trim();
      if (!cleanName) continue;
      const key = getNormKey(cleanName, q.client_phone);
      let cid = key ? clientCache.get(key) : null;
      if (!cid) {
        const res = await runQuery(
          `INSERT INTO clients (name, phone, email, address, contact_channel, observations, status, created_at, updated_at)
           VALUES (?, ?, '', ?, ?, '', 'normal', datetime('now'), datetime('now'))`,
          [cleanName, q.client_phone || '', q.client_address || '', q.contact_channel || '']
        );
        cid = res.lastID;
        if (key) clientCache.set(key, cid);
      }
      await runQuery("UPDATE quotes SET client_id = ? WHERE id = ?", [cid, q.id]);
    }
  }

  // Índices secundarios para consultas rápidas de caja, pedidos, clientes e indicadores
  const indexes = [
    "CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC, id DESC)",
    "CREATE INDEX IF NOT EXISTS idx_transactions_order_id ON transactions(order_id)",
    "CREATE INDEX IF NOT EXISTS idx_transactions_type_method ON transactions(type, payment_method)",
    "CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)",
    "CREATE INDEX IF NOT EXISTS idx_orders_client_id ON orders(client_id)",
    "CREATE INDEX IF NOT EXISTS idx_orders_source_quote_id ON orders(source_quote_id)",
    "CREATE INDEX IF NOT EXISTS idx_orders_order_date ON orders(order_date)",
    "CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status)",
    "CREATE INDEX IF NOT EXISTS idx_quotes_client_id ON quotes(client_id)",
    "CREATE INDEX IF NOT EXISTS idx_quotes_date ON quotes(date)",
    "CREATE INDEX IF NOT EXISTS idx_purchases_status_date ON purchases(status, target_date)",
    "CREATE INDEX IF NOT EXISTS idx_purchases_order_id ON purchases(order_id)",
    "CREATE INDEX IF NOT EXISTS idx_overhead_category ON overhead_items(category)",
    "CREATE INDEX IF NOT EXISTS idx_marketing_spends_month ON marketing_spends(month)"
  ];
  for (const idxSql of indexes) {
    try { await runQuery(idxSql); } catch {}
  }

  await seedInitialData();
}

async function seedInitialData() {
  // Check settings
  const currentSettings = await getQuery("SELECT COUNT(*) as count FROM settings");
  if (currentSettings.count === 0) {
    const defaults = {
      business_name: 'Taller Katmandú',
      tagline: 'Carpintería Artesanal & Muebles a Medida',
      phone: '+54 9 11 4567-8901',
      email: 'contacto@tallerkatmandu.com',
      address: 'Av. del Taller 1245, Zona Industrial',
      currency_symbol: '$',
      hourly_workshop_rate: '8500',   // $ por hora hombre en banco/máquinas
      hourly_install_rate: '11000',   // $ por hora en obra/colocación
      fixed_monthly_costs: '480000',  // Alquiler, luz trifásica, internet, amortización de máquinas
      default_markup_percent: '45',   // Margen comercial
      waste_percent_sheets: '12',     // Desperdicio en placa
      quote_terms: 'Presupuesto válido por 15 días. Forma de pago: 50% de seña para congelar precio y encargar materiales, 50% contra entrega e instalación. Tiempos de fabricación calculados a partir del pago de la seña.'
    };

    for (const [k, v] of Object.entries(defaults)) {
      await runQuery("INSERT INTO settings (key, value) VALUES (?, ?)", [k, v]);
    }
    console.log('Configuración predeterminada inicializada.');
  }

  // Asegurar claves base de capacidad y dólar aunque no se carguen datos de muestra
  const baseKeys = [
    ['workshop_workers_count', '2'],
    ['workshop_daily_hours', '8'],
    ['workshop_monthly_days', '21'],
    ['workshop_efficiency_percent', '82'],
    ['hourly_overhead_rate', '0'],
    ['usd_exchange_rate', '1200']
  ];
  for (const [k, v] of baseKeys) {
    const existing = await getQuery("SELECT value FROM settings WHERE key = ?", [k]);
    if (!existing) {
      await runQuery("INSERT INTO settings (key, value) VALUES (?, ?)", [k, v]);
    }
  }

  // Si la base fue vaciada intencionalmente, NO volver a insertar datos de demostración
  const skipSeed = await getQuery("SELECT value FROM settings WHERE key = 'skip_demo_seed'");
  if (skipSeed && skipSeed.value === 'true') {
    console.log('Modo base limpia activo (skip_demo_seed=true): no se cargan datos de demostración.');
    return;
  }

  // Check materials
  const matCount = await getQuery("SELECT COUNT(*) as count FROM materials");
  if (matCount.count === 0) {
    const defaultMaterials = [
      ['MAT-001', 'Melamina Roble Dakar 18mm', 'placas', 'placa', 48500, 'Distribuidora Maderera Central', '2750 x 1830 x 18 mm', 6, 2, 'Tablero aglomerado con diseño maderado elegante'],
      ['MAT-002', 'Melamina Blanco Mate 18mm', 'placas', 'placa', 36200, 'Distribuidora Maderera Central', '2750 x 1830 x 18 mm', 12, 4, 'Ideal para interiores de bajo mesada y placards'],
      ['MAT-003', 'Enchapado Paraíso 19mm MDF', 'placas', 'placa', 74000, 'Maderas del Litoral', '2600 x 1830 x 19 mm', 4, 1, 'Enchapado natural listo para lustrar'],
      ['MAT-004', 'Tablón Petiribí Macizo 2 pulgadas', 'maderas', 'm2', 95000, 'Aserradero San Martín', 'Tablones seleccionados y secos a horno', 8, 2, 'Madera noble para tapas de mesa y vanitorys'],
      ['MAT-005', 'Tapacanto PVC 0.45mm Roble Dakar (22mm)', 'tapacantos', 'metro', 280, 'Herrajes & Cantos', 'Rollo de 100m', 250, 50, 'Terminación estándar para frentes'],
      ['MAT-006', 'Tapacanto PVC 2mm Roble Dakar (22mm)', 'tapacantos', 'metro', 750, 'Herrajes & Cantos', 'Rollo de 50m espesor antichoque', 80, 20, 'Para bordes expuestos de alta resistencia'],
      ['MAT-007', 'Tapacanto PVC 0.45mm Blanco (22mm)', 'tapacantos', 'metro', 190, 'Herrajes & Cantos', 'Rollo de 100m', 300, 50, 'Para interiores de módulos'],
      ['MAT-008', 'Correderas Telescópicas Cierre Suave 45cm', 'herrajes', 'par', 8200, 'Herrajes del Sur', 'Extracción total con freno soft close', 16, 4, 'Capacidad 35kg'],
      ['MAT-009', 'Bisagras Cazoleta 35mm Cierre Suave', 'herrajes', 'par', 2800, 'Herrajes del Sur', 'Con base desmontable clip-on', 32, 10, 'Apertura 110 grados'],
      ['MAT-010', 'Pistón a Gas 80N para puertas rebatibles', 'herrajes', 'unidad', 3400, 'Herrajes del Sur', 'Para alacenas horizontales', 10, 2, 'Fuerza 8kg'],
      ['MAT-011', 'Tirador Perfil Gola de Aluminio Negro (metro)', 'herrajes', 'metro', 6500, 'Aluminios del Centro', 'Perfil en L para bajo mesada', 15, 3, 'Terminación anodizado negro mate'],
      ['MAT-012', 'Hidrolaca Poliuretánica Satinada (4L)', 'acabados', 'litro', 9800, 'Pinturerías Pro', 'Base acuosa secado rápido no tóxica', 12, 3, 'Rendimiento 10m2/litro por mano'],
      ['MAT-013', 'Cola Vinílica D3 para madera (1kg)', 'consumibles', 'kg', 6200, 'Distribuidora Adhesivos', 'Resistente a humedad interior', 8, 2, 'Fraguado rápido']
    ];

    for (const m of defaultMaterials) {
      await runQuery(
        `INSERT INTO materials (code, name, category, unit, unit_cost, supplier, dimensions, stock_quantity, min_stock, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        m
      );
    }
    console.log('Materiales de carpintería inicializados.');
  }

  // Check products catalog
  const prodCount = await getQuery("SELECT COUNT(*) as count FROM products");
  if (prodCount.count === 0) {
    const p1Cutlist = JSON.stringify([
      { piece_name: 'Lateral Izquierdo', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: 'Mecanizado correderas' },
      { piece_name: 'Lateral Derecho', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: 'Mecanizado correderas' },
      { piece_name: 'Piso', qty: 1, length: 1364, width: 580, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Apoya sobre patas regulables' },
      { piece_name: 'Travesaños Superiores', qty: 2, length: 1364, width: 100, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '0.45mm', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Para atornillar mesada' },
      { piece_name: 'División Central', qty: 1, length: 712, width: 570, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '0.45mm', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Separador de módulos' },
      { piece_name: 'Frente Cajón Olla Superior', qty: 1, length: 676, width: 236, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo ancho', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: 'Frente visto con filo 2mm' },
      { piece_name: 'Frente Cajón Olla Inferior', qty: 1, length: 676, width: 470, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo ancho', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: 'Frente visto cacerolero' },
      { piece_name: 'Puerta Derecha', qty: 1, length: 710, width: 676, thickness: 18, material: 'Melamina Roble Dakar', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: 'Fresado para bisagras 35mm' },
      { piece_name: 'Fondos MDF 3mm', qty: 1, length: 1380, width: 730, thickness: 3, material: 'MDF Fibrofacil Blanco 3mm', grain: 'Sin veta', edge_L1: 'No', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Clavado o ranurado en lateral' }
    ]);

    const p1Fittings = JSON.stringify([
      { name: 'Correderas Telescópicas Cierre Suave 45cm', qty: 2, unit_cost: 8200 },
      { name: 'Bisagras Cazoleta 35mm Cierre Suave', qty: 2, unit_cost: 2800 },
      { name: 'Patas Plásticas Regulables 10cm', qty: 6, unit_cost: 950 },
      { name: 'Zócalo de Aluminio 1.40m', qty: 1, unit_cost: 7200 }
    ]);

    const p2Cutlist = JSON.stringify([
      { piece_name: 'Tapa Alistonada Petiribí 2"', qty: 1, length: 1800, width: 900, thickness: 45, material: 'Madera Petiribí Maciza', grain: 'Veta longitudinal', edge_L1: 'Bisel 45°', edge_L2: 'Bisel 45°', edge_W1: 'Bisel 45°', edge_W2: 'Bisel 45°', notes: 'Alistonado prensado y cepillado' },
      { piece_name: 'Patas en Caballete A', qty: 4, length: 720, width: 90, thickness: 45, material: 'Madera Petiribí Maciza', grain: 'Veta longitudinal', edge_L1: 'Lijado grano 220', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Corte a inglete ensamble espigado' },
      { piece_name: 'Largueros de Refuerzo', qty: 2, length: 1500, width: 80, thickness: 35, material: 'Madera Petiribí Maciza', grain: 'Veta longitudinal', edge_L1: 'Redondeado', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: 'Refuerzo inferior antibandeo' }
    ]);

    const p3Cutlist = JSON.stringify([
      { piece_name: 'Panel TV de Fondo Ranurado', qty: 1, length: 1800, width: 1200, thickness: 18, material: 'Enchapado Paraíso 19mm', grain: 'Veta vertical', edge_L1: '0.45mm', edge_L2: '0.45mm', edge_W1: '0.45mm', edge_W2: '0.45mm', notes: 'Pasa-cables central embutido' },
      { piece_name: 'Estante Flotante Superior', qty: 1, length: 1800, width: 220, thickness: 36, material: 'Enchapado Paraíso Engrosado', grain: 'Veta longitudinal', edge_L1: 'Madera maciza', edge_L2: 'No', edge_W1: 'Madera maciza', edge_W2: 'Madera maciza', notes: 'Soporte invisible de fijación' },
      { piece_name: 'Módulo Bajo Colgante Techo/Piso', qty: 2, length: 1600, width: 340, thickness: 18, material: 'Melamina Blanco Mate 18mm', grain: 'Sin veta', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: '0.45mm', notes: 'Estructura interior blanca' },
      { piece_name: 'Puertas Rebatibles con Pistón', qty: 2, length: 796, width: 296, thickness: 18, material: 'Enchapado Paraíso 19mm', grain: 'Veta horizontal', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: 'Sistema Push Open con pistón inverso' }
    ]);

    const defaultProducts = [
      [
        'PRD-001',
        'Bajo Mesada Escandinavo 1.40m',
        'Cocinas',
        'Módulo bajo mesada con 2 cajones caceroleros con guías cierre suave y 1 puerta batiente con estante regulable. Filos de 2mm en frentes para máxima durabilidad.',
        'Alto 850 x Ancho 1400 x Profundidad 600 mm',
        14, // horas estimadas
        112000, // costo estimado
        235000, // precio sugerido
        JSON.stringify([]),
        JSON.stringify([
          { name: 'Plano Técnico Vista Frontal y Corte AA.pdf', path: '', size: '1.2 MB', upload_date: '2026-10-10' },
          { name: 'Esquema de Instalación de Cañerías.png', path: '', size: '850 KB', upload_date: '2026-10-10' }
        ]),
        p1Cutlist,
        p1Fittings
      ],
      [
        'PRD-002',
        'Mesa de Comedor Petiribí Macizo 1.80m',
        'Comedores',
        'Mesa de comedor de 6 a 8 comensales en madera Petiribí maciza seleccionada, secada a horno. Tapa alistonada con bordes biselados a 45° y terminación con 3 manos de hidrolaca satinada de alto tránsito.',
        'Alto 770 x Largo 1800 x Ancho 900 mm',
        22,
        185000,
        420000,
        JSON.stringify([]),
        JSON.stringify([
          { name: 'Despiece Ensambles y Espigado Mesa.pdf', path: '', size: '2.4 MB', upload_date: '2026-10-08' }
        ]),
        p2Cutlist,
        JSON.stringify([{ name: 'Tornillos Tirafondo de Acero 3"', qty: 12, unit_cost: 350 }, { name: 'Regatones de Goma Antirayón', qty: 4, unit_cost: 800 }])
      ],
      [
        'PRD-003',
        'Rack TV & Panel Nórdico Flotante 1.80m',
        'Livings',
        'Centro de entretenimiento flotante con panel enchapado en Paraíso natural, pasa-cables oculto, estante superior engrosado y módulo bajo con 2 puertas rebatibles con pistones amortiguados.',
        'Alto 1600 x Ancho 1800 x Profundidad 360 mm',
        18,
        142000,
        310000,
        JSON.stringify([]),
        JSON.stringify([
          { name: 'Plano de Estructura y Caja Oculta de Cables.pdf', path: '', size: '1.8 MB', upload_date: '2026-10-05' }
        ]),
        p3Cutlist,
        JSON.stringify([{ name: 'Pistón a Gas 80N Rebatible', qty: 2, unit_cost: 3400 }, { name: 'Sistemas Push Open Cierre Suave', qty: 2, unit_cost: 2100 }, { name: 'Soportes de Cuelgue Reforzados', qty: 4, unit_cost: 1500 }])
      ]
    ];

    for (const p of defaultProducts) {
      await runQuery(
        `INSERT INTO products (code, name, category, description, dimensions, estimated_hours, base_cost, sale_price, images, blueprints, cutlist, fittings, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
        p
      );
    }
    console.log('Catálogo de productos precargado.');
  }

  // Check orders
  const orderCount = await getQuery("SELECT COUNT(*) as count FROM orders");
  if (orderCount.count === 0) {
    const defaultOrders = [
      [
        'TK-2026-001',
        'Arq. Mariana Gómez',
        '+54 9 11 5566-7788',
        'mariana.gomez@estudio.com',
        'Calle Los Fresnos 342, Olivos',
        'Cocina Integral Completa: Bajo Mesada y Alacena en L',
        'en_corte',
        'alta',
        680000,
        340000,
        340000,
        310000,
        '2026-10-01',
        '2026-10-25',
        '',
        'Incluye instalación en obra. Tiradores ocultos tipo gola. La pared del fondo tiene pequeña falsa escuadra de 1.5cm.',
        1,
        JSON.stringify([
          { name: 'Bajo Mesada en L 2.40m x 1.80m', color: 'Roble Dakar + Blanco', qty: 1 },
          { name: 'Alacena Superior con Luces LED Embutidas', color: 'Roble Dakar', qty: 1 }
        ]),
        JSON.stringify([
          { piece_name: 'Laterales Bajo Mesada', qty: 4, length: 730, width: 580, thickness: 18, material: 'Melamina Roble Dakar' },
          { piece_name: 'Piso Módulo Principal', qty: 1, length: 2364, width: 580, thickness: 18, material: 'Melamina Roble Dakar' }
        ]),
        JSON.stringify([
          { name: 'Plano de Replanteo en Obra - Arq Mariana.pdf', path: '', size: '3.1 MB', upload_date: '2026-10-02' }
        ])
      ],
      [
        'TK-2026-002',
        'Esteban Rossi',
        '+54 9 11 4433-2211',
        'erossi@gmail.com',
        'Av. del Libertador 7890, Piso 8, Belgrano',
        'Mesa de Comedor Petiribí 1.80m + Banco Corrido',
        'en_armado',
        'normal',
        490000,
        250000,
        240000,
        215000,
        '2026-09-28',
        '2026-10-20',
        '',
        'Madera curada y lustrada con acabado mate hidrolaca 3 manos. Entregar con almohadillas protectoras.',
        0,
        JSON.stringify([
          { name: 'Mesa Petiribí 1.80m', qty: 1 },
          { name: 'Banco Corrido Petiribí 1.60m', qty: 1 }
        ]),
        JSON.stringify([
          { piece_name: 'Tapa Mesa Petiribí', qty: 1, length: 1800, width: 900, thickness: 45, material: 'Petiribí' }
        ]),
        JSON.stringify([])
      ],
      [
        'TK-2026-003',
        'Dra. Claudia Benítez',
        '+54 9 11 6789-1234',
        'cbenitez@clinica.org',
        'Juncal 2341, Recoleta',
        'Mueble Vanitory Colgante en Paraíso + Espejo Circular',
        'confirmado',
        'normal',
        220000,
        110000,
        110000,
        98000,
        '2026-10-12',
        '2026-11-05',
        '',
        'Seña recibida por transferencia bancaria. Falta verificar ubicación exacta de grifería y desagüe de bacha de apoyo.',
        1,
        JSON.stringify([{ name: 'Vanitory 90cm Cajón U para desagüe', qty: 1 }]),
        JSON.stringify([]),
        JSON.stringify([])
      ],
      [
        'TK-2026-004',
        'Martín Lanusse',
        '+54 9 11 3322-1100',
        'mlanusse@empresa.com',
        'Condominio Las Tipas, Tigre',
        'Rack TV & Panel Flotante Nórdico 1.80m',
        'entregado',
        'normal',
        310000,
        310000,
        0,
        138000,
        '2026-09-10',
        '2026-09-30',
        '2026-09-29',
        'Entregado e instalado con total conformidad del cliente. Cobrado 100%.',
        1,
        JSON.stringify([{ name: 'Rack TV Nórdico 1.80m', qty: 1 }]),
        JSON.stringify([]),
        JSON.stringify([])
      ]
    ];

    for (const ord of defaultOrders) {
      await runQuery(
        `INSERT INTO orders (order_number, client_name, client_phone, client_email, client_address, title, status, priority, total_price, deposit_paid, balance_pending, estimated_cost, order_date, delivery_date_promised, completion_date, notes, installation_required, items, cutlist, blueprints, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
        ord
      );
    }
    console.log('Pedidos de taller de muestra inicializados.');
  }

  // Check transactions
  const txCount = await getQuery("SELECT COUNT(*) as count FROM transactions");
  if (txCount.count === 0) {
    const defaultTx = [
      ['ingreso', 'seña_pedido', 340000, '2026-10-01', 'transferencia', 'Seña 50% Pedido TK-2026-001 Cocina Arq. Gómez', 1, null],
      ['egreso', 'maderas_placas', 145500, '2026-10-03', 'transferencia', 'Compra 3 placas Melamina Roble Dakar y 1 Blanca para cocina TK-001', 1, null],
      ['egreso', 'herrajes', 32800, '2026-10-04', 'efectivo', 'Correderas cierre suave, bisagras y perfiles Gola en Herrajes del Sur', 1, null],
      ['ingreso', 'seña_pedido', 250000, '2026-09-28', 'transferencia', 'Seña 50% Pedido TK-2026-002 Mesa Petiribí Esteban Rossi', 2, null],
      ['egreso', 'maderas_placas', 190000, '2026-09-29', 'transferencia', 'Compra tablones Petiribí secos a horno Aserradero San Martín', 2, null],
      ['ingreso', 'seña_pedido', 110000, '2026-10-12', 'transferencia', 'Seña 50% Pedido TK-2026-003 Vanitory Dra. Benítez', 3, null],
      ['ingreso', 'saldo_pedido', 155000, '2026-09-29', 'efectivo', 'Cobro saldo final contra entrega Pedido TK-2026-004 Rack TV Martín Lanusse', 4, null],
      ['egreso', 'alquiler_taller', 280000, '2026-10-05', 'transferencia', 'Pago alquiler mensual galpón / taller Octubre 2026', null, null],
      ['egreso', 'servicios_luz', 64500, '2026-10-08', 'transferencia', 'Factura Edenor trifásica consumo de maquinaria taller', null, null],
      ['egreso', 'insumos_taller', 24600, '2026-10-09', 'efectivo', 'Lijas para rotoorbital, adhesivo D3, tarugos y hojas de caladora', null, null],
      ['egreso', 'flete_traslado', 35000, '2026-09-29', 'efectivo', 'Flete traslado e instalación en Tigre Mueble Rack TV', 4, null],
      ['ingreso', 'venta_stock', 45000, '2026-10-11', 'efectivo', 'Venta directa de 2 tablas de asado en madera maciza de sobrantes de taller', null, null]
    ];

    for (const tx of defaultTx) {
      await runQuery(
        `INSERT INTO transactions (type, category, amount, date, payment_method, description, order_id, receipt_file, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        tx
      );
    }
    console.log('Movimientos iniciales de caja registrados.');
  }

  // Check purchases
  const purchaseCount = await getQuery("SELECT COUNT(*) as count FROM purchases");
  if (purchaseCount.count === 0) {
    const defaultPurchases = [
      [
        'Melamina Roble Dakar 18mm (2 placas)',
        'maderas_placas',
        2,
        'placa',
        48500,
        97000,
        'Distribuidora Maderera Central',
        new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        'urgente',
        'pendiente',
        'Para el inicio del pedido de la cocina TK-2026-001',
        1
      ],
      [
        'Correderas Telescópicas Cierre Suave 45cm (4 pares)',
        'herrajes',
        4,
        'par',
        8200,
        32800,
        'Herrajes del Sur',
        new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
        'normal',
        'presupuestado',
        'Guías para cajonera bajo mesada',
        1
      ],
      [
        'Tablón Petiribí 2" seco a horno (20 pies)',
        'maderas_placas',
        1,
        'unidad',
        95000,
        95000,
        'Aserradero San Martín',
        new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        'normal',
        'pendiente',
        'Para la tapa de mesa del cliente Esteban Rossi',
        2
      ],
      [
        'Lijas Rotoorbital grano 120, 180, 240 + Cola Vinílica D3',
        'insumos_taller',
        1,
        'unidad',
        24500,
        24500,
        'Pinturerías Pro',
        new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
        'baja',
        'pendiente',
        'Reposición de stock general de taller',
        null
      ]
    ];

    for (const p of defaultPurchases) {
      await runQuery(
        `INSERT INTO purchases (item_name, category, quantity, unit, estimated_unit_cost, estimated_total, supplier, target_date, priority, status, notes, order_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        p
      );
    }
    console.log('Compras programadas iniciales registradas.');
  }

  // Configuración de Capacidad Productiva de Taller para Carga Fabril
  const defaultCapacity = [
    ['workshop_workers_count', '2'],        // 2 operarios / carpinteros
    ['workshop_daily_hours', '8'],           // 8 horas por jornada
    ['workshop_monthly_days', '21'],         // 21 días laborables al mes
    ['workshop_efficiency_percent', '82'],   // 82% tiempo efectivo productivo
    ['hourly_overhead_rate', '5200'],        // Tasa horaria de carga fabril $/h
    ['usd_exchange_rate', '1200']            // Cotización USD para cálculo de amortizaciones de activos
  ];
  for (const [k, v] of defaultCapacity) {
    const existing = await getQuery("SELECT value FROM settings WHERE key = ?", [k]);
    if (!existing) {
      await runQuery("INSERT INTO settings (key, value) VALUES (?, ?)", [k, v]);
    }
  }

  // Costos Indirectos de Fabricación (CIF) Predeterminados del Taller
  const overheadCount = await getQuery("SELECT COUNT(*) as count FROM overhead_items");
  if (overheadCount.count === 0) {
    const defaultOverhead = [
      // Alquiler
      ['alquiler', 'Alquiler del Taller / Galpón (140 m²)', 320000, 0, 0, 0, 'Inmueble con instalación trifásica habilitada'],
      ['alquiler', 'Tasas Municipales e Impuestos Inmobiliarios', 28000, 0, 0, 0, 'Tasa de inspección y seguridad e higiene'],
      ['alquiler', 'Seguro Integral de Comercio e Incendio', 35000, 0, 0, 0, 'Póliza con cobertura contra robo, incendio y RC'],
      // Servicios
      ['servicios', 'Electricidad Trifásica (Fuerza Motriz)', 95000, 0, 0, 0, 'Consumo de escuadradora, tupí, canteadora y compresor'],
      ['servicios', 'Internet Fibra Óptica + Línea WhatsApp Business', 22000, 0, 0, 0, 'Comunicación con clientes y proveedores'],
      ['servicios', 'Agua de Red y Saneamiento', 12000, 0, 0, 0, 'Consumo de agua para taller y servicios'],
      // Amortizaciones
      ['amortizaciones', 'Escuadradora de Banco con Carro Inclinable 3200mm', 30000, 4500000, 10, 900000, 'Disco 300mm + incisor. Valor $4.5M, 10 años, residual 20%'],
      ['amortizaciones', 'Canteadora / Pegadora de Cantos Portátil', 25500, 1800000, 5, 270000, 'Para cantos PVC 0.45 y 2mm. Valor $1.8M, 5 años, residual 15%'],
      ['amortizaciones', 'Tupí de Mesa con Eje 35mm', 10000, 1500000, 10, 300000, 'Molduras y ranurados. Valor $1.5M, 10 años, residual 20%'],
      ['amortizaciones', 'Garlopa y Cepilladora Combinada 40cm', 14667, 2200000, 10, 440000, 'Labrado de macizo. Valor $2.2M, 10 años, residual 20%'],
      ['amortizaciones', 'Compresor de Aire 100L 3HP Trifásico', 12750, 900000, 5, 135000, 'Pistolas de aire, clavadoras y lijadoras. Valor $900k, 5 años'],
      ['amortizaciones', 'Aspirador de Viruta Industrial Doble Bolsa 3HP', 12042, 850000, 5, 127500, 'Aspiración centralizada a máquinas. Valor $850k, 5 años'],
      ['amortizaciones', 'Herramientas Portátiles (Fresadoras, Lijadoras, Atornilladores)', 33333, 1200000, 3, 0, 'Kit Dewalt/Bosch de banco. Valor $1.2M, vida útil 3 años'],
      // Insumos Indirectos
      ['insumos_indirectos', 'Afilado Periódico de Discos y Cuchillas', 18000, 0, 0, 0, 'Afilado quincenal de discos de escuadradora y fresas'],
      ['insumos_indirectos', 'Lijas surtidas (Banda, Rotoorbital, Tacos)', 22000, 0, 0, 0, 'Discos 150mm velcro granos 80 a 320 y esponjas abrasivas'],
      ['insumos_indirectos', 'Colas Vinílicas D3, Contacto y Thinner', 28000, 0, 0, 0, 'Cola Fortex/Suprabond, solventes de limpieza y trapos'],
      ['insumos_indirectos', 'Tornillería Genérica, Tarugos y Puntas de Impacto', 19000, 0, 0, 0, 'Tornillos fixx 3.5x16 a 4x50, clavos para clavadora'],
      ['insumos_indirectos', 'EPP y Protección (Protectores auditivos, barbijos, guantes)', 12000, 0, 0, 0, 'Seguridad de los operarios en banco y máquinas'],
      ['insumos_indirectos', 'Material de Embalaje (Film stretch, cartón corrugado)', 14000, 0, 0, 0, 'Protección de muebles terminados para traslado a obra'],
      // Mantenimiento y Otros
      ['mantenimiento', 'Mantenimiento Mecánico, Grasas y Correas de Repuesto', 18000, 0, 0, 0, 'Engrase semanal, alineación de carros y correas V'],
      ['otros', 'Honorarios Contables y Asesoramiento Impositivo', 45000, 0, 0, 0, 'Liquidación mensual, monotributo/IVA y balances'],
      ['otros', 'Licencias de Software de Diseño y Planos (SketchUp/Cutlist)', 16000, 0, 0, 0, 'Suscripción de diseño 3D y optimización']
    ];

    for (const item of defaultOverhead) {
      await runQuery(
        `INSERT INTO overhead_items (category, name, monthly_cost, purchase_value, useful_years, salvage_value, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        item
      );
    }
    console.log('Costos indirectos y amortizaciones iniciales registrados.');
  }

  // Check quotes
  const quotesCount = await getQuery("SELECT COUNT(*) as count FROM quotes");
  if (quotesCount.count === 0) {
    const defaultQuotes = [
      [
        'COT-2026-001',
        'Arq. Mariana Gómez',
        '+54 9 11 5566-7788',
        'Calle Los Fresnos 342, Olivos',
        'Cocina Integral Completa: Bajo Mesada y Alacena en L',
        '2026-10-01',
        '2026-10-16',
        230000,
        45000,
        180000,
        55000,
        510000,
        33.3,
        680000,
        0,
        680000,
        'aprobado',
        JSON.stringify({ notes: 'Aprobado y convertido a pedido TK-2026-001 con 50% de seña' }),
        'Cliente aprobó presupuesto formal. Se inició compra de materiales.',
        null,
        null,
        '2026-10-01'
      ],
      [
        'COT-2026-002',
        'Esteban Rossi',
        '+54 9 11 4433-2211',
        'Av. del Libertador 7890, Belgrano',
        'Mesa de Comedor Petiribí 1.80m + Banco Corrido',
        '2026-09-28',
        '2026-10-13',
        190000,
        15000,
        120000,
        45000,
        370000,
        32.4,
        490000,
        0,
        490000,
        'aprobado',
        JSON.stringify({ notes: 'Aprobado y convertido a pedido TK-2026-002' }),
        'Madera noble Petiribí. Aprobado por el cliente con seña acreditada.',
        null,
        null,
        '2026-09-28'
      ],
      [
        'COT-2026-003',
        'Dra. Claudia Benítez',
        '+54 9 11 6789-1234',
        'Juncal 2341, Recoleta',
        'Mueble Vanitory Colgante en Paraíso + Espejo Circular',
        '2026-10-12',
        '2026-10-27',
        75000,
        18000,
        50000,
        22000,
        165000,
        33.3,
        220000,
        0,
        220000,
        'aprobado',
        JSON.stringify({ notes: 'Aprobado y convertido a pedido TK-2026-003' }),
        'Aprobado. Seña ingresada por transferencia bancaria.',
        null,
        null,
        '2026-10-12'
      ],
      [
        'COT-2026-004',
        'Ing. Federico Varela',
        '+54 9 11 8899-4455',
        'Quintana 650, Vicente López',
        'Placard Vestidor 3 Puertas Corredizas Piso a Techo',
        '2026-10-04',
        '2026-10-19',
        380000,
        120000,
        220000,
        70000,
        790000,
        39.2,
        1100000,
        50000,
        1050000,
        'no_aprobado',
        JSON.stringify({ notes: 'Cotización con perfilería de aluminio reforzada y guías Ducasse' }),
        'Buscaba una opción mucho más económica de tienda retail estándar. Fuera de su presupuesto.',
        'Precio elevado / Fuera de presupuesto',
        '2026-10-06',
        null
      ],
      [
        'COT-2026-005',
        'Sofía Albarracín',
        '+54 9 11 2211-9988',
        'Gorostiaga 1850, Las Cañitas',
        'Biblioteca Modular de Pared Completa en Paraíso y Hierro',
        '2026-10-10',
        '2026-10-25',
        260000,
        45000,
        170000,
        50000,
        525000,
        42.8,
        750000,
        0,
        750000,
        'enviado',
        JSON.stringify({ notes: 'Estructura en caño estructural negro y estantes alistonados' }),
        'Enviado por WhatsApp con render y planos. Pendiente de respuesta para cierre.',
        null,
        null,
        null
      ],
      [
        'COT-2026-006',
        'Lic. Rodrigo Morales',
        '+54 9 11 7766-3322',
        'San Martín 450, Microcentro',
        'Mesa de Reuniones para Directorio 2.60m en Guatambú',
        '2026-09-20',
        '2026-10-05',
        310000,
        30000,
        190000,
        60000,
        590000,
        44.0,
        850000,
        0,
        850000,
        'no_aprobado',
        JSON.stringify({ notes: 'Requería entrega urgente en 10 días' }),
        'Necesitaba la mesa en 10 días para una inauguración de oficinas; tiempo mínimo de taller era 25 días.',
        'Tiempo de entrega demasiado largo',
        '2026-09-23',
        null
      ],
      [
        'COT-2026-007',
        'Florencia Peñaloza',
        '+54 9 11 9988-7711',
        'Thames 2100, Palermo Soho',
        'Mueble Recibidor y Perchero Nórdico con Espejo',
        '2026-09-15',
        '2026-09-30',
        65000,
        18000,
        48000,
        19000,
        150000,
        46.6,
        220000,
        0,
        220000,
        'no_aprobado',
        JSON.stringify({ notes: 'Diseño en madera maciza Paraíso con varillado' }),
        'Eligió comprar un mueble prefabricado industrial importado.',
        'Eligió otro taller / producto',
        '2026-09-18',
        null
      ]
    ];

    for (const q of defaultQuotes) {
      await runQuery(
        `INSERT INTO quotes (quote_number, client_name, client_phone, client_address, project_title, date, valid_until, materials_cost, hardware_cost, labor_cost, overhead_cost, total_cost, markup_percent, subtotal, discount_amount, final_price, status, details, notes, rejection_reason, rejected_at, approved_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        q
      );
    }
    console.log('Presupuestos iniciales con estados y motivos registrados.');
  }
}

module.exports = {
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
};
