import React from 'react';

export const HOLE_STYLE = {
  bisagra_cazoleta: { stroke: '#15803d', fill: '#dcfce7', label: 'Bisagra', short: 'Bisagra' },
  minifix_tambor:   { stroke: '#b45309', fill: '#fef3c7', label: 'Tambor Minifix', short: 'Tambor' },
  minifix_perno:    { stroke: '#c2410c', fill: '#ffedd5', label: 'Perno Minifix', short: 'Perno' },
  minifix_canto:    { stroke: '#ea580c', fill: '#ffedd5', label: 'Canto Minifix', short: 'Canto Minifix' },
  tarugo:           { stroke: '#7c2d12', fill: '#fde68a', label: 'Tarugo', short: 'Tarugo' },
  sistema_32:       { stroke: '#0284c7', fill: '#e0f2fe', label: 'Sist. 32', short: 'Sist. 32' },
  bisagra_base:     { stroke: '#16a34a', fill: '#dcfce7', label: 'Base Bisagra', short: 'Base Bisagra' },
  corredera:        { stroke: '#ea580c', fill: '#ffedd5', label: 'Corredera', short: 'Corredera' },
  tornillo:         { stroke: '#475569', fill: '#e2e8f0', label: 'Tornillo', short: 'Tornillo' },
};

const DIM_COLOR = '#0f172a';
const DIM_MUTED = '#64748b';
const EXT_COLOR = '#94a3b8';
const CENTERLINE_COLOR = '#cbd5e1';

function r1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

export function fmtMm(n) {
  const v = r1(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, '');
}

/**
 * Determina qué caras tienen mecanizados reales y en qué cara conviene mostrar los cantos perforados.
 * Si una pieza solo mecaniza Cara B (ej. Techo, Estante Fijo, Faja, Zócalo), los cantos se dibujan sobre Cara B
 * para no generar una Cara A vacía redundante.
 */
export function getPieceActiveFaces(machining) {
  const holes = machining?.holes || [];
  const grooves = machining?.grooves || [];
  const hasFaceA = holes.some(h => h.face === 'cara_a') || grooves.some(g => g.face === 'cara_a');
  const hasFaceB = holes.some(h => h.face === 'cara_b') || grooves.some(g => g.face === 'cara_b');
  const hasEdge = holes.some(h => h.face.startsWith('canto_'));

  const edgeHostFace = !hasFaceA && hasFaceB ? 'cara_b' : 'cara_a';
  const showCaraA = hasFaceA || (hasEdge && edgeHostFace === 'cara_a') || (!hasFaceA && !hasFaceB);
  const showCaraB = hasFaceB;

  const activeFaces = [];
  if (showCaraA) activeFaces.push('cara_a');
  if (showCaraB) activeFaces.push('cara_b');

  return { hasFaceA, hasFaceB, hasEdge, edgeHostFace, activeFaces };
}

/**
 * Convierte la posición de una perforación en cotas legibles desde los bordes más cercanos.
 */
export function formatHoleCotas(hole, piece) {
  const L = Math.max(10, Number(piece?.length) || 100);
  const W = Math.max(10, Number(piece?.width) || 100);
  const u = r1(hole.u);
  const v = r1(hole.v);

  let cotaLargo;
  if (hole.face === 'canto_A1') {
    cotaLargo = 'En Canto A1 (Izq.)';
  } else if (hole.face === 'canto_A2') {
    cotaLargo = 'En Canto A2 (Der.)';
  } else {
    const dLeft = r1(u);
    const dRight = r1(L - u);
    cotaLargo = dLeft <= dRight
      ? `${fmtMm(dLeft)} mm desde Izq. (A1)`
      : `${fmtMm(dRight)} mm desde Der. (A2)`;
  }

  let cotaAncho;
  if (hole.face === 'canto_L1') {
    cotaAncho = 'En Canto L1 (Inf.)';
  } else if (hole.face === 'canto_L2') {
    cotaAncho = 'En Canto L2 (Sup.)';
  } else {
    const dBot = r1(v);
    const dTop = r1(W - v);
    cotaAncho = dBot <= dTop
      ? `${fmtMm(dBot)} mm desde Inf. (L1)`
      : `${fmtMm(dTop)} mm desde Sup. (L2)`;
  }

  return { cotaLargo, cotaAncho };
}

/**
 * Convierte una ranura en cotas legibles desde los bordes más cercanos.
 */
export function formatGrooveCotas(groove, piece) {
  const L = Math.max(10, Number(piece?.length) || 100);
  const W = Math.max(10, Number(piece?.width) || 100);
  const isHoriz = Math.abs(groove.v2 - groove.v1) <= Math.abs(groove.u2 - groove.u1);

  if (isHoriz) {
    const vCenter = r1((groove.v1 + groove.v2) / 2);
    const dBot = r1(vCenter);
    const dTop = r1(W - vCenter);
    const cotaAncho = dBot <= dTop
      ? `${fmtMm(dBot)} mm desde Inf. (L1)`
      : `${fmtMm(dTop)} mm desde Sup. (L2)`;
    const span = r1(Math.abs(groove.u2 - groove.u1));
    const cotaLargo = Math.abs(span - L) <= 2
      ? `Pasante (${fmtMm(span)} mm)`
      : `Tramo ${fmtMm(span)} mm`;
    return { cotaLargo, cotaAncho };
  }

  const uCenter = r1((groove.u1 + groove.u2) / 2);
  const dLeft = r1(uCenter);
  const dRight = r1(L - uCenter);
  const cotaLargo = dLeft <= dRight
    ? `${fmtMm(dLeft)} mm desde Izq. (A1)`
    : `${fmtMm(dRight)} mm desde Der. (A2)`;
  const span = r1(Math.abs(groove.v2 - groove.v1));
  const cotaAncho = Math.abs(span - W) <= 2
    ? `Pasante (${fmtMm(span)} mm)`
    : `Tramo ${fmtMm(span)} mm`;
  return { cotaLargo, cotaAncho };
}

function dedupeValues(values, tol = 0.6) {
  const sorted = [...values].sort((a, b) => a - b);
  const out = [];
  for (const val of sorted) {
    if (out.length === 0 || Math.abs(val - out[out.length - 1]) > tol) {
      out.push(r1(val));
    }
  }
  return out;
}

function sameValueSet(a, b, tol = 0.8) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > tol) return false;
  }
  return true;
}

/**
 * Construye segmentos de cota en cadena (entre bordes y centros),
 * omitiendo el tramo sobrante cuando todos los mecanizados se concentran junto a un solo borde,
 * y agrupando secuencias repetitivas apretadas (ej. "2×32") para máxima legibilidad.
 */
function buildChainSegments(positions, totalSpan, axisScale) {
  const valid = dedupeValues(
    positions.filter(p => p > 0.5 && p < totalSpan - 0.5)
  );
  if (valid.length === 0) return { points: [], segments: [] };

  const minPos = valid[0];
  const maxPos = valid[valid.length - 1];

  const nearStartOnly = maxPos <= totalSpan * 0.35;
  const nearEndOnly = minPos >= totalSpan * 0.65;

  let anchors;
  if (nearStartOnly) {
    anchors = [0, ...valid];
  } else if (nearEndOnly) {
    anchors = [...valid, totalSpan];
  } else {
    anchors = [0, ...valid, totalSpan];
  }

  const rawSteps = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const start = anchors[i];
    const end = anchors[i + 1];
    const delta = r1(end - start);
    if (delta <= 0.4) continue;
    rawSteps.push({
      start,
      end,
      delta,
      isEdgeStart: i === 0 && start === 0,
      isEdgeEnd: i === anchors.length - 2 && end === totalSpan,
    });
  }

  const segments = [];
  let i = 0;
  while (i < rawSteps.length) {
    const cur = rawSteps[i];
    const isInterior = !cur.isEdgeStart && !cur.isEdgeEnd;
    if (isInterior && cur.delta * axisScale < 30) {
      let j = i + 1;
      while (
        j < rawSteps.length &&
        !rawSteps[j].isEdgeEnd &&
        Math.abs(rawSteps[j].delta - cur.delta) <= 0.6
      ) {
        j++;
      }
      const count = j - i;
      if (count >= 2) {
        segments.push({
          start: cur.start,
          end: rawSteps[j - 1].end,
          value: r1(rawSteps[j - 1].end - cur.start),
          label: `${count}×${fmtMm(cur.delta)}`,
          collapsedCount: count,
          stepValue: cur.delta,
        });
        i = j;
        continue;
      }
    }
    segments.push({
      start: cur.start,
      end: cur.end,
      value: cur.delta,
      label: fmtMm(cur.delta),
      collapsedCount: 1,
    });
    i++;
  }

  const extSet = [];
  segments.forEach(s => {
    extSet.push(s.start, s.end);
  });
  const points = dedupeValues(extSet, 0.3);

  return { points, segments };
}

/**
 * Resuelve colisiones 1D en una fila (tier) manteniendo las etiquetas estrictamente dentro de [minBound, maxBound]
 * mediante relajación bidireccional (nunca se desbordan fuera del borde de la placa).
 */
function relaxTier1D(items, minBound, maxBound, minGap) {
  if (items.length === 0) return;
  items.sort((a, b) => a.labelPx - b.labelPx);

  // Pasada hacia adelante
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const minPos = minBound + it.halfW;
    if (it.labelPx < minPos) it.labelPx = minPos;
    if (i > 0) {
      const prev = items[i - 1];
      const needed = prev.labelPx + prev.halfW + minGap + it.halfW;
      if (it.labelPx < needed) it.labelPx = needed;
    }
  }

  // Pasada hacia atrás para acotar dentro de maxBound (empuja suavemente hacia arriba/izquierda si hace falta)
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const maxPos = maxBound - it.halfW;
    if (it.labelPx > maxPos) it.labelPx = maxPos;
    if (i < items.length - 1) {
      const next = items[i + 1];
      const allowed = next.labelPx - next.halfW - minGap - it.halfW;
      if (it.labelPx > allowed) it.labelPx = allowed;
    }
  }

  // Re-asegurar minBound por si la fila está al máximo límite físico
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const minPos = minBound + it.halfW;
    if (it.labelPx < minPos) it.labelPx = minPos;
    if (i > 0) {
      const prev = items[i - 1];
      const needed = prev.labelPx + prev.halfW + Math.max(2, minGap - 2) + it.halfW;
      if (it.labelPx < needed) it.labelPx = needed;
    }
  }
}

/**
 * Distribuye etiquetas de cota en hasta 3 niveles (tier 0 sobre línea, tier 1 y tier 2 escalonados)
 * manteniendo TODAS las etiquetas dentro de los límites seguros [minBound, maxBound].
 */
function layoutDimensionLabels(items, minBound, maxBound, minGap = 5, charWidth = 6.0) {
  const sorted = [...items]
    .sort((a, b) => a.anchorPx - b.anchorPx)
    .map(it => ({
      ...it,
      halfW: (it.text.length * charWidth + 9) / 2,
      labelPx: it.anchorPx,
      tier: 0,
    }));

  const tiers = [[], [], []];
  const tierEnds = [-Infinity, -Infinity, -Infinity];

  sorted.forEach((it) => {
    const fitsInsideSpan = it.spanPx === undefined || it.spanPx >= it.halfW * 2 + 5;
    let chosen = -1;

    if (fitsInsideSpan && it.anchorPx - it.halfW >= tierEnds[0] + minGap) {
      chosen = 0;
    } else if (it.anchorPx - it.halfW >= tierEnds[1] + minGap) {
      chosen = 1;
    } else if (it.anchorPx - it.halfW >= tierEnds[2] + minGap) {
      chosen = 2;
    } else {
      // Elegir entre tier 1 y tier 2 el que tenga menos congestión acumulada
      chosen = tierEnds[1] <= tierEnds[2] ? 1 : 2;
    }

    it.tier = chosen;
    tiers[chosen].push(it);
    tierEnds[chosen] = Math.max(tierEnds[chosen], it.anchorPx + it.halfW);
  });

  // Relajar cada nivel escalonado dentro de los límites seguros del plano
  relaxTier1D(tiers[0], minBound, maxBound, minGap);
  relaxTier1D(tiers[1], minBound, maxBound, minGap);
  relaxTier1D(tiers[2], minBound, maxBound, minGap);

  return sorted;
}

/**
 * Renderiza una cadena horizontal de cotas (arriba o abajo de la placa).
 */
function HorizontalChainDimension({
  segments,
  points,
  mapX,
  boardEdgeY,
  dimY,
  direction, // -1 (arriba) | +1 (abajo)
  tickId,
  minBoundX,
  maxBoundX,
}) {
  if (!segments.length) return null;

  const firstX = mapX(segments[0].start);
  const lastX = mapX(segments[segments.length - 1].end);

  const labelItems = layoutDimensionLabels(
    segments.map((seg, idx) => {
      const x1 = mapX(seg.start);
      const x2 = mapX(seg.end);
      return {
        id: idx,
        anchorPx: (x1 + x2) / 2,
        spanPx: Math.abs(x2 - x1),
        text: seg.label,
        seg,
      };
    }),
    minBoundX,
    maxBoundX,
    5,
    6.1
  );

  return (
    <g className="machining-dim-h">
      {points.map((p, idx) => {
        const px = mapX(p);
        return (
          <line
            key={`ext-h-${idx}`}
            x1={px}
            y1={boardEdgeY + direction * 3}
            x2={px}
            y2={dimY + direction * 5}
            stroke={EXT_COLOR}
            strokeWidth="0.85"
          />
        );
      })}

      <line x1={firstX} y1={dimY} x2={lastX} y2={dimY} stroke={DIM_COLOR} strokeWidth="1.05" />

      {points.map((p, idx) => {
        const px = mapX(p);
        return (
          <line
            key={`tick-h-${tickId}-${idx}`}
            x1={px - 3.4}
            y1={dimY + 3.4}
            x2={px + 3.4}
            y2={dimY - 3.4}
            stroke={DIM_COLOR}
            strokeWidth="1.3"
          />
        );
      })}

      {labelItems.map((it) => {
        const yOffset = it.tier === 0 ? 0 : direction * (it.tier === 1 ? 16 : 31);
        const textY = dimY + yOffset;
        const rectW = it.halfW * 2;
        return (
          <g key={`lbl-h-${it.id}`}>
            {it.tier > 0 && (
              <line
                x1={it.anchorPx}
                y1={dimY}
                x2={it.labelPx}
                y2={textY - direction * 6}
                stroke={DIM_MUTED}
                strokeWidth="0.75"
              />
            )}
            <rect
              x={it.labelPx - it.halfW}
              y={textY - 6.5}
              width={rectW}
              height={13}
              rx="2.5"
              fill="#ffffff"
              fillOpacity="0.96"
            />
            <text
              x={it.labelPx}
              y={textY + 3.4}
              fontSize="10"
              fontWeight="800"
              fill={DIM_COLOR}
              textAnchor="middle"
              fontFamily="ui-monospace, monospace"
            >
              {it.text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Renderiza una cadena vertical de cotas (izquierda o derecha de la placa).
 */
function VerticalChainDimension({
  segments,
  points,
  mapY,
  boardEdgeX,
  dimX,
  direction, // -1 (izquierda) | +1 (derecha)
  tickId,
  minBoundY,
  maxBoundY,
}) {
  if (!segments.length) return null;

  const ys = segments.flatMap(s => [mapY(s.start), mapY(s.end)]);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const labelItems = layoutDimensionLabels(
    segments.map((seg, idx) => {
      const y1 = mapY(seg.start);
      const y2 = mapY(seg.end);
      return {
        id: idx,
        anchorPx: (y1 + y2) / 2,
        spanPx: Math.abs(y2 - y1),
        text: seg.label,
        seg,
      };
    }),
    minBoundY,
    maxBoundY,
    5,
    6.1
  );

  return (
    <g className="machining-dim-v">
      {points.map((p, idx) => {
        const py = mapY(p);
        return (
          <line
            key={`ext-v-${idx}`}
            x1={boardEdgeX + direction * 3}
            y1={py}
            x2={dimX + direction * 5}
            y2={py}
            stroke={EXT_COLOR}
            strokeWidth="0.85"
          />
        );
      })}

      <line x1={dimX} y1={minY} x2={dimX} y2={maxY} stroke={DIM_COLOR} strokeWidth="1.05" />

      {points.map((p, idx) => {
        const py = mapY(p);
        return (
          <line
            key={`tick-v-${tickId}-${idx}`}
            x1={dimX - 3.4}
            y1={py + 3.4}
            x2={dimX + 3.4}
            y2={py - 3.4}
            stroke={DIM_COLOR}
            strokeWidth="1.3"
          />
        );
      })}

      {labelItems.map((it) => {
        const xOffset = it.tier === 0 ? 0 : direction * (it.tier === 1 ? 17 : 33);
        const textX = dimX + xOffset;
        const rectW = it.halfW * 2;
        return (
          <g key={`lbl-v-${it.id}`}>
            {it.tier > 0 && (
              <line
                x1={dimX}
                y1={it.anchorPx}
                x2={textX - direction * 6}
                y2={it.labelPx}
                stroke={DIM_MUTED}
                strokeWidth="0.75"
              />
            )}
            <g transform={`translate(${textX}, ${it.labelPx}) rotate(-90)`}>
              <rect
                x={-it.halfW}
                y={-6.5}
                width={rectW}
                height={13}
                rx="2.5"
                fill="#ffffff"
                fillOpacity="0.96"
              />
              <text
                x={0}
                y={3.4}
                fontSize="10"
                fontWeight="800"
                fill={DIM_COLOR}
                textAnchor="middle"
                fontFamily="ui-monospace, monospace"
              >
                {it.text}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Renderiza cotas progresivas desde el borde de referencia (acotado acumulado / cinta métrica).
 */
function HorizontalEdgeDimension({
  positions,
  totalSpan,
  mapX,
  boardEdgeY,
  dimY,
  direction,
  minBoundX,
  maxBoundX,
}) {
  const valid = dedupeValues(positions.filter(p => p > 0.5 && p < totalSpan - 0.5));
  if (!valid.length) return null;

  const fromRight = valid[0] >= totalSpan * 0.65;
  const refEdge = fromRight ? totalSpan : 0;

  const allPts = dedupeValues([refEdge, ...valid], 0.3);
  const labelItems = layoutDimensionLabels(
    valid.map((p, idx) => ({
      id: idx,
      anchorPx: mapX(p),
      text: fmtMm(Math.abs(p - refEdge)),
      pos: p,
    })),
    minBoundX,
    maxBoundX,
    5,
    6.1
  );

  const lineStart = mapX(Math.min(...allPts));
  const lineEnd = mapX(Math.max(...allPts));

  return (
    <g className="machining-dim-edge-h">
      <line
        x1={mapX(refEdge)}
        y1={boardEdgeY + direction * 3}
        x2={mapX(refEdge)}
        y2={dimY + direction * 5}
        stroke={DIM_COLOR}
        strokeWidth="1.15"
      />
      <circle cx={mapX(refEdge)} cy={dimY} r="2.7" fill="#ffffff" stroke={DIM_COLOR} strokeWidth="1.35" />
      <text
        x={mapX(refEdge) + (fromRight ? 9 : -9)}
        y={dimY + 3.2}
        fontSize="9"
        fontWeight="800"
        fill={DIM_MUTED}
        textAnchor={fromRight ? 'start' : 'end'}
        fontFamily="ui-monospace, monospace"
      >
        0
      </text>

      <line x1={lineStart} y1={dimY} x2={lineEnd} y2={dimY} stroke={DIM_COLOR} strokeWidth="0.95" />

      {labelItems.map((it) => {
        const px = it.anchorPx;
        const tipY = dimY + direction * (it.tier === 0 ? 14 : it.tier === 1 ? 28 : 42);
        return (
          <g key={`eh-${it.id}`}>
            <line
              x1={px}
              y1={boardEdgeY + direction * 3}
              x2={px}
              y2={dimY}
              stroke={EXT_COLOR}
              strokeWidth="0.85"
            />
            <circle cx={px} cy={dimY} r="2.2" fill={DIM_COLOR} />
            <line
              x1={px}
              y1={dimY}
              x2={it.labelPx}
              y2={tipY - direction * 6}
              stroke={DIM_MUTED}
              strokeWidth="0.75"
            />
            <rect
              x={it.labelPx - it.halfW}
              y={tipY - 6.5}
              width={it.halfW * 2}
              height={13}
              rx="2.5"
              fill="#ffffff"
              fillOpacity="0.96"
            />
            <text
              x={it.labelPx}
              y={tipY + 3.4}
              fontSize="10"
              fontWeight="800"
              fill={DIM_COLOR}
              textAnchor="middle"
              fontFamily="ui-monospace, monospace"
            >
              {it.text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function VerticalEdgeDimension({
  positions,
  totalSpan,
  mapY,
  boardEdgeX,
  dimX,
  direction,
  minBoundY,
  maxBoundY,
}) {
  const valid = dedupeValues(positions.filter(p => p > 0.5 && p < totalSpan - 0.5));
  if (!valid.length) return null;

  const fromTop = valid[0] >= totalSpan * 0.65;
  const refEdge = fromTop ? totalSpan : 0;

  const allPts = dedupeValues([refEdge, ...valid], 0.3);
  const labelItems = layoutDimensionLabels(
    valid.map((p, idx) => ({
      id: idx,
      anchorPx: mapY(p),
      text: fmtMm(Math.abs(p - refEdge)),
      pos: p,
    })),
    minBoundY,
    maxBoundY,
    5,
    6.1
  );

  const ys = allPts.map(mapY);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return (
    <g className="machining-dim-edge-v">
      <line
        x1={boardEdgeX + direction * 3}
        y1={mapY(refEdge)}
        x2={dimX + direction * 5}
        y2={mapY(refEdge)}
        stroke={DIM_COLOR}
        strokeWidth="1.15"
      />
      <circle cx={dimX} cy={mapY(refEdge)} r="2.7" fill="#ffffff" stroke={DIM_COLOR} strokeWidth="1.35" />
      <text
        x={dimX}
        y={mapY(refEdge) + (fromTop ? -8 : 13)}
        fontSize="9"
        fontWeight="800"
        fill={DIM_MUTED}
        textAnchor="middle"
        fontFamily="ui-monospace, monospace"
      >
        0
      </text>

      <line x1={dimX} y1={minY} x2={dimX} y2={maxY} stroke={DIM_COLOR} strokeWidth="0.95" />

      {labelItems.map((it) => {
        const py = it.anchorPx;
        const tipX = dimX + direction * (it.tier === 0 ? 15 : it.tier === 1 ? 30 : 45);
        return (
          <g key={`ev-${it.id}`}>
            <line
              x1={boardEdgeX + direction * 3}
              y1={py}
              x2={dimX}
              y2={py}
              stroke={EXT_COLOR}
              strokeWidth="0.85"
            />
            <circle cx={dimX} cy={py} r="2.2" fill={DIM_COLOR} />
            <line
              x1={dimX}
              y1={py}
              x2={tipX - direction * 6}
              y2={it.labelPx}
              stroke={DIM_MUTED}
              strokeWidth="0.75"
            />
            <g transform={`translate(${tipX}, ${it.labelPx}) rotate(-90)`}>
              <rect
                x={-it.halfW}
                y={-6.5}
                width={it.halfW * 2}
                height={13}
                rx="2.5"
                fill="#ffffff"
                fillOpacity="0.96"
              />
              <text
                x={0}
                y={3.4}
                fontSize="10"
                fontWeight="800"
                fill={DIM_COLOR}
                textAnchor="middle"
                fontFamily="ui-monospace, monospace"
              >
                {it.text}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Encuentra un punto limpio a lo largo de un canto (evitando agujeros de canto) para ubicar la etiqueta L1/L2/A1/A2.
 */
function pickCleanFraction(occupiedFractions, candidates = [0.24, 0.76, 0.38, 0.62, 0.14, 0.86, 0.5]) {
  let best = candidates[0];
  let bestDist = -1;
  for (const cand of candidates) {
    let minD = Infinity;
    for (const occ of occupiedFractions) {
      minD = Math.min(minD, Math.abs(cand - occ));
    }
    if (minD > bestDist) {
      bestDist = minD;
      best = cand;
    }
  }
  return best;
}

/**
 * Renderiza un plano técnico 2D acotado en SVG para una cara de una pieza + indicadores de cantos perforados.
 * Todas las posiciones de herrajes y mecanizados se indican mediante líneas de cota técnicas (sin coordenadas X,Y).
 */
export default function MachiningBlueprintSvg({
  piece,
  machining,
  face = 'cara_a', // 'cara_a' | 'cara_b'
  showDimensions = true,
  showCoordLabels, // compatibilidad hacia atrás
  dimensionMode = 'chain', // 'chain' (cotas en cadena) | 'edge' (cotas acumuladas desde borde)
  compact = false,
}) {
  if (!piece) return null;

  const dimsEnabled = showCoordLabels !== undefined ? showCoordLabels : showDimensions;

  const L = Math.max(10, Number(piece.length) || 100);
  const W = Math.max(10, Number(piece.width) || 100);

  const { edgeHostFace } = getPieceActiveFaces(machining);
  const faceHoles = (machining?.holes || []).filter(h => h.face === face);
  const edgeHoles = (machining?.holes || []).filter(h => h.face.startsWith('canto_'));
  const visibleEdgeHoles = face === edgeHostFace ? edgeHoles : [];
  const faceGrooves = (machining?.grooves || []).filter(g => g.face === face);

  // Partición estricta por mitad (< 50% vs >= 50%) para no duplicar filas centrales en ambos lados opuestos
  const uBottomCandidates = [];
  const uTopCandidates = [];
  const vLeftCandidates = [];
  const vRightCandidates = [];

  faceHoles.forEach((h) => {
    if (h.v < W * 0.5) uBottomCandidates.push(h.u);
    else uTopCandidates.push(h.u);

    if (h.u < L * 0.5) vLeftCandidates.push(h.v);
    else vRightCandidates.push(h.v);
  });

  visibleEdgeHoles.forEach((h) => {
    if (h.face === 'canto_L1') uBottomCandidates.push(h.u);
    else if (h.face === 'canto_L2') uTopCandidates.push(h.u);
    else if (h.face === 'canto_A1') vLeftCandidates.push(h.v);
    else if (h.face === 'canto_A2') vRightCandidates.push(h.v);
  });

  faceGrooves.forEach((g) => {
    const isHoriz = Math.abs(g.v2 - g.v1) <= Math.abs(g.u2 - g.u1);
    if (isHoriz) {
      const vc = (g.v1 + g.v2) / 2;
      vRightCandidates.push(vc);
    } else {
      const uc = (g.u1 + g.u2) / 2;
      uBottomCandidates.push(uc);
    }
  });

  const uBotUnique = dedupeValues(uBottomCandidates.filter(p => p > 0.5 && p < L - 0.5));
  const uTopUnique = dedupeValues(uTopCandidates.filter(p => p > 0.5 && p < L - 0.5));
  const vLeftUnique = dedupeValues(vLeftCandidates.filter(p => p > 0.5 && p < W - 0.5));
  const vRightUnique = dedupeValues(vRightCandidates.filter(p => p > 0.5 && p < W - 0.5));

  // Evitar duplicar exactamente las mismas cotas en lados opuestos
  let showTopDimU = [];
  let showBotDimU = [];
  if (uBotUnique.length > 0 && uTopUnique.length > 0) {
    if (sameValueSet(uBotUnique, uTopUnique)) {
      showBotDimU = uBotUnique;
    } else {
      showBotDimU = uBotUnique;
      showTopDimU = uTopUnique;
    }
  } else if (uBotUnique.length > 0) {
    showBotDimU = uBotUnique;
  } else if (uTopUnique.length > 0) {
    showTopDimU = uTopUnique;
  }

  let showLeftDimV = [];
  let showRightDimV = [];
  if (vLeftUnique.length > 0 && vRightUnique.length > 0) {
    if (sameValueSet(vLeftUnique, vRightUnique)) {
      showRightDimV = vRightUnique;
    } else {
      showLeftDimV = vLeftUnique;
      showRightDimV = vRightUnique;
    }
  } else if (vLeftUnique.length > 0) {
    showLeftDimV = vLeftUnique;
  } else if (vRightUnique.length > 0) {
    showRightDimV = vRightUnique;
  }

  const hasInnerTop = dimsEnabled && showTopDimU.length > 0;
  const hasInnerBot = dimsEnabled && showBotDimU.length > 0;
  const hasInnerLeft = dimsEnabled && showLeftDimV.length > 0;
  const hasInnerRight = dimsEnabled && showRightDimV.length > 0;

  // Leyenda visual completa (con envoltura en 2 filas si hace falta, sin recortar ítems)
  const legendEntries = [];
  const seenLegend = new Set();
  faceHoles.forEach((h) => {
    const key = `${h.type}_${h.diameter}_${h.depth}`;
    if (!seenLegend.has(key)) {
      seenLegend.add(key);
      const count = faceHoles.filter(x => x.type === h.type && x.diameter === h.diameter && x.depth === h.depth).length;
      const st = HOLE_STYLE[h.type] || { stroke: '#334155', fill: '#e2e8f0', short: h.type };
      legendEntries.push({
        key,
        type: h.type,
        stroke: st.stroke,
        fill: st.fill,
        text: `${count}× ${st.short} Ø${fmtMm(h.diameter)}×${fmtMm(h.depth)}`,
      });
    }
  });
  if (visibleEdgeHoles.length > 0) {
    const edgeGroups = new Map();
    visibleEdgeHoles.forEach((h) => {
      const k = `edge_${h.diameter}_${h.depth}`;
      edgeGroups.set(k, (edgeGroups.get(k) || 0) + 1);
    });
    edgeGroups.forEach((count, k) => {
      const [, dia, dep] = k.split('_');
      legendEntries.push({
        key: k,
        type: 'edge_marker',
        stroke: '#ea580c',
        fill: '#ffedd5',
        text: `${count}× Canto Ø${fmtMm(dia)}×${fmtMm(dep)}`,
      });
    });
  }
  faceGrooves.forEach((g) => {
    legendEntries.push({
      key: g.id,
      type: 'groove',
      stroke: '#4f46e5',
      fill: '#e0e7ff',
      text: `Ranura ${fmtMm(g.width)}×${fmtMm(g.depth)} mm`,
    });
  });

  // Maquetar chips de leyenda en filas automáticas dentro de 810 px
  const svgW = 860;
  const legendMaxW = svgW - 32;
  const legendRows = [];
  let curRow = [];
  let curRowW = 0;
  legendEntries.forEach((entry) => {
    const chipW = 22 + entry.text.length * 6.0 + 18;
    if (curRow.length > 0 && curRowW + chipW > legendMaxW) {
      legendRows.push(curRow);
      curRow = [];
      curRowW = 0;
    }
    curRow.push({ ...entry, x: curRowW, w: chipW });
    curRowW += chipW;
  });
  if (curRow.length > 0) legendRows.push(curRow);
  const legendExtraH = Math.max(0, legendRows.length - 1) * 18;

  // Márgenes dinámicos amplios para 3 niveles de cota sin colisiones
  const isEdgeMode = dimensionMode === 'edge';
  const maxVertCount = Math.max(showLeftDimV.length, showRightDimV.length);
  const padLeft = hasInnerLeft ? (isEdgeMode ? 128 : 118) : 78;
  const padRight = hasInnerRight ? (isEdgeMode ? 118 : 108) : 64;
  const padTop = hasInnerTop ? (isEdgeMode ? 132 : 120) : 84;
  const padBottom = (hasInnerBot ? (isEdgeMode ? 120 : 110) : 76) + legendExtraH;

  // Altura adaptativa del lienzo: si la pieza tiene muchas cotas verticales, darle más aire vertical
  const baseH = compact ? 450 : 520;
  const neededBoardH = maxVertCount >= 8 ? 290 : maxVertCount >= 5 ? 250 : 210;
  const svgH = Math.max(baseH, padTop + padBottom + neededBoardH);

  const availW = svgW - padLeft - padRight;
  const availH = svgH - padTop - padBottom;
  const isoScale = Math.min(availW / L, availH / W);

  let scaleX = isoScale;
  let scaleY = isoScale;
  let drawW = L * scaleX;
  let drawH = W * scaleY;
  let widthExpanded = false;

  // Para placas muy largas/angostas (zócalos 1164×80, fajas 1164×100, laterales 1950×500),
  // ampliar suavemente el eje vertical para que agujeros y cotas sean 100% legibles
  const minVisualH = maxVertCount >= 6 ? 250 : maxVertCount >= 3 ? 190 : 145;
  if (drawH < minVisualH && L / W > 2.6) {
    const targetH = Math.min(availH, Math.max(drawH, minVisualH));
    scaleY = targetH / W;
    drawH = targetH;
    widthExpanded = scaleY / scaleX > 1.15;
  }

  const ox = padLeft + (availW - drawW) / 2;
  const oy = padTop + (availH - drawH) / 2;

  const mapX = (u) => ox + u * scaleX;
  const mapY = (v) => oy + drawH - v * scaleY;

  const faceLabel = face === 'cara_a' ? 'CARA A (+)' : 'CARA B (−)';
  const safeId = `${String(piece.id || 'p').replace(/[^a-zA-Z0-9_-]/g, '')}-${face}`;

  const botChain = hasInnerBot && dimensionMode === 'chain' ? buildChainSegments(showBotDimU, L, scaleX) : null;
  const topChain = hasInnerTop && dimensionMode === 'chain' ? buildChainSegments(showTopDimU, L, scaleX) : null;
  const leftChain = hasInnerLeft && dimensionMode === 'chain' ? buildChainSegments(showLeftDimV, W, scaleY) : null;
  const rightChain = hasInnerRight && dimensionMode === 'chain' ? buildChainSegments(showRightDimV, W, scaleY) : null;

  const allDimUs = dimsEnabled ? dedupeValues([...showBotDimU, ...showTopDimU]) : [];
  const allDimVs = dimsEnabled ? dedupeValues([...showLeftDimV, ...showRightDimV]) : [];

  // Posiciones de cotas totales (exteriores) y de mecanizado (interiores)
  const topInnerDimY = oy - 20;
  const topTotalDimY = hasInnerTop ? oy - (isEdgeMode ? 76 : 66) : oy - 24;
  const botInnerDimY = oy + drawH + 22;

  const leftInnerDimX = ox - 22;
  const leftTotalDimX = hasInnerLeft ? ox - (isEdgeMode ? 80 : 70) : ox - 26;
  const rightInnerDimX = ox + drawW + 22;

  // Límites seguros para el solver de etiquetas (nunca invadir leyenda ni salir del SVG)
  const minBoundX = Math.max(20, ox - 16);
  const maxBoundX = Math.min(svgW - 20, ox + drawW + 16);
  const minBoundY = Math.max(padTop - 22, oy - 12);
  const maxBoundY = Math.min(svgH - 36 - legendExtraH, oy + drawH + 12);

  // Posiciones limpias sobre los 4 cantos para las micro-etiquetas L1, L2, A1, A2 (nunca pisan agujeros ni ranuras)
  const l1Frac = pickCleanFraction(visibleEdgeHoles.filter(h => h.face === 'canto_L1').map(h => h.u / L));
  const l2Frac = pickCleanFraction(visibleEdgeHoles.filter(h => h.face === 'canto_L2').map(h => h.u / L));
  const a1Frac = pickCleanFraction(visibleEdgeHoles.filter(h => h.face === 'canto_A1').map(h => 1 - h.v / W));
  const a2Frac = pickCleanFraction(visibleEdgeHoles.filter(h => h.face === 'canto_A2').map(h => 1 - h.v / W));

  // Evitar dibujar la flecha VETA encima de agujeros centrales en tiras angostas
  const hasCenterBandHoles = faceHoles.some(h => h.u > L * 0.3 && h.u < L * 0.7 && h.v > W * 0.35 && h.v < W * 0.65);

  const labeledTypes = new Set();

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-auto rounded-xl border border-slate-300 dark:border-slate-700 select-none shadow-xs"
      role="img"
      aria-label={`Plano acotado de mecanizado ${piece.name} ${faceLabel}`}
    >
      <defs>
        <pattern id={`hatch-${safeId}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#6366f1" strokeWidth="1.4" />
        </pattern>
        <marker id={`arrow-dim-${safeId}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#0f172a" />
        </marker>
        <marker id={`arrow-grain-${safeId}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#78716c" />
        </marker>
      </defs>

      {/* Fondo blanco de lámina técnica (inmune al modo oscuro y listo para PDF) */}
      <rect x="0" y="0" width={svgW} height={svgH} rx="12" fill="#ffffff" />

      {/* Encabezado técnico del plano */}
      <text x={18} y={22} fontSize="13" fontWeight="800" fill="#0f172a" fontFamily="ui-monospace, monospace">
        {piece.code} — {piece.name}
      </text>
      <text x={18} y={38} fontSize="10.5" fontWeight="600" fill="#475569">
        {faceLabel} • {fmtMm(L)} × {fmtMm(W)} × {fmtMm(piece.thickness)} mm • {piece.material}
        {visibleEdgeHoles.length > 0 ? ` • + ${visibleEdgeHoles.length} perf. en cantos` : ''}
      </text>
      <text x={svgW - 18} y={22} fontSize="10" fontWeight="700" fill="#334155" textAnchor="end">
        Cotas en mm (a centros)
      </text>
      <text x={svgW - 18} y={37} fontSize="9.2" fontWeight="600" fill={widthExpanded ? '#9a3412' : '#64748b'} textAnchor="end">
        {dimensionMode === 'chain' ? 'Acotado en cadena' : 'Acotado desde borde (0)'}
        {widthExpanded ? ' • Ancho ampliado para lectura' : ''}
      </text>

      {/* Placa base */}
      <rect
        x={ox}
        y={oy}
        width={drawW}
        height={drawH}
        fill="#faf8f5"
        stroke="#0f172a"
        strokeWidth="2"
      />

      {/* Ejes auxiliares internos (líneas de centro hacia las cotas) */}
      {dimsEnabled && allDimUs.map((u, idx) => {
        const px = mapX(u);
        return (
          <line
            key={`cl-u-${idx}`}
            x1={px}
            y1={oy + 2}
            x2={px}
            y2={oy + drawH - 2}
            stroke={CENTERLINE_COLOR}
            strokeWidth="0.7"
            strokeDasharray="4 3"
          />
        );
      })}
      {dimsEnabled && allDimVs.map((v, idx) => {
        const py = mapY(v);
        return (
          <line
            key={`cl-v-${idx}`}
            x1={ox + 2}
            y1={py}
            x2={ox + drawW - 2}
            y2={py}
            stroke={CENTERLINE_COLOR}
            strokeWidth="0.7"
            strokeDasharray="4 3"
          />
        );
      })}

      {/* Flecha de veta (solo si no cruza agujeros centrales) */}
      {!hasCenterBandHoles && (
        <g opacity="0.28">
          <line
            x1={ox + drawW * 0.38}
            y1={oy + drawH / 2}
            x2={ox + drawW * 0.62}
            y2={oy + drawH / 2}
            stroke="#78716c"
            strokeWidth="1.4"
            strokeDasharray="5 3"
            markerEnd={`url(#arrow-grain-${safeId})`}
          />
          <text
            x={ox + drawW * 0.5}
            y={oy + drawH / 2 - 5}
            fontSize="8.8"
            fontWeight="700"
            fill="#78716c"
            textAnchor="middle"
          >
            VETA
          </text>
        </g>
      )}

      {/* ================================================================= */}
      {/* COTAS TOTALES (Largo arriba, Ancho izquierda)                     */}
      {/* ================================================================= */}
      <line x1={ox} y1={topTotalDimY - 5} x2={ox} y2={oy - 3} stroke={EXT_COLOR} strokeWidth="0.85" />
      <line x1={ox + drawW} y1={topTotalDimY - 5} x2={ox + drawW} y2={oy - 3} stroke={EXT_COLOR} strokeWidth="0.85" />
      <line
        x1={ox + 1}
        y1={topTotalDimY}
        x2={ox + drawW - 1}
        y2={topTotalDimY}
        stroke="#0f172a"
        strokeWidth="1.2"
        markerStart={`url(#arrow-dim-${safeId})`}
        markerEnd={`url(#arrow-dim-${safeId})`}
      />
      <rect x={ox + drawW / 2 - 38} y={topTotalDimY - 9} width="76" height="17" rx="3" fill="#ffffff" />
      <text x={ox + drawW / 2} y={topTotalDimY + 4} fontSize="11.5" fontWeight="800" fill="#0f172a" textAnchor="middle" fontFamily="ui-monospace, monospace">
        {fmtMm(L)} mm
      </text>

      <line x1={leftTotalDimX - 5} y1={oy} x2={ox - 3} y2={oy} stroke={EXT_COLOR} strokeWidth="0.85" />
      <line x1={leftTotalDimX - 5} y1={oy + drawH} x2={ox - 3} y2={oy + drawH} stroke={EXT_COLOR} strokeWidth="0.85" />
      <line
        x1={leftTotalDimX}
        y1={oy + 1}
        x2={leftTotalDimX}
        y2={oy + drawH - 1}
        stroke="#0f172a"
        strokeWidth="1.2"
        markerStart={`url(#arrow-dim-${safeId})`}
        markerEnd={`url(#arrow-dim-${safeId})`}
      />
      <g transform={`translate(${leftTotalDimX}, ${oy + drawH / 2}) rotate(-90)`}>
        <rect x={-36} y={-9} width="72" height="17" rx="3" fill="#ffffff" />
        <text x={0} y={4} fontSize="11.5" fontWeight="800" fill="#0f172a" textAnchor="middle" fontFamily="ui-monospace, monospace">
          {fmtMm(W)} mm
        </text>
      </g>

      {/* ================================================================= */}
      {/* COTAS DE MECANIZADOS Y HERRAJES (sin coordenadas X,Y)             */}
      {/* ================================================================= */}
      {hasInnerBot && dimensionMode === 'chain' && botChain && (
        <HorizontalChainDimension
          segments={botChain.segments}
          points={botChain.points}
          mapX={mapX}
          boardEdgeY={oy + drawH}
          dimY={botInnerDimY}
          direction={1}
          tickId={`bot-${safeId}`}
          minBoundX={minBoundX}
          maxBoundX={maxBoundX}
        />
      )}
      {hasInnerBot && dimensionMode === 'edge' && (
        <HorizontalEdgeDimension
          positions={showBotDimU}
          totalSpan={L}
          mapX={mapX}
          boardEdgeY={oy + drawH}
          dimY={botInnerDimY}
          direction={1}
          minBoundX={minBoundX}
          maxBoundX={maxBoundX}
        />
      )}

      {hasInnerTop && dimensionMode === 'chain' && topChain && (
        <HorizontalChainDimension
          segments={topChain.segments}
          points={topChain.points}
          mapX={mapX}
          boardEdgeY={oy}
          dimY={topInnerDimY}
          direction={-1}
          tickId={`top-${safeId}`}
          minBoundX={minBoundX}
          maxBoundX={maxBoundX}
        />
      )}
      {hasInnerTop && dimensionMode === 'edge' && (
        <HorizontalEdgeDimension
          positions={showTopDimU}
          totalSpan={L}
          mapX={mapX}
          boardEdgeY={oy}
          dimY={topInnerDimY}
          direction={-1}
          minBoundX={minBoundX}
          maxBoundX={maxBoundX}
        />
      )}

      {hasInnerLeft && dimensionMode === 'chain' && leftChain && (
        <VerticalChainDimension
          segments={leftChain.segments}
          points={leftChain.points}
          mapY={mapY}
          boardEdgeX={ox}
          dimX={leftInnerDimX}
          direction={-1}
          tickId={`left-${safeId}`}
          minBoundY={minBoundY}
          maxBoundY={maxBoundY}
        />
      )}
      {hasInnerLeft && dimensionMode === 'edge' && (
        <VerticalEdgeDimension
          positions={showLeftDimV}
          totalSpan={W}
          mapY={mapY}
          boardEdgeX={ox}
          dimX={leftInnerDimX}
          direction={-1}
          minBoundY={minBoundY}
          maxBoundY={maxBoundY}
        />
      )}

      {hasInnerRight && dimensionMode === 'chain' && rightChain && (
        <VerticalChainDimension
          segments={rightChain.segments}
          points={rightChain.points}
          mapY={mapY}
          boardEdgeX={ox + drawW}
          dimX={rightInnerDimX}
          direction={1}
          tickId={`right-${safeId}`}
          minBoundY={minBoundY}
          maxBoundY={maxBoundY}
        />
      )}
      {hasInnerRight && dimensionMode === 'edge' && (
        <VerticalEdgeDimension
          positions={showRightDimV}
          totalSpan={W}
          mapY={mapY}
          boardEdgeX={ox + drawW}
          dimX={rightInnerDimX}
          direction={1}
          minBoundY={minBoundY}
          maxBoundY={maxBoundY}
        />
      )}

      {/* ================================================================= */}
      {/* RANURAS EN ESTA CARA                                              */}
      {/* ================================================================= */}
      {faceGrooves.map((g) => {
        const isHoriz = Math.abs(g.v2 - g.v1) <= Math.abs(g.u2 - g.u1);
        const gx1 = mapX(Math.min(g.u1, g.u2));
        const gy1 = mapY(Math.max(g.v1, g.v2));
        const gw = isHoriz ? Math.max(5, Math.abs(g.u2 - g.u1) * scaleX) : Math.max(5, g.width * scaleX);
        const gh = isHoriz ? Math.max(5, g.width * scaleY) : Math.max(5, Math.abs(g.v2 - g.v1) * scaleY);
        const rx = isHoriz ? gx1 : mapX(g.u1) - gw / 2;
        const ry = isHoriz ? mapY(g.v1) - gh / 2 : gy1;

        // Buscar posición libre de perforaciones para el texto de la ranura
        const nearbyHolesFrac = isHoriz
          ? faceHoles
              .filter(h => Math.abs(mapY(h.v) - (ry + gh / 2)) < 36)
              .map(h => (mapX(h.u) - rx) / Math.max(1, gw))
          : faceHoles
              .filter(h => Math.abs(mapX(h.u) - (rx + gw / 2)) < 48)
              .map(h => (mapY(h.v) - ry) / Math.max(1, gh));

        const freeFrac = pickCleanFraction(nearbyHolesFrac, [0.32, 0.68, 0.5, 0.2, 0.8]);
        const labelText = `Ranura ${fmtMm(g.width)}×${fmtMm(g.depth)}`;
        const lblW = labelText.length * 5.6 + 10;

        const labelX = isHoriz ? rx + gw * freeFrac : (rx + gw / 2 < ox + drawW / 2 ? rx + gw + 8 : rx - 8);
        const labelY = isHoriz ? (ry > oy + 22 ? ry - 7 : ry + gh + 13) : ry + gh * freeFrac;
        const labelAnchor = isHoriz ? 'middle' : (rx + gw / 2 < ox + drawW / 2 ? 'start' : 'end');

        return (
          <g key={g.id}>
            <rect
              x={rx}
              y={ry}
              width={gw}
              height={gh}
              fill={`url(#hatch-${safeId})`}
              stroke="#4f46e5"
              strokeWidth="1.5"
            />
            {isHoriz && (
              <rect
                x={labelX - lblW / 2}
                y={labelY - 9}
                width={lblW}
                height={12}
                rx="2.5"
                fill="#ffffff"
                fillOpacity="0.92"
              />
            )}
            <text
              x={labelX}
              y={labelY}
              fontSize="9"
              fontWeight="800"
              fill="#4338ca"
              textAnchor={labelAnchor}
            >
              {labelText}
            </text>
          </g>
        );
      })}

      {/* ================================================================= */}
      {/* PERFORACIONES EN ESTA CARA                                        */}
      {/* ================================================================= */}
      {faceHoles.map((h) => {
        const cx = mapX(h.u);
        const cy = mapY(h.v);
        // Radio siempre circular y legible (usa isoScale para no deformar ni achicar en tiras largas)
        const radius = Math.min(18, Math.max(4, (h.diameter / 2) * isoScale));
        const style = HOLE_STYLE[h.type] || { stroke: '#334155', fill: '#e2e8f0' };

        const showDiaCallout =
          dimsEnabled &&
          (h.type === 'bisagra_cazoleta' || h.type === 'minifix_tambor') &&
          !labeledTypes.has(h.type);
        if (showDiaCallout) labeledTypes.add(h.type);

        const calloutToRight = cx < ox + drawW * 0.65;
        const calloutAbove = cy > oy + 32;
        const dyDir = calloutAbove ? -1 : 1;

        return (
          <g key={h.id}>
            <circle cx={cx} cy={cy} r={radius} fill={style.fill} stroke={style.stroke} strokeWidth="1.75" />
            {h.type === 'bisagra_cazoleta' && (
              <>
                <circle cx={cx} cy={cy} r={Math.max(2, radius * 0.6)} fill="none" stroke={style.stroke} strokeWidth="1" strokeDasharray="2 2" />
                <line x1={cx - radius - 3} y1={cy} x2={cx + radius + 3} y2={cy} stroke={style.stroke} strokeWidth="0.9" />
                <line x1={cx} y1={cy - radius - 3} x2={cx} y2={cy + radius + 3} stroke={style.stroke} strokeWidth="0.9" />
              </>
            )}
            {h.type === 'minifix_tambor' && (
              <>
                <circle cx={cx} cy={cy} r="2" fill={style.stroke} />
                <line x1={cx - radius - 2} y1={cy} x2={cx + radius + 2} y2={cy} stroke={style.stroke} strokeWidth="0.85" />
                <line x1={cx} y1={cy - radius - 2} x2={cx} y2={cy + radius + 2} stroke={style.stroke} strokeWidth="0.85" />
              </>
            )}
            {h.type === 'tarugo' && (
              <>
                <line x1={cx - radius * 0.65} y1={cy - radius * 0.65} x2={cx + radius * 0.65} y2={cy + radius * 0.65} stroke={style.stroke} strokeWidth="1.2" />
                <line x1={cx + radius * 0.65} y1={cy - radius * 0.65} x2={cx - radius * 0.65} y2={cy + radius * 0.65} stroke={style.stroke} strokeWidth="1.2" />
              </>
            )}
            {h.type !== 'tarugo' && h.type !== 'bisagra_cazoleta' && h.type !== 'minifix_tambor' && (
              <>
                <line x1={cx - 3.2} y1={cy} x2={cx + 3.2} y2={cy} stroke={style.stroke} strokeWidth="1" />
                <line x1={cx} y1={cy - 3.2} x2={cx} y2={cy + 3.2} stroke={style.stroke} strokeWidth="1" />
              </>
            )}

            {showDiaCallout && (
              <g>
                <line
                  x1={cx + (calloutToRight ? radius * 0.75 : -radius * 0.75)}
                  y1={cy + dyDir * radius * 0.65}
                  x2={cx + (calloutToRight ? radius + 12 : -(radius + 12))}
                  y2={cy + dyDir * (radius + 9)}
                  stroke={style.stroke}
                  strokeWidth="0.95"
                />
                <rect
                  x={calloutToRight ? cx + radius + 11 : cx - radius - 49}
                  y={cy + dyDir * (radius + 9) - 7}
                  width={38}
                  height={13.5}
                  rx="2.5"
                  fill="#ffffff"
                  fillOpacity="0.94"
                  stroke={style.stroke}
                  strokeWidth="0.5"
                  strokeOpacity="0.35"
                />
                <text
                  x={calloutToRight ? cx + radius + 15 : cx - radius - 15}
                  y={cy + dyDir * (radius + 9) + 3}
                  fontSize="9"
                  fontWeight="800"
                  fill={style.stroke}
                  textAnchor={calloutToRight ? 'start' : 'end'}
                  fontFamily="ui-monospace, monospace"
                >
                  Ø{fmtMm(h.diameter)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* ================================================================= */}
      {/* INDICADORES DE PERFORACIÓN EN CANTOS (triángulos sobre el borde)  */}
      {/* ================================================================= */}
      {visibleEdgeHoles.map((h) => {
        const cx = mapX(h.u);
        const cy = mapY(h.v);
        const style = HOLE_STYLE[h.type] || { stroke: '#ea580c', fill: '#ffedd5' };

        let pts = '';
        if (h.face === 'canto_A1') {
          pts = `${cx},${cy} ${cx - 8},${cy - 4} ${cx - 8},${cy + 4}`;
        } else if (h.face === 'canto_A2') {
          pts = `${cx},${cy} ${cx + 8},${cy - 4} ${cx + 8},${cy + 4}`;
        } else if (h.face === 'canto_L1') {
          pts = `${cx},${cy} ${cx - 4},${cy + 8} ${cx + 4},${cy + 8}`;
        } else if (h.face === 'canto_L2') {
          pts = `${cx},${cy} ${cx - 4},${cy - 8} ${cx + 4},${cy - 8}`;
        }

        return (
          <g key={h.id}>
            <polygon points={pts} fill={style.stroke} stroke="#ffffff" strokeWidth="0.8" />
          </g>
        );
      })}

      {/* ================================================================= */}
      {/* MICRO-ETIQUETAS DE CANTOS (L1, L2, A1, A2) SOBRE EL CONTORNO      */}
      {/* Ubicadas sobre la línea de borde en zonas libres -> 0 solapamiento*/}
      {/* ================================================================= */}
      {[
        { label: 'L1', x: ox + drawW * l1Frac, y: oy + drawH },
        { label: 'L2', x: ox + drawW * l2Frac, y: oy },
        { label: 'A1', x: ox, y: oy + drawH * a1Frac },
        { label: 'A2', x: ox + drawW, y: oy + drawH * a2Frac },
      ].map((tag) => (
        <g key={tag.label} transform={`translate(${tag.x}, ${tag.y})`}>
          <rect x="-10" y="-5.5" width="20" height="11" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
          <text x="0" y="3" fontSize="8" fontWeight="800" fill="#64748b" textAnchor="middle" fontFamily="ui-monospace, monospace">
            {tag.label}
          </text>
        </g>
      ))}

      {/* ================================================================= */}
      {/* PIE DEL PLANO CON LEYENDA VISUAL COMPLETA (1 O 2 FILAS)           */}
      {/* ================================================================= */}
      <g transform={`translate(18, ${svgH - 16 - legendExtraH})`}>
        {legendEntries.length === 0 ? (
          <text x="0" y="0" fontSize="9.8" fontWeight="700" fill="#64748b">
            Sin mecanizados en {faceLabel} (corte recto estándar)
          </text>
        ) : (
          legendRows.map((row, rIdx) => (
            <g key={`lrow-${rIdx}`} transform={`translate(0, ${rIdx * 18})`}>
              {row.map((item) => (
                <g key={item.key} transform={`translate(${item.x}, 0)`}>
                  {item.type === 'groove' ? (
                    <rect x="0" y="-8" width="11" height="7.5" fill={item.fill} stroke={item.stroke} strokeWidth="1.3" />
                  ) : item.type === 'edge_marker' ? (
                    <polygon points="10,-4 1,-8.5 1,0.5" fill={item.stroke} />
                  ) : (
                    <circle cx="5.5" cy="-4" r="4.5" fill={item.fill} stroke={item.stroke} strokeWidth="1.5" />
                  )}
                  <text x="16" y="-0.5" fontSize="9.4" fontWeight="700" fill="#334155" fontFamily="ui-monospace, monospace">
                    {item.text}
                  </text>
                </g>
              ))}
            </g>
          ))
        )}
      </g>
    </svg>
  );
}
