import React from 'react';

const HOLE_STYLE = {
  bisagra_cazoleta: { stroke: '#15803d', fill: '#dcfce7', label: 'Bisagra Ø35' },
  minifix_tambor:   { stroke: '#b45309', fill: '#fef3c7', label: 'Tambor Minifix Ø15' },
  minifix_perno:    { stroke: '#c2410c', fill: '#ffedd5', label: 'Perno Minifix Ø8' },
  minifix_canto:    { stroke: '#ea580c', fill: '#ffedd5', label: 'Canto Minifix Ø8' },
  tarugo:           { stroke: '#7c2d12', fill: '#fde68a', label: 'Tarugo Ø8' },
  sistema_32:       { stroke: '#0284c7', fill: '#e0f2fe', label: 'Sist. 32 Ø5' },
  bisagra_base:     { stroke: '#16a34a', fill: '#dcfce7', label: 'Base Bisagra Ø5' },
  corredera:        { stroke: '#ea580c', fill: '#ffedd5', label: 'Corredera Ø5' },
  tornillo:         { stroke: '#475569', fill: '#e2e8f0', label: 'Tornillo' },
};

/**
 * Renderiza un plano técnico 2D acotado en SVG para una cara de una pieza + indicadores de cantos perforados.
 */
export default function MachiningBlueprintSvg({
  piece,
  machining,
  face = 'cara_a', // 'cara_a' | 'cara_b'
  showCoordLabels = true,
  compact = false,
}) {
  if (!piece) return null;

  const L = Math.max(10, Number(piece.length) || 100);
  const W = Math.max(10, Number(piece.width) || 100);

  // Dimensiones del lienzo SVG en unidades lógicas
  const svgW = 760;
  const svgH = compact ? 340 : 440;
  const padLeft = 72;
  const padRight = 58;
  const padTop = 58;
  const padBottom = 64;

  const availW = svgW - padLeft - padRight;
  const availH = svgH - padTop - padBottom;
  const scale = Math.min(availW / L, availH / W);

  const drawW = L * scale;
  const drawH = W * scale;
  const ox = padLeft + (availW - drawW) / 2;
  const oy = padTop + (availH - drawH) / 2;

  // Mapear coordenadas de carpintería (u: 0..L izq->der, v: 0..W abajo->arriba) a SVG (Y hacia abajo)
  const mapX = (u) => ox + u * scale;
  const mapY = (v) => oy + drawH - v * scale;

  const faceHoles = (machining?.holes || []).filter(h => h.face === face);
  const edgeHoles = (machining?.holes || []).filter(h => h.face.startsWith('canto_'));
  const faceGrooves = (machining?.grooves || []).filter(g => g.face === face);

  const faceLabel = face === 'cara_a' ? 'CARA A (+)' : 'CARA B (−)';

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-auto bg-white rounded-xl border border-slate-300 select-none"
      role="img"
      aria-label={`Plano de mecanizado ${piece.name} ${faceLabel}`}
    >
      <defs>
        <pattern id={`hatch-${piece.id}-${face}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#6366f1" strokeWidth="1.4" />
        </pattern>
        <marker id="arrow-dim" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
        </marker>
      </defs>

      {/* Encabezado interno del plano */}
      <text x={16} y={22} fontSize="12" fontWeight="800" fill="#0f172a" fontFamily="ui-monospace, monospace">
        {piece.code} — {piece.name}
      </text>
      <text x={16} y={37} fontSize="10" fontWeight="600" fill="#475569">
        {faceLabel} • {piece.length} × {piece.width} × {piece.thickness} mm • {piece.material}
      </text>
      <text x={svgW - 16} y={22} fontSize="10" fontWeight="700" fill="#9a3412" textAnchor="end">
        Origen (0,0) = Esquina Inf. Izq.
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

      {/* Flecha de veta */}
      <g opacity="0.35">
        <line
          x1={ox + drawW * 0.35}
          y1={oy + drawH / 2}
          x2={ox + drawW * 0.65}
          y2={oy + drawH / 2}
          stroke="#78716c"
          strokeWidth="1.5"
          strokeDasharray="5 3"
          markerEnd="url(#arrow-dim)"
        />
        <text
          x={ox + drawW * 0.5}
          y={oy + drawH / 2 - 5}
          fontSize="9"
          fontWeight="700"
          fill="#78716c"
          textAnchor="middle"
        >
          VETA →
        </text>
      </g>

      {/* Cota de LARGO (superior) */}
      <line x1={ox} y1={oy - 14} x2={ox + drawW} y2={oy - 14} stroke="#334155" strokeWidth="1" markerStart="url(#arrow-dim)" markerEnd="url(#arrow-dim)" />
      <line x1={ox} y1={oy - 20} x2={ox} y2={oy - 2} stroke="#94a3b8" strokeWidth="0.8" />
      <line x1={ox + drawW} y1={oy - 20} x2={ox + drawW} y2={oy - 2} stroke="#94a3b8" strokeWidth="0.8" />
      <rect x={ox + drawW / 2 - 34} y={oy - 23} width="68" height="16" rx="3" fill="#ffffff" />
      <text x={ox + drawW / 2} y={oy - 11} fontSize="11" fontWeight="800" fill="#0f172a" textAnchor="middle" fontFamily="ui-monospace, monospace">
        {L} mm
      </text>

      {/* Cota de ANCHO (izquierda) */}
      <line x1={ox - 18} y1={oy} x2={ox - 18} y2={oy + drawH} stroke="#334155" strokeWidth="1" markerStart="url(#arrow-dim)" markerEnd="url(#arrow-dim)" />
      <line x1={ox - 24} y1={oy} x2={ox - 2} y2={oy} stroke="#94a3b8" strokeWidth="0.8" />
      <line x1={ox - 24} y1={oy + drawH} x2={ox - 2} y2={oy + drawH} stroke="#94a3b8" strokeWidth="0.8" />
      <text
        x={ox - 26}
        y={oy + drawH / 2}
        fontSize="11"
        fontWeight="800"
        fill="#0f172a"
        textAnchor="middle"
        fontFamily="ui-monospace, monospace"
        transform={`rotate(-90 ${ox - 26} ${oy + drawH / 2})`}
      >
        {W} mm
      </text>

      {/* Marcador de origen (0, 0) */}
      <circle cx={ox} cy={oy + drawH} r="4" fill="#dc2626" />
      <text x={ox - 6} y={oy + drawH + 15} fontSize="9" fontWeight="800" fill="#dc2626" textAnchor="middle">
        (0,0)
      </text>

      {/* Etiquetas de cantos */}
      <text x={ox + drawW / 2} y={oy + drawH + 14} fontSize="9" fontWeight="700" fill="#64748b" textAnchor="middle">Canto L1</text>
      <text x={ox + drawW + 12} y={oy + drawH / 2} fontSize="9" fontWeight="700" fill="#64748b" textAnchor="middle" transform={`rotate(90 ${ox + drawW + 12} ${oy + drawH / 2})`}>Canto A2</text>

      {/* RANURAS en esta cara */}
      {faceGrooves.map((g) => {
        const isHoriz = Math.abs(g.v2 - g.v1) <= Math.abs(g.u2 - g.u1);
        const gx1 = mapX(Math.min(g.u1, g.u2));
        const gy1 = mapY(Math.max(g.v1, g.v2));
        const gw = isHoriz ? Math.max(4, Math.abs(g.u2 - g.u1) * scale) : Math.max(4, g.width * scale);
        const gh = isHoriz ? Math.max(4, g.width * scale) : Math.max(4, Math.abs(g.v2 - g.v1) * scale);
        const rx = isHoriz ? gx1 : mapX(g.u1) - gw / 2;
        const ry = isHoriz ? mapY(g.v1) - gh / 2 : gy1;

        return (
          <g key={g.id}>
            <rect
              x={rx}
              y={ry}
              width={gw}
              height={gh}
              fill={`url(#hatch-${piece.id}-${face})`}
              stroke="#4f46e5"
              strokeWidth="1.5"
            />
            <text
              x={rx + gw / 2}
              y={ry - 4}
              fontSize="8.5"
              fontWeight="700"
              fill="#4338ca"
              textAnchor="middle"
            >
              {g.label}
            </text>
          </g>
        );
      })}

      {/* PERFORACIONES EN ESTA CARA */}
      {faceHoles.map((h) => {
        const cx = mapX(h.u);
        const cy = mapY(h.v);
        const radius = Math.max(3.5, (h.diameter / 2) * scale);
        const style = HOLE_STYLE[h.type] || { stroke: '#334155', fill: '#e2e8f0' };

        return (
          <g key={h.id}>
            {/* Símbolo principal */}
            <circle cx={cx} cy={cy} r={radius} fill={style.fill} stroke={style.stroke} strokeWidth="1.8" />
            {h.type === 'bisagra_cazoleta' && (
              <>
                <circle cx={cx} cy={cy} r={Math.max(2, radius * 0.6)} fill="none" stroke={style.stroke} strokeWidth="1" strokeDasharray="2 2" />
                <line x1={cx - radius - 3} y1={cy} x2={cx + radius + 3} y2={cy} stroke={style.stroke} strokeWidth="0.9" />
                <line x1={cx} y1={cy - radius - 3} x2={cx} y2={cy + radius + 3} stroke={style.stroke} strokeWidth="0.9" />
              </>
            )}
            {h.type === 'minifix_tambor' && (
              <circle cx={cx} cy={cy} r="2" fill={style.stroke} />
            )}
            {h.type === 'tarugo' && (
              <>
                <line x1={cx - radius * 0.65} y1={cy - radius * 0.65} x2={cx + radius * 0.65} y2={cy + radius * 0.65} stroke={style.stroke} strokeWidth="1.2" />
                <line x1={cx + radius * 0.65} y1={cy - radius * 0.65} x2={cx - radius * 0.65} y2={cy + radius * 0.65} stroke={style.stroke} strokeWidth="1.2" />
              </>
            )}
            {h.type !== 'tarugo' && h.type !== 'bisagra_cazoleta' && (
              <>
                <line x1={cx - 3} y1={cy} x2={cx + 3} y2={cy} stroke={style.stroke} strokeWidth="1" />
                <line x1={cx} y1={cy - 3} x2={cx} y2={cy + 3} stroke={style.stroke} strokeWidth="1" />
              </>
            )}

            {/* Etiqueta de coordenadas X, Y */}
            {showCoordLabels && faceHoles.length <= 28 && (
              <text
                x={cx + radius + 3}
                y={cy + 3}
                fontSize="8"
                fontWeight="700"
                fill="#1e293b"
                fontFamily="ui-monospace, monospace"
              >
                Ø{h.diameter} ({h.u},{h.v})
              </text>
            )}
          </g>
        );
      })}

      {/* INDICADORES DE PERFORACIÓN EN CANTOS (se muestran en vista Cara A como referencia) */}
      {face === 'cara_a' && edgeHoles.map((h) => {
        const cx = mapX(h.u);
        const cy = mapY(h.v);
        const style = HOLE_STYLE[h.type] || { stroke: '#ea580c', fill: '#ffedd5' };

        let dx = 0, dy = 0;
        if (h.face === 'canto_A1') dx = -12;
        else if (h.face === 'canto_A2') dx = 12;
        else if (h.face === 'canto_L1') dy = 12;
        else if (h.face === 'canto_L2') dy = -12;

        return (
          <g key={h.id}>
            <line
              x1={cx + dx}
              y1={cy + dy}
              x2={cx}
              y2={cy}
              stroke={style.stroke}
              strokeWidth="2.2"
            />
            <circle cx={cx + dx} cy={cy + dy} r="3" fill={style.stroke} />
          </g>
        );
      })}

      {/* Pie del plano con leyenda resumida */}
      <g transform={`translate(16, ${svgH - 22})`}>
        <text x="0" y="0" fontSize="9.5" fontWeight="700" fill="#475569">
          Operaciones en {faceLabel}: {faceHoles.length} perf. / {faceGrooves.length} ranura(s)
          {face === 'cara_a' && edgeHoles.length > 0 ? `  •  Cantos: ${edgeHoles.length} perf. (marcadas con flecha exterior)` : ''}
        </text>
      </g>
    </svg>
  );
}
