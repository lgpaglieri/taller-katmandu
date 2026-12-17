import React from 'react';
import { Printer, Hammer, X, Calendar, Phone, MapPin } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils/formatters';
import { printElementInIframe } from '../utils/printElement';

export default function PrintQuoteModal({ quoteData, settings, onClose }) {
  if (!quoteData) return null;
  const currency = settings?.currency_symbol || '$';

  const handlePrint = () => {
    printElementInIframe(
      'printable-quote',
      `Presupuesto - ${quoteData.client_name || 'Taller Katmandú'}`
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto print-modal-backdrop">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92dvh] overflow-y-auto border border-slate-200 print-modal-container">
        
        {/* Barra superior de control (no imprimible) */}
        <div className="bg-slate-900 text-white p-4 rounded-t-2xl flex items-center justify-between no-print sticky top-0 z-10">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            Vista Previa de Presupuesto para el Cliente
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" /> Imprimir o Guardar en PDF
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* DOCUMENTO IMPRIMIBLE (Formato A4 formal) */}
        <div className="p-4 sm:p-10 text-slate-800 space-y-6 bg-white" id="printable-quote">
          
          {/* Membrete del Taller */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b-2 border-amber-800/80 gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-xl bg-[#f4f2ec] border border-amber-800/20 p-1.5 flex items-center justify-center shrink-0">
                <img
                  src="/logo-kmnd-mark.png"
                  alt="Logo Taller Katmandú KMND"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  {settings?.business_name || 'TALLER KATMANDÚ'}
                </h1>
                <p className="text-xs text-amber-800 font-bold uppercase tracking-wider">
                  {settings?.tagline || 'Carpintería de Diseño & Muebles a Medida'}
                </p>
                <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3">
                  {settings?.phone && <span>Tel: {settings.phone}</span>}
                  {settings?.address && <span>• {settings.address}</span>}
                  {settings?.email && <span>• {settings.email}</span>}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-xs font-bold text-amber-900 bg-amber-50 px-2.5 py-1 rounded inline-block border border-amber-200">
                PRESUPUESTO FORMAL
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Fecha: <b>{formatDate(quoteData.date)}</b>
              </div>
              <div className="text-xs text-slate-500">
                Validez: <b>{quoteData.valid_days || 15} días corridos</b>
              </div>
            </div>
          </div>

          {/* Datos del Cliente */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <h3 className="font-bold text-slate-400 uppercase tracking-wider text-[10px] mb-1">
              Cliente
            </h3>
            <div className="text-sm font-bold text-slate-900">{quoteData.client_name}</div>
            <div className="flex flex-wrap gap-x-4 text-slate-600 mt-1">
              {quoteData.client_phone && <span>Teléfono: <b>{quoteData.client_phone}</b></span>}
              {quoteData.client_address && <span>Dirección: <b>{quoteData.client_address}</b></span>}
            </div>
          </div>

          {/* Proyecto y Detalle */}
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 pb-1 border-b border-slate-200">
              {quoteData.project_title}
            </h2>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Descripción del Trabajo</th>
                    <th className="py-3 px-4 text-right">Importe Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quoteData.items?.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-4 px-4">
                        <div className="font-bold text-slate-900 text-sm">{item.title}</div>
                        <div className="text-xs text-slate-600 mt-1 whitespace-pre-wrap leading-relaxed">
                          {item.description}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right font-black text-base text-slate-900 align-top">
                        {formatCurrency(item.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Resumen de Pago */}
          <div className="flex justify-end pt-2">
            <div className="w-72 bg-amber-50/60 p-4 rounded-xl border border-amber-200 text-xs space-y-2">
              <div className="flex justify-between items-center text-sm font-black text-slate-900 border-b border-amber-200 pb-2">
                <span>TOTAL PRESUPUESTADO:</span>
                <span className="text-amber-800 text-lg">{formatCurrency(quoteData.final_price, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>50% Seña inicial (para encargar materiales):</span>
                <b>{formatCurrency(quoteData.deposit_amount || quoteData.final_price * 0.5, currency)}</b>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>50% Saldo contra entrega e instalación:</span>
                <b>{formatCurrency(quoteData.balance_amount || quoteData.final_price * 0.5, currency)}</b>
              </div>
            </div>
          </div>

          {/* Condiciones y Términos */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-[11px] text-slate-600 space-y-1.5">
            <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
              Condiciones de Fabricación & Garantía
            </h4>
            <p>
              • {settings?.quote_terms || 'La seña congela el precio de los materiales y activa el inicio de producción en taller.'}
            </p>
            <p>
              • Tiempo estimado de fabricación a convenir a partir de la acreditación de la seña y aprobación final de planos.
            </p>
            {quoteData.notes && (
              <p className="pt-1 text-slate-800 font-medium">
                • Observaciones: {quoteData.notes}
              </p>
            )}
          </div>

          {/* Firma */}
          <div className="pt-12 grid grid-cols-2 gap-8 text-center text-xs text-slate-500">
            <div className="border-t border-slate-300 pt-2">
              Firma y Aclaración del Cliente
            </div>
            <div className="border-t border-slate-300 pt-2">
              Por {settings?.business_name || 'Taller Katmandú'}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
