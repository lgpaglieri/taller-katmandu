import React, { useState } from 'react';
import { Printer, Wrench, X } from 'lucide-react';
import MachiningBlueprintSvg from './MachiningBlueprintSvg';
import { printElementInIframe } from '../utils/printElement';
import { getRoleInfo } from '../utils/inventorCadEngine';

export default function PrintMachiningPlansModal({
  title,
  pieces = [],
  hardwareList = [],
  machiningsByPiece = {},
  settings,
  onClose,
}) {
  const [onlyWithOps, setOnlyWithOps] = useState(true);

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
          <div className="flex items-center gap-3">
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
              Solo piezas con mecanizados ({piecesToPrint.length}/{pieces.length})
            </label>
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
        <div id="printable-machining-dossier" className="p-6 sm:p-10 bg-white text-slate-900 space-y-8">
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
              <div><b>Unidades:</b> Milímetros (mm)</div>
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

          {/* Planos por pieza */}
          <div className="space-y-8">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1">
              2. Planos Técnicos y Coordenadas por Pieza
            </h2>

            {piecesToPrint.map((p) => {
              const m = machiningsByPiece[p.id] || { holes: [], grooves: [] };
              const hasCaraA = m.holes.some(h => h.face === 'cara_a' || h.face.startsWith('canto_')) || m.grooves.some(g => g.face === 'cara_a');
              const hasCaraB = m.holes.some(h => h.face === 'cara_b') || m.grooves.some(g => g.face === 'cara_b');
              const role = getRoleInfo(p.role);

              return (
                <div key={p.id} className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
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

                  <div className={`grid gap-3 ${hasCaraA && hasCaraB ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {(hasCaraA || !hasCaraB) && (
                      <MachiningBlueprintSvg piece={p} machining={m} face="cara_a" compact />
                    )}
                    {hasCaraB && (
                      <MachiningBlueprintSvg piece={p} machining={m} face="cara_b" compact />
                    )}
                  </div>

                  {/* Tabla de coordenadas de la pieza */}
                  {(m.holes.length > 0 || m.grooves.length > 0) && (
                    <table className="w-full text-[11px] border border-slate-200">
                      <thead className="bg-slate-100 text-slate-700 font-bold">
                        <tr>
                          <th className="py-1 px-2 text-left border-r border-slate-200">Cara / Canto</th>
                          <th className="py-1 px-2 text-left border-r border-slate-200">Operación</th>
                          <th className="py-1 px-2 text-right border-r border-slate-200">X (mm)</th>
                          <th className="py-1 px-2 text-right border-r border-slate-200">Y (mm)</th>
                          <th className="py-1 px-2 text-right border-r border-slate-200">Ø / Ancho</th>
                          <th className="py-1 px-2 text-right">Prof. (mm)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {m.holes.map(h => (
                          <tr key={h.id}>
                            <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200 uppercase">{h.face.replace('_', ' ')}</td>
                            <td className="py-1 px-2 font-sans border-r border-slate-200">{h.label}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">{h.u}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">{h.v}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">Ø{h.diameter}</td>
                            <td className="py-1 px-2 text-right">{h.depth}</td>
                          </tr>
                        ))}
                        {m.grooves.map(g => (
                          <tr key={g.id} className="bg-indigo-50/40">
                            <td className="py-1 px-2 font-sans font-semibold border-r border-slate-200 uppercase">{g.face.replace('_', ' ')}</td>
                            <td className="py-1 px-2 font-sans border-r border-slate-200">{g.label}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">{g.u1} → {g.u2}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">{g.v1} → {g.v2}</td>
                            <td className="py-1 px-2 text-right border-r border-slate-200">{g.width} mm</td>
                            <td className="py-1 px-2 text-right">{g.depth}</td>
                          </tr>
                        ))}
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
