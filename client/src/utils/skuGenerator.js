// Motor de codificación de fábrica de muebles para Taller Katmandú (KMND)
// Genera códigos SKU estandarizados, legibles en taller y sin colisiones.

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/gi, 'n');
}

export function normalizeSku(raw) {
  return stripAccents(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
}

const COLOR_DICT = [
  ['blanco', 'BLA'],
  ['blanca', 'BLA'],
  ['negro', 'NEG'],
  ['negra', 'NEG'],
  ['jade', 'JAD'],
  ['roble', 'ROB'],
  ['paraiso', 'PAR'],
  ['dakar', 'DAK'],
  ['grafito', 'GRA'],
  ['ceniza', 'CEN'],
  ['natural', 'NAT'],
  ['crudo', 'CRU'],
  ['cruda', 'CRU'],
  ['baltico', 'BAL'],
  ['olmo', 'OLM'],
  ['nogal', 'NOG'],
  ['haya', 'HAY'],
  ['gris', 'GRI'],
  ['arena', 'ARE'],
  ['terracota', 'TER'],
  ['verde', 'VER'],
  ['azul', 'AZU'],
  ['lino', 'LIN'],
  ['wengue', 'WEN'],
  ['cedro', 'CED'],
  ['cerezo', 'CER'],
  ['fresno', 'FRE'],
  ['teka', 'TEK'],
  ['teca', 'TEK'],
  ['incoloro', 'INC'],
  ['incolora', 'INC'],
  ['transparente', 'INC'],
  ['aluminio', 'ALU'],
  ['cromo', 'CRO'],
  ['dorado', 'DOR'],
  ['bronce', 'BRO'],
  ['beige', 'BEI'],
  ['crema', 'CRE'],
  ['taupe', 'TAU'],
  ['vison', 'VIS'],
  ['humo', 'HUM'],
  ['antracita', 'ANT'],
  ['marfil', 'MAR'],
  ['petiribi', 'PET'],
  ['kiri', 'KIR'],
  ['guayubira', 'GUA'],
  ['eucalipto', 'EUC'],
  ['pino', 'PIN']
];

const BRAND_DICT = [
  ['faplac', 'FAP'],
  ['egger', 'EGG'],
  ['sadepan', 'SAD'],
  ['masisa', 'MAS'],
  ['arauco', 'ARA'],
  ['hafele', 'HAF'],
  ['blum', 'BLU'],
  ['eurohard', 'EUR'],
  ['ducasse', 'DUC'],
  ['rehau', 'REH']
];

const STOP_WORDS = new Set([
  'melamina', 'placa', 'tablero', 'mdf', 'aglomerado', 'agl', 'fibroplus', 'fondo',
  'enchapado', 'enchapada', 'multilaminado', 'fenolico', 'crudo', 'cruda', 'madera',
  'maciza', 'tapacanto', 'canto', 'pvc', 'abs', 'preencolado', 'herraje', 'corredera',
  'bisagra', 'tirador', 'manija', 'perfil', 'piston', 'pata', 'tornillo', 'cola',
  'lija', 'laca', 'barniz', 'hidrolaca', 'pintura', 'aceite', 'faplac', 'egger',
  'sadepan', 'masisa', 'arauco', 'mm', 'cm', 'mt', 'mts', 'con', 'sin', 'para', 'por',
  'de', 'del', 'la', 'el', 'en', 'x', 'un', 'par', 'rollo', 'litro', 'kg'
]);

function detectFromDict(normalizedText, dict, fallback = '') {
  for (const [keyword, code] of dict) {
    const re = new RegExp(`\\b${keyword}\\b`, 'i');
    if (re.test(normalizedText)) return code;
  }
  return fallback;
}

function detectColorCode(normalizedText) {
  const fromDict = detectFromDict(normalizedText, COLOR_DICT, '');
  if (fromDict) return fromDict;

  const words = normalizedText
    .replace(/[^a-z0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !/^\d+$/.test(w) && !STOP_WORDS.has(w));

  if (words.length > 0) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return 'STD';
}

function detectThicknessMm(name, dimensions) {
  const combined = `${name || ''} ${dimensions || ''}`;
  const mmMatches = [...combined.matchAll(/(\d+(?:[.,]\d+)?)\s*mm\b/gi)];
  if (mmMatches.length > 0) {
    const candidates = mmMatches.map(m => parseFloat(m[1].replace(',', '.'))).filter(n => !isNaN(n) && n > 0);
    const sheetThick = candidates.find(n => n <= 40);
    const chosen = sheetThick !== undefined ? sheetThick : candidates[candidates.length - 1];
    if (chosen !== undefined) {
      if (chosen < 10 && Number.isInteger(chosen)) return `0${chosen}`;
      return String(Math.round(chosen));
    }
  }
  const dimMatch = combined.match(/\d{3,4}\s*[x×]\s*\d{3,4}\s*[x×]\s*(\d+(?:[.,]\d+)?)/i);
  if (dimMatch) {
    const n = Math.round(parseFloat(dimMatch[1].replace(',', '.')));
    if (!isNaN(n) && n > 0) return n < 10 ? `0${n}` : String(n);
  }
  return '18';
}

function ensureUniqueCode(baseCode, existingCodes = []) {
  const cleanBase = normalizeSku(baseCode) || 'ITEM-001';
  const existingSet = new Set(
    (existingCodes || [])
      .filter(Boolean)
      .map(c => normalizeSku(c))
  );
  if (!existingSet.has(cleanBase)) return cleanBase;

  for (let i = 2; i <= 99; i++) {
    const candidate = `${cleanBase}-${String(i).padStart(2, '0')}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `${cleanBase}-${Date.now().toString().slice(-3)}`;
}

export function generateMaterialCode({ category = 'placas', name = '', dimensions = '' } = {}, existingCodes = []) {
  const text = stripAccents(`${name || ''} ${dimensions || ''}`).toLowerCase();
  const nameOnly = stripAccents(name || '').toLowerCase();
  let code = '';

  if (category === 'placas') {
    let base = 'MDF';
    if (/\bfibroplus\b|\bfondo\b|\bchapadur\b/i.test(text)) base = 'FIB';
    else if (/\benchapad/i.test(text)) base = 'ENC';
    else if (/\bmultilaminad|\bfenolic|\bterciad/i.test(text)) base = 'MUL';
    else if (/\baglomerad|\bagl\b/i.test(text)) base = 'AGL';
    else if (/\bcrud[oa]\b|\bdesnud/i.test(text) && !/\bmelamin/i.test(text)) base = 'CRU';
    else if (/\bmdf\b/i.test(text)) base = 'MDF';

    const brand = detectFromDict(text, BRAND_DICT, 'GEN');
    const color = detectColorCode(nameOnly);
    const thick = detectThicknessMm(name, dimensions);
    code = `PLA-${base}-${brand}-${color}-${thick}`;
  } else if (category === 'tapacantos') {
    let mat = 'PVC';
    if (/\babs\b/i.test(text)) mat = 'ABS';
    else if (/\bmelamin|\bpreencol/i.test(text)) mat = 'MEL';
    else if (/\bmadera|\bchapa\b/i.test(text)) mat = 'MAD';

    let width = '22';
    const wMatch = text.match(/\b(19|21|22|23|28|35|36|42|45|50|54)\s*mm\b|\b(22|36|45|50)\s*[x×]/i);
    if (wMatch) width = wMatch[1] || wMatch[2];

    let esp = '045';
    const eMatch = text.match(/\b(0[.,]45|0[.,]4|0[.,]5|0[.,]8|1[.,]0|1|2[.,]0|2|3[.,]0|3)\s*mm\b|[x×]\s*(0[.,]45|0[.,]4|0[.,]5|0[.,]8|1|2|3)\b/i);
    if (eMatch) {
      const val = parseFloat((eMatch[1] || eMatch[2]).replace(',', '.'));
      if (!isNaN(val)) {
        esp = String(Math.round(val * 100)).padStart(3, '0');
      }
    }
    const color = detectColorCode(nameOnly);
    code = `TPC-${mat}-${width}-${esp}-${color}`;
  } else if (category === 'maderas') {
    const speciesDict = [
      ['paraiso', 'PAR'],
      ['petiribi', 'PET'],
      ['kiri', 'KIR'],
      ['pino', 'PIN'],
      ['eucalipto', 'EUC'],
      ['guayubira', 'GUA'],
      ['cedro', 'CED'],
      ['lenga', 'LEN'],
      ['roble', 'ROB'],
      ['lapacho', 'LAP'],
      ['alamo', 'ALA'],
      ['fresno', 'FRE'],
      ['nogal', 'NOG'],
      ['incienso', 'INC']
    ];
    const species = detectFromDict(text, speciesDict, detectColorCode(nameOnly));
    let fmt = 'TAB';
    if (/\bliston/i.test(text)) fmt = 'LIS';
    else if (/\btirante/i.test(text)) fmt = 'TIR';
    else if (/\bviga/i.test(text)) fmt = 'VIG';
    else if (/\bvarilla/i.test(text)) fmt = 'VAR';
    else if (/\balistonad|\btablero/i.test(text)) fmt = 'ALB';

    let med = '1P';
    const crossMatch = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
    const inchMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:"|pulg|p\b)/i);
    if (crossMatch) {
      med = `${crossMatch[1].replace(/[.,]/g, '')}X${crossMatch[2].replace(/[.,]/g, '')}`;
    } else if (inchMatch) {
      med = `${inchMatch[1].replace(/[.,]/g, '')}P`;
    } else {
      const mmM = text.match(/(\d+)\s*mm/i);
      if (mmM) med = `${mmM[1]}MM`;
    }
    code = `MAD-${species}-${fmt}-${med}`;
  } else if (category === 'herrajes') {
    let grp = 'ACC';
    let tipo = 'STD';
    let det = '';

    if (/\bcorredera|\bguia\b/i.test(text)) {
      grp = 'COR';
      if (/\boculta|\bsubmont/i.test(text)) tipo = 'OCU';
      else if (/\btelescop/i.test(text)) tipo = 'TEL';
      else if (/\bz\b|\bcomun/i.test(text)) tipo = 'COM';
      else tipo = 'TEL';
      const lenM = text.match(/\b(250|300|350|400|450|500|550|600)(?:\s*mm)?\b|\b(25|30|35|40|45|50|55|60)\s*cm\b/i);
      if (lenM) det = lenM[1] ? lenM[1] : String(Number(lenM[2]) * 10);
    } else if (/\bbisagra/i.test(text)) {
      grp = 'BIS';
      tipo = /\bfreno|\bsuave|\bsoft/i.test(text) ? 'FRN' : 'CAZ';
      if (/\bsuper\s*codo|\b180/i.test(text)) det = 'SCD';
      else if (/\bcodo|\bsemi/i.test(text)) det = 'COD';
      else if (/\brecta/i.test(text)) det = 'REC';
      else det = '35';
    } else if (/\btirador|\bmanija|\bperfil|\bgola|\bjota/i.test(text)) {
      grp = 'TIR';
      tipo = /\bperfil|\bgola|\bjota/i.test(text) ? 'PER' : 'MAN';
      if (/\bgola/i.test(text)) det = 'GOLA';
      else {
        const m = text.match(/\b(96|128|160|192|224|256|320|3000)(?:\s*mm)?\b/i);
        det = m ? m[1] : detectColorCode(nameOnly);
      }
    } else if (/\bpiston|\belevabl|\bbrazo/i.test(text)) {
      grp = 'PIS';
      tipo = /\bgas/i.test(text) ? 'GAS' : 'ELE';
      const nM = text.match(/(\d{2,3})\s*n\b/i);
      det = nM ? `${nM[1]}N` : '100N';
    } else if (/\bpata|\bregaton|\brueda|\bpatin/i.test(text)) {
      grp = 'PAT';
      tipo = /\brueda/i.test(text) ? 'RUE' : /\bregaton|\bpatin/i.test(text) ? 'REG' : 'PAT';
      const hM = text.match(/\b(\d{2,3})(?:\s*(?:mm|cm))?\b/i);
      det = hM ? hM[1] : 'STD';
    } else if (/\bminifix|\bescuadra|\bsoporte|\bperno|\bherraje\s*fij/i.test(text)) {
      grp = 'FIJ';
      if (/\bminifix/i.test(text)) tipo = 'MIN';
      else if (/\bescuadra/i.test(text)) tipo = 'ESC';
      else if (/\bsoporte/i.test(text)) tipo = 'SOP';
      else tipo = 'FIJ';
      const m = text.match(/\b(\d{1,3})\s*mm\b/i);
      det = m ? m[1] : '18';
    } else if (/\bcerradura|\bpasador|\biman|\btraba/i.test(text)) {
      grp = 'CER';
      tipo = /\biman/i.test(text) ? 'IMA' : /\bpasador/i.test(text) ? 'PAS' : 'CER';
      det = 'STD';
    } else {
      tipo = detectColorCode(nameOnly);
      const m = text.match(/\b(\d{2,4})\b/);
      det = m ? m[1] : '';
    }

    code = det ? `HER-${grp}-${tipo}-${det}` : `HER-${grp}-${tipo}`;
  } else if (category === 'acabados') {
    let tipo = 'LAC';
    if (/\bhidrolaca/i.test(text)) tipo = 'BAR';
    else if (/\bbarniz/i.test(text)) tipo = 'BAR';
    else if (/\bfondo|\bprimer|\bimprim/i.test(text)) tipo = 'FON';
    else if (/\baceite|\bcera/i.test(text)) tipo = 'ACE';
    else if (/\btinta|\bentonador/i.test(text)) tipo = 'TIN';
    else if (/\besmalte|\bpintura/i.test(text)) tipo = 'ESM';
    else if (/\bsellador/i.test(text)) tipo = 'SEL';
    else if (/\bmasilla/i.test(text)) tipo = 'MAS';

    let base = 'PU';
    if (/\bhidro|\bagua/i.test(text)) base = 'HID';
    else if (/\bnitro/i.test(text)) base = 'NIT';
    else if (/\bacril/i.test(text)) base = 'ACR';
    else if (/\bteca|\bteka|\blino/i.test(text)) base = 'TEK';
    else if (/\bpoli|\bpu\b/i.test(text)) base = 'PU';

    let sheen = '';
    if (/\bsatin/i.test(text)) sheen = 'SAT';
    else if (/\bsemimate|\bsemi/i.test(text)) sheen = 'SEM';
    else if (/\bmate/i.test(text)) sheen = 'MAT';
    else if (/\bbrill/i.test(text)) sheen = 'BRI';

    const color = detectColorCode(nameOnly);
    code = sheen ? `ACA-${tipo}-${base}-${sheen}-${color}` : `ACA-${tipo}-${base}-${color}`;
  } else {
    let sub = 'INS';
    if (/\btornillo|\bautorrosc|\bfix\b/i.test(text)) sub = 'TOR';
    else if (/\bcola/i.test(text)) sub = 'COL';
    else if (/\badhesiv|\bcemento|\bpegamento|\bfana/i.test(text)) sub = 'ADH';
    else if (/\blija/i.test(text)) sub = 'LIJ';
    else if (/\btarugo|\bespiga/i.test(text)) sub = 'TAR';
    else if (/\bgrapa|\bclavo/i.test(text)) sub = 'CLA';
    else if (/\bsilicona|\bsellador/i.test(text)) sub = 'SIL';
    else if (/\bcinta/i.test(text)) sub = 'CIN';

    let spec = '';
    const dimM = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
    const dGrade = text.match(/\b(d[234])\b/i);
    const gritM = text.match(/\b(?:grano|g|#)?\s*(60|80|100|120|150|180|220|240|320|400)\b/i);
    if (dimM) {
      const a = dimM[1].includes('.') || dimM[1].includes(',')
        ? dimM[1].replace(/[.,]/g, '')
        : (Number(dimM[1]) < 10 ? `${dimM[1]}0` : dimM[1]);
      spec = `${a}X${dimM[2].replace(/[.,]/g, '')}`;
    } else if (dGrade) {
      spec = dGrade[1].toUpperCase();
    } else if (sub === 'LIJ' && gritM) {
      spec = gritM[1];
    } else {
      spec = detectColorCode(nameOnly);
    }
    code = `CON-${sub}-${spec}`;
  }

  return ensureUniqueCode(code, existingCodes);
}

const PRODUCT_TYPE_RULES = [
  [/tocadisco|vinilo|bandeja/i, 'TOC'],
  [/rack|vajillero|aparador|bahut|bahiut|tv\b|tele/i, 'RCK'],
  [/escritorio|oficina|home\s*office/i, 'ESC'],
  [/biblioteca|estanteria|repisa|librero/i, 'BIB'],
  [/alacena/i, 'ALA'],
  [/bajomesada|bajo\s*mesada|cocina|isla/i, 'COC'],
  [/placard|placares|vestidor|ropero/i, 'PLC'],
  [/vanitory|bano|lavabo/i, 'VAN'],
  [/comoda|cajonera|mesa\s*de\s*luz|mesita\s*de\s*luz|chifonier/i, 'COM'],
  [/mesa|ratona|comedor|desayunador/i, 'MES'],
  [/cama|respaldo|dormitorio/i, 'CAM'],
  [/banco|banqueta|silla|recibidor/i, 'BAN']
];

export function detectProductTypeCode(name = '', category = '') {
  const combined = stripAccents(`${name || ''} ${category || ''}`).toLowerCase();
  for (const [regex, code] of PRODUCT_TYPE_RULES) {
    if (regex.test(combined)) return code;
  }
  return 'MED';
}

export function generateProductCode({ category = '', name = '' } = {}, existingCodes = []) {
  const typeCode = detectProductTypeCode(name, category);
  const prefix = `KM-${typeCode}-`;
  const normalizedExisting = (existingCodes || []).map(c => normalizeSku(c));

  let maxNum = 0;
  const re = new RegExp(`^KM-${typeCode}-(\\d{1,4})(?:-|$)`);
  for (const code of normalizedExisting) {
    const m = code.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  }

  const nextNum = String(maxNum + 1).padStart(3, '0');
  return ensureUniqueCode(`${prefix}${nextNum}`, existingCodes);
}

export function formatClientCode(id) {
  const num = parseInt(id, 10);
  if (!num || isNaN(num)) return 'CLI-0000';
  return `CLI-${String(num).padStart(4, '0')}`;
}

export const SKU_GUIDE_MATERIALS = [
  { family: 'Placas', format: 'PLA-[BASE]-[MARCA]-[COLOR]-[ESP]', example: 'PLA-MDF-FAP-JAD-18' },
  { family: 'Tapacantos', format: 'TPC-[MAT]-[ANCHO]-[ESP]-[COLOR]', example: 'TPC-PVC-22-045-JAD' },
  { family: 'Maderas', format: 'MAD-[ESPECIE]-[FORMATO]-[MED]', example: 'MAD-PAR-TAB-1P' },
  { family: 'Herrajes', format: 'HER-[GRUPO]-[TIPO]-[MED]', example: 'HER-COR-TEL-450' },
  { family: 'Acabados', format: 'ACA-[TIPO]-[BASE]-[BRILLO]-[COL]', example: 'ACA-LAC-PU-SAT-BLA' },
  { family: 'Consumibles', format: 'CON-[SUBTIPO]-[ESPEC]', example: 'CON-TOR-40X50' }
];

export const SKU_GUIDE_PRODUCTS = [
  { type: 'TOC', desc: 'Tocadiscos / Vinilos', example: 'KM-TOC-001' },
  { type: 'RCK', desc: 'Rack TV / Vajillero', example: 'KM-RCK-001' },
  { type: 'MES', desc: 'Mesas / Ratonas', example: 'KM-MES-001' },
  { type: 'ESC', desc: 'Escritorios', example: 'KM-ESC-001' },
  { type: 'BIB', desc: 'Bibliotecas / Repisas', example: 'KM-BIB-001' },
  { type: 'COC / ALA', desc: 'Cocina / Alacena', example: 'KM-COC-001' },
  { type: 'PLC / VAN', desc: 'Placard / Vanitory', example: 'KM-PLC-001' },
  { type: 'COM / MED', desc: 'Cómoda / A Medida', example: 'KM-MED-001' }
];
