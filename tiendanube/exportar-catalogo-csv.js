#!/usr/bin/env node
/**
 * Exportador de Catálogo de Taller Katmandú (SQLite) -> CSV oficial de Tiendanube (Argentina)
 *
 * Uso:
 *   node tiendanube/exportar-catalogo-csv.js
 *   node tiendanube/exportar-catalogo-csv.js --output=./mi-export.csv
 *
 * Lee la tabla `products` desde `data/taller_katmandu.db` y genera un archivo CSV
 * UTF-8 compatible con Productos > Lista de productos > Exportar e importar en Tiendanube.
 */

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const dbPath = process.env.APP_DATA_DIR
  ? path.join(process.env.APP_DATA_DIR, 'taller_katmandu.db')
  : path.join(__dirname, '..', 'data', 'taller_katmandu.db');

const outArg = process.argv.find((arg) => arg.startsWith('--output='));
const outputPath = outArg
  ? path.resolve(outArg.replace('--output=', ''))
  : path.join(__dirname, 'productos-tiendanube-export.csv');

const HEADERS = [
  'Identificador de URL',
  'Nombre',
  'Categorías',
  'Nombre de propiedad 1',
  'Valor de propiedad 1',
  'Nombre de propiedad 2',
  'Valor de propiedad 2',
  'Nombre de propiedad 3',
  'Valor de propiedad 3',
  'Precio',
  'Precio promocional',
  'Peso (kg)',
  'Alto (cm)',
  'Ancho (cm)',
  'Profundidad (cm)',
  'Stock',
  'SKU',
  'Código de barras',
  'Mostrar en tienda',
  'Envío sin cargo',
  'Descripción',
  'Tags',
  'Título para SEO',
  'Descripción para SEO',
  'Marca',
  'Producto físico',
  'MPN (Número de pieza del fabricante)',
  'Sexo',
  'Rango de edad',
  'Costo',
];

function stripAccents(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/gi, 'n');
}

function slugify(str = '') {
  return stripAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function csvEscape(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Intenta extraer Alto, Ancho/Largo y Profundidad (en cm) de textos como:
 * "Alto 850 x Ancho 1400 x Profundidad 600 mm"
 */
function parseDimensionsToCm(dimText = '') {
  const text = String(dimText || '');
  const isMm = /\bmm\b/i.test(text);
  const divisor = isMm ? 10 : 1;

  const extract = (regex) => {
    const m = text.match(regex);
    if (!m) return '';
    const num = Number(m[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num / divisor) : '';
  };

  const alto = extract(/alto\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  const ancho = extract(/(?:ancho|largo)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  const prof = extract(/prof(?:undidad)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);

  return { alto, ancho, prof };
}

function buildDescription(prod) {
  const parts = [];
  if (prod.description) parts.push(prod.description.trim());
  if (prod.dimensions) parts.push(`Medidas: ${prod.dimensions.trim()}.`);
  parts.push('Fabricación artesanal a pedido en Taller Katmandú (KMND).');
  parts.push('¿Necesitás otra medida o madera? Escribinos por WhatsApp y te cotizamos a medida.');
  return parts.join('\n\n');
}

function buildTags(prod) {
  const words = new Set();
  [prod.category, prod.name].forEach((field) => {
    stripAccents(field || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !['con', 'para', 'del', 'las', 'los', 'una'].includes(w))
      .forEach((w) => words.add(w));
  });
  words.add('mueble a medida');
  words.add('carpinteria');
  return Array.from(words).slice(0, 10).join(', ');
}

if (!fs.existsSync(dbPath)) {
  console.error(`No se encontró la base de datos en: ${dbPath}`);
  console.error('Iniciá primero la app de Taller Katmandú al menos una vez o usá tiendanube/productos-tiendanube-kmnd.csv.');
  process.exit(1);
}

const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);

db.all('SELECT * FROM products ORDER BY id ASC', [], (err, rows) => {
  if (err) {
    console.error('Error al leer la tabla products:', err.message);
    process.exit(1);
  }

  const lines = [HEADERS.map(csvEscape).join(',')];

  rows.forEach((prod) => {
    const slug = slugify(prod.name || prod.code || `producto-${prod.id}`);
    const { alto, ancho, prof } = parseDimensionsToCm(prod.dimensions);
    const seoTitle = `${stripAccents(prod.name || '')} | Taller Katmandu`.slice(0, 70);
    const seoDesc = stripAccents(prod.description || `${prod.name} fabricado a pedido por Taller Katmandu.`).slice(0, 155);
    const price = Number(prod.sale_price) > 0 ? Number(prod.sale_price).toFixed(2).replace(/\.00$/, '') : '';
    const cost = Number(prod.base_cost) > 0 ? Number(prod.base_cost).toFixed(2).replace(/\.00$/, '') : '';

    const row = [
      slug,                           // Identificador de URL
      prod.name || '',                // Nombre
      prod.category || 'Muebles',     // Categorías
      '',                             // Nombre de propiedad 1
      '',                             // Valor de propiedad 1
      '',                             // Nombre de propiedad 2
      '',                             // Valor de propiedad 2
      '',                             // Nombre de propiedad 3
      '',                             // Valor de propiedad 3
      price,                          // Precio
      '',                             // Precio promocional
      '',                             // Peso (kg) — completar según mueble
      alto,                           // Alto (cm)
      ancho,                          // Ancho (cm)
      prof,                           // Profundidad (cm)
      3,                              // Stock inicial sugerido (fabricación a pedido)
      prod.code || `KMND-${prod.id}`, // SKU
      '',                             // Código de barras
      'SI',                           // Mostrar en tienda
      'NO',                           // Envío sin cargo
      buildDescription(prod),         // Descripción
      buildTags(prod),                // Tags (sin tildes)
      seoTitle,                       // Título para SEO (sin tildes)
      seoDesc,                        // Descripción para SEO
      'Taller Katmandú',              // Marca
      'SI',                           // Producto físico
      '',                             // MPN
      '',                             // Sexo
      'Adulto',                       // Rango de edad
      cost,                           // Costo interno
    ];

    lines.push(row.map(csvEscape).join(','));
  });

  // UTF-8 con BOM para compatibilidad directa con Excel y Tiendanube
  fs.writeFileSync(outputPath, '\uFEFF' + lines.join('\r\n'), 'utf8');
  console.log(`Exportación completada: ${rows.length} productos guardados en ${outputPath}`);
  db.close();
});
