import React, { useState } from 'react';
import { Printer, Wrench, X } from 'lucide-react';
import MachiningBlueprintSvg, {
  HOLE_STYLE,
  getPieceActiveFaces,
  formatHoleCotas,
  formatGrooveCotas,
} from './MachiningBlueprintSvg';
import { printElementInIframe } from '../utils/printElement';
import { getRoleInfo } from '../utils/inventorCadEngine';

export default function PrintMachiningPlansModal({
  title,
  pieces = [],
  hardwareList = [],
  machiningsByPiece = {},
  settings,
  initialDimensionMode = 'chain',
  onClose,
}) {
  const [onlyWithOps, setOnlyWithOps] = useState(true);
  const [dimensionMode, setDimensionMode] = useState(initialDimensionMode);
  const [onePiecePerPage, setOnePiecePerPage] = useState(false);

  const piecesToPrint = pieces.filter(p => {
    if (!onlyWithOps) return true;
    const m = machiningsByPiece[p.id];
    return (m?.holes?.length || 0) > 0 || (m?.grooves?.length || 0) > 0;
  });

  const handlePrint = () => {
    printElementInIframe(
      'printable-machining-dossier',
      `Planos de Mecanizado - ${title || 'Mueble'}`,
      { padding: '8mm 10mm' }
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto print-modal-backdrop">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92dvh] overflow-y-auto border border-slate-200 print-modal-container">
        {/* Barra superior de control (no imprimible) */}
        <div className="bg-slate-900 text-white p-4 rounded-t-2xl flex flex-wrap items-center justify-between gap-3 no-print sticky top-0 z-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <Wrench className="w-4 h-4" /> Legajo de Mecanizados y Herrajes
            </span>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithOps}
                onChange={(e) => setOnlyWithOps(e.target.checked)}
                className="accent-amber-500"
              />
              Solo con mecanizados ({piecesToPrint.length}/{pieces.length})
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer" title="Coloca un salto de página A4 antes de cada pieza">
              <input
                type="checkbox"
                checked={onePiecePerPage}
                onChange={(e) => setOnePiecePerPage(e.target.checked)}
                className="accent-amber-500"
              />
              1 pieza por hoja
            </label>
            <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-lg">
              {[
                { id: 'chain', label: 'Cotas en cadena' },
                { id: 'edge', label: 'Desde borde' },
              ].map(m => (
                <button
                  key={m.id}
                  onClick={() => setDimensionMode(m.id)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                    dimensionMode === m.id ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" /> Imprimir / Guardar PDF
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* DOCUMENTO IMPRIMIBLE A4 */}
        <div id="printable-machining-dossier" className="p-6 sm:p-8 bg-white text-slate-900 space-y-6">
          {/* Cabecera */}
          <div className="flex items-center justify-between pb-4 border-b-2 border-slate-800">
            <div className="flex items-center gap-3">
              <img src="/logo-kmnd-mark.png" alt="KMND" className="w-12 h-12 object-contain shrink-0" />
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-800">
                  {settings?.business_name || 'TALLER KATMANDÚ'} • PLANOS DE MECANIZADO
                </div>
                <h1 className="text-2xl font-black text-slate-900">{title || 'Mueble Importado'}</h1>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div><b>Piezas totales:</b> {pieces.length}</div>
              <div><b>Planos incluidos:</b> {piecesToPrint.length}</div>
              <div><b>Acotado:</b> {dimensionMode === 'chain' ? 'En cadena (mm)' : 'Desde borde (mm)'}</div>
            </div>
          </div>

          {/* Resumen de Herrajes */}
          <div className="break-inside-avoid">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 mb-2">
              1. Lista de Herrajes Calculados
            </h2>
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-2 px-3 text-left border-r border-slate-300">Herraje / Insumo</th>
                  <th className="py-2 px-3 text-left border-r border-slate-300">Especificación</th>
                  <th className="py-2 px-3 text-center border-r border-slate-300 w-20">Cant.</th>
                  <th className="py-2 px-3 text-center w-20">Unidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {hardwareList.map(h => (
                  <tr key={h.key}>
                    <td className="py-1.5 px-3 font-bold border-r border-slate-200">{h.name}</td>
                    <td className="py-1.5 px-3 text-slate-600 border-r border-slate-200">{h.spec}</td>
                    <td className="py-1.5 px-3 text-center font-mono font-black text-sm border-r border-slate-200">{h.qty}</td>
                    <td className="py-1.5 px-3 text-center text-slate-600">{h.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Planos por pieza (siempre a ancho completo A4 para máxima legibilidad) */}
          <div className="space-y-6">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1">
              2. Planos Técnicos Acotados por Pieza
            </h2>

            {piecesToPrint.map((p, pieceIdx) => {
              const m = machiningsByPiece[p.id] || { holes: [], grooves: [] };
              const { activeFaces } = getPieceActiveFaces(m);
              const role = getRoleInfo(p.role);

              return (
                <div
                  key={p.id}
                  className="border border-slate-300 rounded-xl p-4 space-y-3"
                  style={onePiecePerPage && pieceIdx > 0 ? { breakBefore: 'page', pageBreakBefore: 'always' } : undefined}
                >
                  {/* Encabezado + primer plano siempre juntos sin partirse al imprimir */}
                  <div className="break-inside-avoid space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div>
                        <span className="font-mono font-black text-sm text-amber-800 mr-2">{p.code}</span>
                        <span className="font-black text-base text-slate-900">{p.name}</span>
                        <span className="ml-2 text-[11px] font-semibold text-slate-600">({role.label})</span>
                      </div>
                      <div className="font-mono text-xs font-bold text-slate-700">
                        {p.length} × {p.width} × {p.thickness} mm
                      </div>
                    </div>

                    {activeFaces[0] && (
                      <MachiningBlueprintSvg
                        piece={p}
                        machining={m}
                        face={activeFaces[0]}
                        dimensionMode={dimensionMode}
                        compact
                      />
                    )}
                  </div>

                  {/* Segunda cara (si existe) en bloque propio a ancho completo A4 */}
                  {activeFaces.slice(1).map(faceKey => (
                    <div key={`${p.id}-${faceKey}`} className="break-inside-avoid">
                      <MachiningBlueprintSvg
                        piece={p}
                        machining={m}
                        face={faceKey}
                        dimensionMode={dimensionMode}
                        compact
                      />
                    </div>
                  ))}

                  {/* Tabla de cotas desde bordes (fluye naturalmente en múltiples páginas si es larga) */}
                  {(m.holes.length > 0 || m.grooves.length > 0) && (
                    <table className="w-full text-[11px] border border-slate-200">
                      <thead className="bg-slate-100 text-slate-700 font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left border-r border-slate-200">Cara / Canto</th>
                          <th className="py-1.5 px-2 text-left border-r border-slate-200">Operación</th>
                          <th className="py-1.5 px-2 text-left border-r border-slate-200">Cota Largo</th>
                          <th className="py-1.5 px-2 text-left border-r border-slate-200">Cota Ancho</th>
                          <th className="py-1.5 px-2 text-right border-r border-slate-200">Ø / Ancho</th>
                          <th className="py-1.5 px-2 text-right">Prof. (mm)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {m.holes.map(h => {
                          const cotas = formatHoleCotas(h, p);
                          const st = HOLE_STYLE[h.type] || { stroke: '#334155', fill: '#e2e8f0' };
                          return (
                            <tr key={h.id}>
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200 uppercase whitespace-nowrap">{h.face.replace('_', ' ')}</td>
                              <td className="py-1 px-2 font-sans border-r border-slate-200">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0 inline-block"
                                    style={{ backgroundColor: st.fill, border: `1.4px solid ${st.stroke}` }}
                                  />
                                  {h.label}
                                </span>
                              </td>
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200">{cotas.cotaLargo}</td>
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200">{cotas.cotaAncho}</td>
                              <td className="py-1 px-2 text-right border-r border-slate-200">Ø{h.diameter}</td>
                              <td className="py-1 px-2 text-right">{h.depth}</td>
                            </tr>
                          );
                        })}
                        {m.grooves.map(g => {
                          const cotas = formatGrooveCotas(g, p);
                          return (
                            <tr key={g.id} className="bg-indigo-50/40">
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200 uppercase whitespace-nowrap">{g.face.replace('_', ' ')}</td>
                              <td className="py-1 px-2 font-sans border-r border-slate-200">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="w-2 h-1.5 rounded-[1px] shrink-0 inline-block bg-indigo-100 border border-indigo-600" />
                                  {g.label}
                                </span>
                              </td>
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200">{cotas.cotaLargo}</td>
                              <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200">{cotas.cotaAncho}</td>
                              <td className="py-1 px-2 text-right border-r border-slate-200">{g.width} mm</td>
                              <td className="py-1 px-2 text-right">{g.depth}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
