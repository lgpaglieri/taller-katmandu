import React from 'react';
import { Printer, Hammer, X, Calendar, User } from 'lucide-react';
import { formatDate } from '../utils/formatters';
import { printElementInIframe } from '../utils/printElement';
import { isPieceExcludedFromCutPlan, getPieceExclusionLabel } from '../utils/cutOptimizer';

export default function PrintCutlistModal({ order, settings, onClose }) {
  if (!order) return null;

  const handlePrint = () => {
    printElementInIframe(
      'printable-cutlist',
      `Hoja de Taller - ${order.order_number || order.title || 'KMND'}`
    );
  };

  const cutlist = order.cutlist || [];

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto print-modal-backdrop">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto border border-slate-200 print-modal-container">
        
        {/* Barra superior de control (no imprimible) */}
        <div className="bg-slate-900 text-white p-4 rounded-t-2xl flex items-center justify-between no-print sticky top-0 z-10">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
            <Hammer className="w-4 h-4" /> Hoja de Taller & Medidas de Corte
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" /> Imprimir Hoja de Taller
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* DOCUMENTO IMPRIMIBLE PARA EL BANCO DE TRABAJO */}
        <div className="p-4 sm:p-10 text-slate-800 space-y-6 bg-white" id="printable-cutlist">
          
          {/* Cabecera Técnica */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b-2 border-slate-800 gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/logo-kmnd-mark.png"
                alt="KMND"
                className="w-14 h-14 object-contain shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                    {settings?.business_name || 'TALLER KATMANDÚ'} • PRODUCCIÓN
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    ORDEN: {order.order_number}
                  </span>
                </div>
                <h1 className="text-2xl font-black text-slate-900 mt-1">
                  {order.title}
                </h1>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs">
              <div>Cliente: <b>{order.client_name}</b></div>
              <div>Entrega pactada: <b>{formatDate(order.delivery_date_promised)}</b></div>
              {order.installation_required === 1 && (
                <span className="inline-block mt-1 font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  Requiere Instalación en Obra
                </span>
              )}
            </div>
          </div>

          {/* TABLA DE CORTE / DESPIECE */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
                Lista de Piezas ({cutlist.length} cortes)
              </h2>
              <span className="text-[11px] text-slate-500 italic">
                Medidas en Milímetros (mm)
              </span>
            </div>

            <div className="border border-slate-300 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-200 text-slate-800 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 border-r border-slate-300">Pieza</th>
                    <th className="py-2.5 px-3 text-center border-r border-slate-300 w-16">Cant</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 w-24">Largo (mm)</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 w-24">Ancho (mm)</th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-300 w-16">Esp.</th>
                    <th className="py-2.5 px-3 border-r border-slate-300">Material / Color</th>
                    <th className="py-2.5 px-3 border-r border-slate-300">Tapacantos (L1, L2, A1, A2)</th>
                    <th className="py-2.5 px-3 text-center w-12">Listo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cutlist.map((item, idx) => {
                    const excluded = isPieceExcludedFromCutPlan(item);
                    return (
                      <tr key={idx} className={excluded ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                        <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-200">
                          {item.piece_name}
                        </td>
                        <td className="py-2 px-3 text-center font-black text-amber-800 text-sm border-r border-slate-200">
                          {item.qty}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-sm border-r border-slate-200">
                          {item.length}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-sm border-r border-slate-200">
                          {item.width}
                        </td>
                        <td className="py-2 px-3 text-right font-mono border-r border-slate-200">
                          {item.thickness}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-200 font-medium">
                          {item.material || '-'}
                          {excluded && (
                            <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              {getPieceExclusionLabel(item)} (Sin corte 2D)
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600 text-[11px] border-r border-slate-200">
                          {excluded ? (
                            'No aplica'
                          ) : (
                            <>
                              {item.edge_L1 && item.edge_L1 !== 'No' ? `L1: ${item.edge_L1} ` : ''}
                              {item.edge_L2 && item.edge_L2 !== 'No' ? `L2: ${item.edge_L2} ` : ''}
                              {item.edge_W1 && item.edge_W1 !== 'No' ? `A1: ${item.edge_W1} ` : ''}
                              {item.edge_W2 && item.edge_W2 !== 'No' ? `A2: ${item.edge_W2}` : ''}
                              {(!item.edge_L1 && !item.edge_L2 && !item.edge_W1 && !item.edge_W2) && 'Sin cantos'}
                            </>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <div className="w-4 h-4 border-2 border-slate-400 rounded mx-auto"></div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notas de Armado e Instalación */}
          {order.notes && (
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
              <h3 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                Instrucciones Técnicas de Armado
              </h3>
              <p className="text-slate-800 whitespace-pre-wrap font-medium">
                {order.notes}
              </p>
            </div>
          )}

          {/* Planos Registrados */}
          {order.blueprints?.length > 0 && (
            <div className="text-xs text-slate-600 bg-blue-50/60 p-3 rounded-lg border border-blue-200">
              <span className="font-bold text-blue-900 block mb-1">Planos y Esquemas Adjuntos:</span>
              <ul className="list-disc pl-4 space-y-0.5">
                {order.blueprints.map((bp, i) => (
                  <li key={i}>{bp.name} ({bp.size})</li>
                ))}
              </ul>
            </div>
          )}

          {/* Control de Calidad Final */}
          <div className="pt-6 grid grid-cols-3 gap-4 text-center text-xs text-slate-600 border-t border-slate-200">
            <div>
              <div className="h-10 border-b border-dashed border-slate-300"></div>
              <span className="font-semibold block mt-1">Corte & Canteado OK</span>
            </div>
            <div>
              <div className="h-10 border-b border-dashed border-slate-300"></div>
              <span className="font-semibold block mt-1">Armado & Lustre OK</span>
            </div>
            <div>
              <div className="h-10 border-b border-dashed border-slate-300"></div>
              <span className="font-semibold block mt-1">Control Calidad & Embalaje</span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
