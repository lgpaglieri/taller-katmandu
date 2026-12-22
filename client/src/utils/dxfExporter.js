// Exportador DXF (AutoCAD R12/2000 compatible) para Router CNC / Aspire / VCarve
// Genera capas separadas por operación (Contorno, Perforaciones Cara A/B por diámetro, Cantos, Ranuras y Etiquetas).

function dxfLine(x1, y1, x2, y2, layer) {
  return [
    '0', 'LINE',
    '8', layer,
    '10', x1.toFixed(2),
    '20', y1.toFixed(2),
    '30', '0.0',
    '11', x2.toFixed(2),
    '21', y2.toFixed(2),
    '31', '0.0',
  ].join('\n');
}

function dxfRect(x, y, w, h, layer) {
  return [
    dxfLine(x, y, x + w, y, layer),
    dxfLine(x + w, y, x + w, y + h, layer),
    dxfLine(x + w, y + h, x, y + h, layer),
    dxfLine(x, y + h, x, y, layer),
  ].join('\n');
}

function dxfCircle(cx, cy, radius, layer) {
  return [
    '0', 'CIRCLE',
    '8', layer,
    '10', cx.toFixed(2),
    '20', cy.toFixed(2),
    '30', '0.0',
    '40', radius.toFixed(2),
  ].join('\n');
}

function dxfText(x, y, height, text, layer) {
  const safeText = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
  return [
    '0', 'TEXT',
    '8', layer,
    '10', x.toFixed(2),
    '20', y.toFixed(2),
    '30', '0.0',
    '40', height.toFixed(2),
    '1', safeText,
  ].join('\n');
}

function buildPieceEntities(piece, machining, offsetX = 0, offsetY = 0) {
  const entities = [];
  const L = piece.length;
  const W = piece.width;

  // Contorno exterior de la placa
  entities.push(dxfRect(offsetX, offsetY, L, W, 'CONTORNO'));

  // Etiqueta identificatoria
  const labelH = Math.max(8, Math.min(18, Math.min(L, W) * 0.05));
  entities.push(
    dxfText(
      offsetX + 10,
      offsetY + W + 12,
      labelH,
      `${piece.code} - ${piece.name} (${L}x${W}x${piece.thickness}mm)`,
      'ETIQUETAS'
    )
  );

  // Perforaciones
  const holes = machining?.holes || [];
  holes.forEach((h) => {
    const cx = offsetX + h.u;
    const cy = offsetY + h.v;
    const r = Math.max(1.5, (Number(h.diameter) || 5) / 2);

    if (h.face === 'cara_a' || h.face === 'cara_b') {
      const faceTag = h.face === 'cara_a' ? 'CARA_A' : 'CARA_B';
      const layer = `PERF_${faceTag}_D${Math.round(h.diameter)}_P${String(h.depth).replace('.', '_')}`;
      entities.push(dxfCircle(cx, cy, r, layer));
    } else {
      // Perforación de canto: marcar con círculo pequeño en el borde + línea guía
      entities.push(dxfCircle(cx, cy, r, `CANTO_D${Math.round(h.diameter)}`));
    }
  });

  // Ranuras
  const grooves = machining?.grooves || [];
  grooves.forEach((g) => {
    const halfW = (Number(g.width) || 4) / 2;
    const isHoriz = Math.abs(g.v2 - g.v1) <= Math.abs(g.u2 - g.u1);
    const layer = `RANURA_${g.face.toUpperCase()}_A${Math.round(g.width)}_P${Math.round(g.depth)}`;
    if (isHoriz) {
      const x1 = offsetX + Math.min(g.u1, g.u2);
      const y1 = offsetY + g.v1 - halfW;
      entities.push(dxfRect(x1, y1, Math.abs(g.u2 - g.u1), g.width, layer));
    } else {
      const x1 = offsetX + g.u1 - halfW;
      const y1 = offsetY + Math.min(g.v1, g.v2);
      entities.push(dxfRect(x1, y1, g.width, Math.abs(g.v2 - g.v1), layer));
    }
  });

  return entities;
}

function wrapDxf(entities) {
  return [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS',
    '70', '4', // 4 = Milímetros
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
    ...entities,
    '0', 'ENDSEC',
    '0', 'EOF',
    '',
  ].join('\n');
}

export function generatePieceDxf(piece, machining) {
  return wrapDxf(buildPieceEntities(piece, machining, 0, 0));
}

export function generateAssemblyDxf(pieces, machiningsByPiece) {
  const entities = [];
  const gap = 80;
  let curX = 0;
  let curY = 0;
  let rowMaxH = 0;
  const maxRowWidth = 2800;

  pieces.forEach((piece) => {
    if (curX > 0 && curX + piece.length > maxRowWidth) {
      curX = 0;
      curY += rowMaxH + gap + 40;
      rowMaxH = 0;
    }
    entities.push(...buildPieceEntities(piece, machiningsByPiece[piece.id], curX, curY));
    curX += piece.length + gap;
    if (piece.width > rowMaxH) rowMaxH = piece.width;
  });

  return wrapDxf(entities);
}

export function downloadTextFile(filename, content, mimeType = 'application/dxf') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
