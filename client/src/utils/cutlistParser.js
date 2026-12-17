// Parser inteligente de Listas de Corte / Despieces para Taller Katmandú
// Compatible con Polyboard (tablas con o sin encabezados, CSV delimitado por punto y coma),
// Lepton, OptiCut, Promob, Excel (.xlsx/.xls), CSV y texto copiado de tablas o PDFs

export async function parseExcelBufferToTsv(fileBuffer) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(fileBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const sheetData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  return sheetData
    .filter(row => Array.isArray(row) && row.some(cell => cell !== null && cell !== undefined && cell !== ''))
    .map(row => row.map(cell => (cell !== null && cell !== undefined ? String(cell).trim() : '')).join('\t'))
    .join('\n');
}

export function cleanText(str) {
  if (!str) return '';
  return str
    .replace(/\uFFFD/g, 'ó')
    .replace(/\?{1,2}(?=[a-z])/gi, 'ó')
    .replace(/Divis[ioó\uFFFD]+n/gi, 'División')
    .replace(/Caj[ioó\uFFFD]+n/gi, 'Cajón')
    .replace(/Uni[ioó\uFFFD]+n/gi, 'Unión')
    .replace(/Posici[ioó\uFFFD]+n/gi, 'Posición')
    .replace(/Configuraci[ioó\uFFFD]+n/gi, 'Configuración')
    .trim();
}

export function parseNumber(val) {
  if (typeof val === 'number') return val;
  if (!val) return 0;
  const clean = String(val)
    .replace(/mm/gi, '')
    .trim()
    .replace(',', '.');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

export function parseEdgebanding(val) {
  if (!val) return 'No';
  const v = String(val).trim();
  if (/^(no|none|-|0|sin|false)$/i.test(v)) return 'No';
  return v;
}

export async function parseCutlist({
  rawText = '',
  fileBuffer = null,
  defaultMaterial = 'Melamina 18mm',
  defaultThickness = 18
}) {
  // Si viene un archivo binario de Excel (.xlsx / .xls), cargar xlsx dinámicamente
  if (fileBuffer) {
    try {
      const tsvText = await parseExcelBufferToTsv(fileBuffer);
      return parseCutlistFromText(tsvText, defaultMaterial, defaultThickness);
    } catch (err) {
      return {
        success: false,
        error: 'No se pudo leer el archivo Excel: ' + err.message,
        pieces: []
      };
    }
  }

  // Si viene texto plano
  return parseCutlistFromText(rawText, defaultMaterial, defaultThickness);
}

// Detección de columnas cuando existe una fila de encabezados con nombres
export function detectColumnMapping(headerLine) {
  let delimiter = '\t';
  if (!headerLine.includes('\t')) {
    if (headerLine.includes(';')) delimiter = ';';
    else if ((headerLine.match(/,/g) || []).length >= 3) delimiter = ',';
    else delimiter = /\s{2,}|\t/;
  }

  const cols = headerLine
    .split(delimiter)
    .map(c => c.trim().toLowerCase())
    .filter(Boolean);

  const map = {
    index: -1,
    name: -1,
    length: -1,
    width: -1,
    qty: -1,
    thickness: -1,
    material: -1,
    grain: -1,
    edge_W1: -1, // Canto Izquierdo
    edge_W2: -1, // Canto Derecho
    edge_L1: -1, // Canto Superior
    edge_L2: -1  // Canto Inferior
  };

  cols.forEach((col, idx) => {
    if (/^(num|#|n°|nro|id|pos)$/i.test(col)) {
      map.index = idx;
    } else if (/ref|pieza|nombre|descrip|part|elemento|componente/i.test(col)) {
      map.name = idx;
    } else if (/alt|largo|long|height|len/i.test(col)) {
      map.length = idx;
    } else if (/anch|width|prof/i.test(col)) {
      map.width = idx;
    } else if (/cant|qty|count|unid/i.test(col) || col === 'c.') {
      map.qty = idx;
    } else if (/esp|gros|thick/i.test(col)) {
      map.thickness = idx;
    } else if (/mat|tablero|placa/i.test(col)) {
      map.material = idx;
    } else if (/fibra|veta|grain/i.test(col)) {
      map.grain = idx;
    } else if (/canto.*izq|canto.*1|canto_w1|izqu/i.test(col)) {
      map.edge_W1 = idx;
    } else if (/canto.*der|canto.*2|canto_w2|dere/i.test(col)) {
      map.edge_W2 = idx;
    } else if (/canto.*sup|canto.*3|canto_l1/i.test(col)) {
      map.edge_L1 = idx;
    } else if (/canto.*inf|canto.*4|canto_l2/i.test(col)) {
      map.edge_L2 = idx;
    }
  });

  return map;
}

// Detección automática para datos delimitados SIN fila de nombres de columnas
export function detectNoHeaderMapping(lines) {
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const line = lines[i];
    let delimiter = '\t';
    if (line.includes(';') && (line.match(/;/g) || []).length >= 2) delimiter = ';';
    else if (line.includes('\t')) delimiter = '\t';
    else if ((line.match(/,/g) || []).length >= 2) delimiter = ',';
    else continue;

    const parts = line.split(delimiter).map(p => p.trim());
    if (parts.length < 3) continue;

    // PATRÓN 1: Polyboard CSV export (Largo ; Ancho ; Cantidad ; Material ; Veta ; Nombre ; Cantos...)
    // Ej: 764.00;400.00;1;MELA_BL;0;Techo;0;0;0.00;0;0;0.00;;;;
    if (
      parseNumber(parts[0]) > 0 &&
      parseNumber(parts[1]) > 0 &&
      /^\d+$/.test(parts[2]) &&
      parts.length >= 6 &&
      isNaN(Number(parts[3])) &&
      isNaN(Number(parts[5]))
    ) {
      return {
        delimiter,
        type: 'polyboard_csv',
        map: {
          length: 0,
          width: 1,
          qty: 2,
          material: 3,
          grain: 4,
          name: 5,
          edge_L1: 6,
          edge_L2: 7,
          edge_W1: 9,
          edge_W2: 10
        }
      };
    }

    // PATRÓN 2: Nombre, Largo, Ancho, Cantidad, [Material]
    if (
      isNaN(Number(parts[0])) &&
      parseNumber(parts[1]) > 0 &&
      parseNumber(parts[2]) > 0
    ) {
      return {
        delimiter,
        type: 'name_dim_qty',
        map: {
          name: 0,
          length: 1,
          width: 2,
          qty: parts.length > 3 && /^\d+$/.test(parts[3]) ? 3 : -1,
          material: parts.length > 4 && isNaN(Number(parts[4])) ? 4 : -1,
          grain: parts.length > 5 ? 5 : -1
        }
      };
    }

    // PATRÓN 3: ID, Nombre, Largo, Ancho, Cantidad
    if (
      /^\d+$/.test(parts[0]) &&
      parts.length >= 4 &&
      isNaN(Number(parts[1])) &&
      parseNumber(parts[2]) > 0 &&
      parseNumber(parts[3]) > 0
    ) {
      return {
        delimiter,
        type: 'id_name_dim_qty',
        map: {
          index: 0,
          name: 1,
          length: 2,
          width: 3,
          qty: parts.length > 4 && /^\d+$/.test(parts[4]) ? 4 : -1,
          material: parts.length > 5 && isNaN(Number(parts[5])) ? 5 : -1
        }
      };
    }

    // PATRÓN 4: Largo, Ancho, Cantidad, Nombre
    if (
      parseNumber(parts[0]) > 0 &&
      parseNumber(parts[1]) > 0 &&
      /^\d+$/.test(parts[2]) &&
      parts.length >= 4 &&
      isNaN(Number(parts[3]))
    ) {
      return {
        delimiter,
        type: 'dim_qty_name',
        map: {
          length: 0,
          width: 1,
          qty: 2,
          name: 3
        }
      };
    }
  }

  return null;
}

export function parseCutlistFromText(rawText, defaultMaterial = 'Melamina 18mm', defaultThickness = 18) {
  if (!rawText || !rawText.trim()) {
    return {
      success: false,
      error: 'No se ha ingresado texto para procesar.',
      pieces: [],
      detectedMaterial: defaultMaterial,
      detectedThickness: defaultThickness
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      success: false,
      error: 'El texto no contiene líneas válidas.',
      pieces: [],
      detectedMaterial: defaultMaterial,
      detectedThickness: defaultThickness
    };
  }

  let detectedMaterial = defaultMaterial;
  let detectedThickness = defaultThickness;

  // 1. Detección de encabezado general de lista de corte (Estilo Polyboard / OptiCut):
  // Ej: "Lista de Corte (Dimensiones Totales) MELA_BL, 18.00"
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const line = lines[i];
    const match = line.match(/(?:Lista\s+de\s+Corte|Despiece|Cutting\s+List|Corte).*?([A-Za-z0-9_-]+(?:\s+[A-Za-z0-9_-]+)?)[,\s]+(\d+(?:[.,]\d+)?)/i);
    if (match) {
      if (match[1] && !/total|dimension/i.test(match[1])) {
        detectedMaterial = match[1].trim();
      }
      if (match[2]) {
        detectedThickness = parseFloat(match[2].replace(',', '.'));
      }
      break;
    }
  }

  // 2. Buscar si existe una fila con nombres de columnas
  let headerRowIndex = -1;
  let colMap = null;

  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const lineLower = lines[i].toLowerCase();
    const hasNameCol = /referencia|pieza|nombre|part|descrip|elemento|item/.test(lineLower);
    const hasDimCol = /altura|largo|longitud|height|length|anchura|ancho|width/.test(lineLower);

    if (hasNameCol && hasDimCol) {
      headerRowIndex = i;
      colMap = detectColumnMapping(lines[i]);
      break;
    }
  }

  // 3. Si no hay encabezados con nombres de columnas, detectar mapeo automático sin encabezados
  let noHeaderDetection = null;
  if (!colMap) {
    noHeaderDetection = detectNoHeaderMapping(lines);
  }

  const startIndex = headerRowIndex !== -1 ? headerRowIndex + 1 : 0;
  const pieces = [];

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    // Ignorar líneas divisorias, subtotales o pie de página
    if (/^[=-]{3,}$/.test(line) || /^total/i.test(line) || /^p[aá]gina/i.test(line) || /^resumen/i.test(line)) {
      continue;
    }

    // CASO A: Formato delimitado SIN encabezados (Polyboard CSV, etc.)
    if (noHeaderDetection) {
      const parts = line.split(noHeaderDetection.delimiter).map(p => p.trim());
      const m = noHeaderDetection.map;
      const length = parseNumber(parts[m.length]);
      const width = parseNumber(parts[m.width]);
      const qty = m.qty !== -1 && parts[m.qty] ? parseInt(parts[m.qty], 10) || 1 : 1;
      const rawName = m.name !== -1 && parts[m.name] ? parts[m.name] : `Pieza ${pieces.length + 1}`;
      const name = cleanText(rawName);
      const pieceMaterial = (m.material !== -1 && parts[m.material] ? parts[m.material] : detectedMaterial) || defaultMaterial;

      let grain = 'Sin veta';
      if (m.grain !== -1 && parts[m.grain]) {
        const g = parts[m.grain].toLowerCase();
        if (g === '1' || g.includes('si') || g.includes('sí') || g.includes('yes') || g.includes('largo')) {
          grain = 'A lo largo';
        }
      }

      let edge_L1 = 'No';
      let edge_L2 = 'No';
      let edge_W1 = 'No';
      let edge_W2 = 'No';

      if (noHeaderDetection.type === 'polyboard_csv') {
        // En Polyboard CSV el último campo con número suele ser el espesor del canto (ej. 0.7 o 2)
        let edgeThick = '';
        for (let idx = parts.length - 1; idx >= 11; idx--) {
          const val = parts[idx];
          if (val && /^\d+(?:[.,]\d+)?$/.test(val) && parseFloat(val) > 0) {
            edgeThick = `${val}mm`;
            break;
          }
        }
        const thickLabel = edgeThick || '2mm';
        if (parts[6] === '1') edge_L1 = thickLabel;
        if (parts[7] === '1') edge_L2 = thickLabel;
        if (parts[9] === '1') edge_W1 = thickLabel;
        if (parts[10] === '1') edge_W2 = thickLabel;
      }

      if (length > 0 && width > 0) {
        pieces.push({
          piece_name: name,
          qty,
          length: Math.round(length * 10) / 10,
          width: Math.round(width * 10) / 10,
          thickness: Math.round(detectedThickness),
          material: pieceMaterial,
          grain,
          edge_L1,
          edge_L2,
          edge_W1,
          edge_W2,
          notes: ''
        });
        continue;
      }
    }

    // CASO B: Formato con encabezado o con delimitador explícito
    let tokens = [];
    if (line.includes('\t')) {
      tokens = line.split('\t').map(t => t.trim());
    } else if (line.includes(';') && (line.match(/;/g) || []).length >= 3) {
      tokens = line.split(';').map(t => t.trim());
    } else if (colMap && colMap.name !== -1 && (line.match(/,/g) || []).length >= 3) {
      tokens = line.split(',').map(t => t.trim());
    }

    if (tokens.length >= 3 && colMap && colMap.length !== -1 && colMap.width !== -1) {
      const rawName = colMap.name !== -1 && tokens[colMap.name] ? tokens[colMap.name] : 'Pieza';
      const length = parseNumber(tokens[colMap.length]);
      const width = parseNumber(tokens[colMap.width]);
      const qty = colMap.qty !== -1 ? Math.max(1, parseInt(tokens[colMap.qty], 10) || 1) : 1;
      const thickness = colMap.thickness !== -1 ? (parseNumber(tokens[colMap.thickness]) || detectedThickness) : detectedThickness;
      const mat = colMap.material !== -1 && tokens[colMap.material] ? tokens[colMap.material] : detectedMaterial;

      let grain = 'Sin veta';
      if (colMap.grain !== -1 && tokens[colMap.grain]) {
        const g = tokens[colMap.grain].toLowerCase();
        if (g === '1' || g.includes('si') || g.includes('sí') || g.includes('yes') || g.includes('veta') || g.includes('largo')) {
          grain = 'A lo largo';
        }
      }

      const edge_W1 = colMap.edge_W1 !== -1 ? parseEdgebanding(tokens[colMap.edge_W1]) : 'No';
      const edge_W2 = colMap.edge_W2 !== -1 ? parseEdgebanding(tokens[colMap.edge_W2]) : 'No';
      const edge_L1 = colMap.edge_L1 !== -1 ? parseEdgebanding(tokens[colMap.edge_L1]) : 'No';
      const edge_L2 = colMap.edge_L2 !== -1 ? parseEdgebanding(tokens[colMap.edge_L2]) : 'No';

      if (length > 0 && width > 0) {
        pieces.push({
          piece_name: cleanText(rawName),
          qty,
          length: Math.round(length * 10) / 10,
          width: Math.round(width * 10) / 10,
          thickness: Math.round(thickness),
          material: mat,
          grain,
          edge_L1,
          edge_L2,
          edge_W1,
          edge_W2,
          notes: ''
        });
        continue;
      }
    }

    // CASO C: Heurística posicional inversa para texto con espacios (PDF/impresión)
    const rawTokens = line.split(/\s+/).filter(Boolean);
    if (rawTokens.length >= 4) {
      let rIdx = rawTokens.length - 1;
      let grain = 'Sin veta';
      let edge_W1 = 'No';
      let edge_W2 = 'No';
      let edge_L1 = 'No';
      let edge_L2 = 'No';

      const lastLower = rawTokens[rIdx].toLowerCase();
      if (['no', 'si', 'sí', 'yes', '-'].includes(lastLower)) {
        if (lastLower.includes('si') || lastLower.includes('sí') || lastLower === 'yes') {
          grain = 'A lo largo';
        }
        rIdx--;
      }

      let qty = 1;
      if (rIdx >= 0 && /^\d+$/.test(rawTokens[rIdx])) {
        qty = parseInt(rawTokens[rIdx], 10);
        rIdx--;
      }

      let width = 0;
      if (rIdx >= 0 && /^\d+(?:[.,]\d+)?$/.test(rawTokens[rIdx])) {
        width = parseNumber(rawTokens[rIdx]);
        rIdx--;
      }

      let length = 0;
      if (rIdx >= 0 && /^\d+(?:[.,]\d+)?$/.test(rawTokens[rIdx])) {
        length = parseNumber(rawTokens[rIdx]);
        rIdx--;
      }

      if (length > 0 && width > 0) {
        let leftIdx = 0;
        if (/^\d+$/.test(rawTokens[0]) && rawTokens.length > 4) {
          leftIdx = 1;
        }

        const nameTokens = rawTokens.slice(leftIdx, rIdx + 1);
        const name = nameTokens.join(' ').trim() || `Pieza ${pieces.length + 1}`;

        pieces.push({
          piece_name: cleanText(name),
          qty: Math.max(1, qty),
          length: Math.round(length * 10) / 10,
          width: Math.round(width * 10) / 10,
          thickness: Math.round(detectedThickness),
          material: detectedMaterial,
          grain,
          edge_L1,
          edge_L2,
          edge_W1,
          edge_W2,
          notes: ''
        });
      }
    }
  }

  // Si todas las piezas tienen un material detectado específico (ej: MELA_BL), asignarlo a detectedMaterial
  if (pieces.length > 0 && pieces.every(p => p.material === pieces[0].material) && pieces[0].material) {
    detectedMaterial = pieces[0].material;
  }

  return {
    success: pieces.length > 0,
    detectedMaterial,
    detectedThickness,
    piecesCount: pieces.length,
    pieces,
    error: pieces.length === 0 ? 'No se pudieron extraer piezas de la lista. Comprobá el formato ingresado.' : null
  };
}
