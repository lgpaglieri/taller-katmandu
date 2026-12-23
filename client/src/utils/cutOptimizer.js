// Optimizador de Corte 2D para Placas de Carpintería
// Guillotina multi-estrategia y multi-material:
// Agrupa las piezas por tipo de melamina / material y evalúa 24 combinaciones
// para hallar el layout más eficiente para cada tipo de placa de forma independiente.
//
// Dimensiones de estrategia:
//   - 6 ordenamientos de piezas
//   - 2 splits de guillotina (eje mayor / eje menor)
//   - 2 criterios de scoring de encaje (Best-Short-Side / Best-Long-Side)
//
// Total: 6 × 2 × 2 = 24 combinaciones evaluadas por material.
// Las piezas de distinto material o melamina se asignan a placas separadas.

// ─── Algoritmo de empaquetado guillotina (un pase) ──────────────────────────

function guillotinePack({
  pieces,           // Piezas ordenadas y expandidas por qty
  usableWidth,
  usableHeight,
  sheetWidth,
  sheetHeight,
  trimMargin,
  kerf,
  splitPreferLong,  // true = partir eje mayor, false = partir eje menor
  scoreMode         // 'short_side' | 'long_side'
}) {
  const sheets = [];

  function createNewSheet() {
    return {
      index: sheets.length + 1,
      width: sheetWidth,
      height: sheetHeight,
      usableWidth,
      usableHeight,
      trimMargin,
      placedPieces: [],
      freeRects: [
        { x: trimMargin, y: trimMargin, width: usableWidth, height: usableHeight }
      ]
    };
  }

  function calcScore(rect, pw, ph) {
    if (scoreMode === 'long_side') {
      return Math.max(rect.width - pw, rect.height - ph);
    }
    return Math.min(rect.width - pw, rect.height - ph);
  }

  function splitRect(chosenRect, pw, ph) {
    const remWidth  = chosenRect.width  - (pw + kerf);
    const remHeight = chosenRect.height - (ph + kerf);
    const newRects  = [];

    const useHorizFirst = splitPreferLong
      ? chosenRect.height > chosenRect.width
      : chosenRect.width  > chosenRect.height;

    if (remWidth > 0 && remHeight > 0) {
      if (useHorizFirst) {
        newRects.push({ x: chosenRect.x, y: chosenRect.y + ph + kerf, width: chosenRect.width, height: remHeight });
        newRects.push({ x: chosenRect.x + pw + kerf, y: chosenRect.y, width: remWidth, height: ph });
      } else {
        newRects.push({ x: chosenRect.x + pw + kerf, y: chosenRect.y, width: remWidth, height: chosenRect.height });
        newRects.push({ x: chosenRect.x, y: chosenRect.y + ph + kerf, width: pw, height: remHeight });
      }
    } else if (remWidth > 0) {
      newRects.push({ x: chosenRect.x + pw + kerf, y: chosenRect.y, width: remWidth, height: chosenRect.height });
    } else if (remHeight > 0) {
      newRects.push({ x: chosenRect.x, y: chosenRect.y + ph + kerf, width: chosenRect.width, height: remHeight });
    }

    return newRects;
  }

  for (const piece of pieces) {
    let placed = false;

    for (const sheet of sheets) {
      let bestRectIndex = -1;
      let bestScore     = Infinity;
      let bestRotated   = false;

      for (let i = 0; i < sheet.freeRects.length; i++) {
        const rect = sheet.freeRects[i];

        // Opción A: Sin rotar
        if (piece.length <= rect.width && piece.width <= rect.height) {
          const s = calcScore(rect, piece.length, piece.width);
          if (s < bestScore) { bestScore = s; bestRectIndex = i; bestRotated = false; }
        }

        // Opción B: Rotada 90° (sólo si la pieza tiene permitido girar)
        if (piece.canRotate && piece.width <= rect.width && piece.length <= rect.height) {
          const s = calcScore(rect, piece.width, piece.length);
          if (s < bestScore) { bestScore = s; bestRectIndex = i; bestRotated = true; }
        }
      }

      if (bestRectIndex !== -1) {
        const chosenRect = sheet.freeRects[bestRectIndex];
        const pw = bestRotated ? piece.width  : piece.length;
        const ph = bestRotated ? piece.length : piece.width;

        sheet.placedPieces.push({ ...piece, x: chosenRect.x, y: chosenRect.y, placedWidth: pw, placedHeight: ph, isRotated: bestRotated });
        sheet.freeRects.splice(bestRectIndex, 1, ...splitRect(chosenRect, pw, ph));
        sheet.freeRects.sort((a, b) => (b.width * b.height) - (a.width * a.height));
        placed = true;
        break;
      }
    }

    if (!placed) {
      const newSheet = createNewSheet();
      const rect     = newSheet.freeRects[0];

      let pw = piece.length;
      let ph = piece.width;
      let rotated = false;

      // Intentar encajar rotada si no entra en posición normal
      if ((pw > rect.width || ph > rect.height) && piece.canRotate) {
        if (piece.width <= rect.width && piece.length <= rect.height) {
          pw = piece.width; ph = piece.length; rotated = true;
        } else {
          console.warn(`Pieza "${piece.name}" (${piece.length}×${piece.width}) excede la placa.`);
        }
      }

      // Intentar rotar aunque quepa normal si mejora el encaje
      if (!rotated && piece.canRotate) {
        const scoreNormal  = calcScore(rect, pw, ph);
        const scoreRotated = piece.width <= rect.width && piece.length <= rect.height
          ? calcScore(rect, piece.width, piece.length) : Infinity;
        if (scoreRotated < scoreNormal) {
          pw = piece.width; ph = piece.length; rotated = true;
        }
      }

      newSheet.placedPieces.push({ ...piece, x: rect.x, y: rect.y, placedWidth: pw, placedHeight: ph, isRotated: rotated });
      newSheet.freeRects.splice(0, 1, ...splitRect(rect, pw, ph));
      newSheet.freeRects.sort((a, b) => (b.width * b.height) - (a.width * a.height));
      sheets.push(newSheet);
    }
  }

  return sheets;
}

// ─── Definición de estrategias ────────────────────────────────────────────────

const SORT_STRATEGIES = [
  {
    id: 'area_desc',
    label: 'Área ↓ (mayor primero)',
    fn: (a, b) => b.area - a.area
  },
  {
    id: 'area_asc',
    label: 'Área ↑ (menor primero)',
    fn: (a, b) => a.area - b.area
  },
  {
    id: 'max_side_desc',
    label: 'Lado mayor ↓',
    fn: (a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width) || b.area - a.area
  },
  {
    id: 'min_side_desc',
    label: 'Lado menor ↓',
    fn: (a, b) => Math.min(b.length, b.width) - Math.min(a.length, a.width) || b.area - a.area
  },
  {
    id: 'length_desc',
    label: 'Largo ↓',
    fn: (a, b) => b.length - a.length || b.width - a.width
  },
  {
    id: 'width_desc',
    label: 'Ancho ↓',
    fn: (a, b) => b.width - a.width || b.length - a.length
  },
];

const SPLIT_STRATEGIES = [
  { id: 'split_long',  label: 'Split Mayor', splitPreferLong: true  },
  { id: 'split_short', label: 'Split Menor', splitPreferLong: false },
];

const SCORE_MODES = [
  { id: 'short_side', label: 'BSSF' }, // Best Short Side Fit
  { id: 'long_side',  label: 'BLSF' }, // Best Long Side Fit
];

// ─── Optimización de un grupo homogéneo de piezas (Mismo Material) ───────────

function optimizeSingleMaterialGroup({
  material,
  pieces,
  sheetWidth,
  sheetHeight,
  usableWidth,
  usableHeight,
  trimMargin,
  kerf,
  singleSheetArea
}) {
  const totalPiecesArea = pieces.reduce((s, p) => s + p.area / 1_000_000, 0);

  let bestSheets = null;
  let bestScore  = Infinity;
  let bestMeta   = null;
  const allResults = [];

  for (const sortStrat of SORT_STRATEGIES) {
    const sortedPieces = [...pieces].sort(sortStrat.fn);

    for (const splitStrat of SPLIT_STRATEGIES) {
      for (const scoreMode of SCORE_MODES) {
        const sheets = guillotinePack({
          pieces:    sortedPieces,
          usableWidth,
          usableHeight,
          sheetWidth,
          sheetHeight,
          trimMargin,
          kerf,
          splitPreferLong: splitStrat.splitPreferLong,
          scoreMode:       scoreMode.id
        });

        const totalSheetsArea   = sheets.length * singleSheetArea;
        const wasteArea         = Math.max(0, totalSheetsArea - totalPiecesArea);
        const efficiencyPercent = totalSheetsArea > 0
          ? Math.round((totalPiecesArea / totalSheetsArea) * 1000) / 10
          : 0;

        const score = sheets.length * 1_000_000 + wasteArea;

        allResults.push({
          label:             `${sortStrat.label} + ${splitStrat.label} + ${scoreMode.label}`,
          sortId:            sortStrat.id,
          splitId:           splitStrat.id,
          scoreModeId:       scoreMode.id,
          sheets,
          sheetCount:        sheets.length,
          efficiencyPercent,
          wasteArea:         Math.round(wasteArea * 100) / 100,
          score
        });

        if (score < bestScore) {
          bestScore  = score;
          bestSheets = sheets;
          bestMeta   = {
            label:             `${sortStrat.label} + ${splitStrat.label} + ${scoreMode.label}`,
            sortId:            sortStrat.id,
            splitId:           splitStrat.id,
            scoreModeId:       scoreMode.id,
            sheetCount:        sheets.length,
            efficiencyPercent,
          };
        }
      }
    }
  }

  const totalSheetsArea   = bestSheets.length * singleSheetArea;
  const wasteArea         = Math.max(0, totalSheetsArea - totalPiecesArea);
  const efficiencyPercent = totalSheetsArea > 0
    ? Math.round((totalPiecesArea / totalSheetsArea) * 1000) / 10
    : 0;
  const wastePercent = Math.round((100 - efficiencyPercent) * 10) / 10;

  // Asignar el material a cada placa de este grupo
  bestSheets.forEach((sheet, sIdx) => {
    sheet.material = material;
    sheet.materialSheetIndex = sIdx + 1;
    sheet.totalSheetsForMaterial = bestSheets.length;
  });

  // Retazos útiles de este material (≥ 400×300 mm)
  const usefulScraps = [];
  bestSheets.forEach((sheet, sheetIdx) => {
    sheet.freeRects.forEach(rect => {
      if ((rect.width >= 400 && rect.height >= 300) || (rect.width >= 300 && rect.height >= 400)) {
        usefulScraps.push({
          sheetIndex: sheetIdx + 1,
          material,
          width:  Math.round(rect.width),
          height: Math.round(rect.height),
          areaM2: Math.round((rect.width * rect.height / 1_000_000) * 100) / 100
        });
      }
    });
  });

  return {
    material,
    sheetCount:         bestSheets.length,
    sheets:             bestSheets,
    piecesCount:        pieces.length,
    totalPiecesArea:    Math.round(totalPiecesArea * 100) / 100,
    totalSheetsArea:    Math.round(totalSheetsArea * 100) / 100,
    wasteArea:          Math.round(wasteArea * 100) / 100,
    efficiencyPercent,
    wastePercent,
    usefulScraps,
    strategiesCompared: allResults.length,
    bestStrategy:       bestMeta,
    strategiesSummary:  allResults.sort((a, b) => a.score - b.score).map(r => ({
      label:             r.label,
      sheetCount:        r.sheetCount,
      efficiencyPercent: r.efficiencyPercent,
      wasteAreaM2:       r.wasteArea,
      isBest:            r.score === bestScore
    }))
  };
}

// ─── Helpers para piezas fuera de plano de corte (madera maciza / no melamina) ─

export function isPieceExcludedFromCutPlan(piece) {
  return Boolean(
    piece?.exclude_from_cutplan ||
    piece?.material_type === 'madera_maciza' ||
    piece?.material_type === 'no_placa'
  );
}

export function getPieceMaterialType(piece) {
  if (piece?.material_type === 'madera_maciza') return 'madera_maciza';
  if (piece?.material_type === 'no_placa') return 'no_placa';
  if (piece?.exclude_from_cutplan) return 'madera_maciza';
  return 'placa';
}

export function getPieceExclusionLabel(piece) {
  const kind = getPieceMaterialType(piece);
  if (kind === 'madera_maciza') return 'Madera maciza';
  if (kind === 'no_placa') return 'Otro / No placa';
  return 'Placa (Corte 2D)';
}

// ─── Función principal exportada (Multi-Material y Multi-Estrategia) ──────────

export function optimizeCutlist({
  sheetWidth        = 2750,
  sheetHeight       = 1830,
  kerf              = 4,
  trimMargin        = 10,
  allowRotation     = true,
  rotationOverrides = {},  // { [originalIndex]: true|false }
  pieces            = []
}) {
  const usableWidth     = sheetWidth  - trimMargin * 2;
  const usableHeight    = sheetHeight - trimMargin * 2;
  const singleSheetArea = (sheetWidth * sheetHeight) / 1_000_000; // m²

  // 1. Separar piezas excluidas (madera maciza / no melamina) y desglosar piezas de placa por cantidad
  const basePieces = [];
  const excludedPieces = [];
  pieces.forEach((p, idx) => {
    const qty      = parseInt(p.qty, 10) || 1;
    const l        = Math.max(Number(p.length) || 0, 10);
    const w        = Math.max(Number(p.width)  || 0, 10);
    const matName  = (p.material || 'Melamina 18mm').trim();

    if (isPieceExcludedFromCutPlan(p)) {
      excludedPieces.push({
        originalIndex:  idx,
        name:           p.piece_name || `Pieza ${idx + 1}`,
        qty,
        length:         l,
        width:          w,
        thickness:      Number(p.thickness) || 18,
        material:       matName,
        material_type:  getPieceMaterialType(p),
        exclusionLabel: getPieceExclusionLabel(p)
      });
      return;
    }

    const hasGrain = p.grain && /veta|largo/i.test(p.grain);

    let canRotate;
    if (rotationOverrides && rotationOverrides[idx] !== undefined) {
      canRotate = Boolean(rotationOverrides[idx]);
    } else if (rotationOverrides && rotationOverrides[String(idx)] !== undefined) {
      canRotate = Boolean(rotationOverrides[String(idx)]);
    } else {
      canRotate = allowRotation && !hasGrain;
    }

    for (let i = 0; i < qty; i++) {
      basePieces.push({
        id:            `${idx}-${i}`,
        originalIndex: idx,
        name:          p.piece_name || `Pieza ${idx + 1}`,
        length:        l,
        width:         w,
        thickness:     Number(p.thickness) || 18,
        area:          l * w,
        material:      matName,
        grain:         p.grain || 'Sin veta',
        edge_L1:       p.edge_L1,
        edge_L2:       p.edge_L2,
        edge_W1:       p.edge_W1,
        edge_W2:       p.edge_W2,
        hasGrain,
        canRotate
      });
    }
  });

  if (basePieces.length === 0) {
    return {
      sheetCount: 0, 
      sheets: [], 
      totalPieces: 0,
      totalPiecesArea: 0, 
      totalSheetsArea: 0, 
      wasteArea: 0,
      efficiencyPercent: 0, 
      wastePercent: 0, 
      usefulScraps: [],
      rotatedCount: 0, 
      grainLockedCount: 0,
      strategiesCompared: 0, 
      bestStrategy: null, 
      strategiesSummary: [],
      materialGroups: [],
      availableMaterials: [],
      excludedPieces,
      excludedUnitsCount: excludedPieces.reduce((sum, p) => sum + (p.qty || 1), 0),
      settings: { sheetWidth, sheetHeight, kerf, trimMargin }
    };
  }

  // 2. Agrupar piezas por tipo de melamina / material
  const piecesByMaterial = {};
  basePieces.forEach(p => {
    const key = p.material;
    if (!piecesByMaterial[key]) {
      piecesByMaterial[key] = [];
    }
    piecesByMaterial[key].push(p);
  });

  // 3. Optimizar cada grupo de material independientemente
  const materialGroups = [];
  const allSheets = [];
  let globalIndex = 1;

  for (const [matName, groupPieces] of Object.entries(piecesByMaterial)) {
    const groupResult = optimizeSingleMaterialGroup({
      material: matName,
      pieces: groupPieces,
      sheetWidth,
      sheetHeight,
      usableWidth,
      usableHeight,
      trimMargin,
      kerf,
      singleSheetArea
    });

    // Asignar el índice secuencial global a cada placa
    groupResult.sheets.forEach(sheet => {
      sheet.index = globalIndex++;
      allSheets.push(sheet);
    });

    materialGroups.push(groupResult);
  }

  // 4. Estadísticas globales consolidadas
  const totalPiecesArea   = basePieces.reduce((s, p) => s + p.area / 1_000_000, 0);
  const totalSheetsArea   = allSheets.length * singleSheetArea;
  const wasteArea         = Math.max(0, totalSheetsArea - totalPiecesArea);
  const efficiencyPercent = totalSheetsArea > 0
    ? Math.round((totalPiecesArea / totalSheetsArea) * 1000) / 10
    : 0;
  const wastePercent = Math.round((100 - efficiencyPercent) * 10) / 10;

  // Contar piezas giradas vs. bloqueadas por veta
  let rotatedCount    = 0;
  let grainLockedCount = 0;
  basePieces.forEach(p => { 
    if (!p.canRotate && p.grain && /veta|largo/i.test(p.grain)) grainLockedCount++; 
  });
  allSheets.forEach(sheet => {
    sheet.placedPieces.forEach(p => { 
      if (p.isRotated) rotatedCount++; 
    });
  });

  const usefulScraps = materialGroups.flatMap(g => g.usefulScraps);
  const availableMaterials = materialGroups.map(g => g.material);

  return {
    sheetCount:         allSheets.length,
    sheets:             allSheets,
    totalPieces:        basePieces.length,
    totalPiecesArea:    Math.round(totalPiecesArea * 100) / 100,
    totalSheetsArea:    Math.round(totalSheetsArea * 100) / 100,
    wasteArea:          Math.round(wasteArea * 100) / 100,
    efficiencyPercent,
    wastePercent,
    usefulScraps,
    rotatedCount,
    grainLockedCount,
    materialGroups,
    availableMaterials,
    excludedPieces,
    excludedUnitsCount: excludedPieces.reduce((sum, p) => sum + (p.qty || 1), 0),
    // Compatibilidad con resumen de estrategias
    strategiesCompared: materialGroups.reduce((s, g) => s + g.strategiesCompared, 0),
    bestStrategy:       materialGroups[0]?.bestStrategy || null,
    strategiesSummary:  materialGroups[0]?.strategiesSummary || [],
    settings: { sheetWidth, sheetHeight, kerf, trimMargin }
  };
}
