import React from 'react';
import { Printer, X, FileCheck, Scissors } from 'lucide-react';
import { formatCurrency, formatDate, escapeHtml } from '../utils/formatters';

export default function PrintDeliveryReceiptModal({ 
  order, 
  settings = {}, 
  onClose 
}) {
  if (!order) return null;

  const currency = settings?.currency_symbol || '$';
  const totalPrice = Number(order.total_price) || 0;
  const depositPaid = Number(order.deposit_paid) || 0;
  const balancePending = Number(order.balance_pending) || 0;

  const handlePrint = () => {
    const printContent = document.getElementById('printable-delivery-receipt');
    if (!printContent) {
      window.print();
      return;
    }

    const existingFrame = document.getElementById('print-delivery-receipt-iframe');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'print-delivery-receipt-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow.document;

    let stylesHtml = '';
    document.querySelectorAll('link[rel="stylesheet"], style').forEach(el => {
      stylesHtml += el.outerHTML;
    });

    iframeDoc.open();
    iframeDoc.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Remito de Entrega - Orden ${escapeHtml(order.order_number)}</title>
          ${stylesHtml}
          <style>
            @page {
              size: A4 portrait;
              margin: 0 !important;
            }
            html, body {
              margin: 0 !important;
              padding: 5mm 8mm !important;
              background: #ffffff !important;
              background-color: #ffffff !important;
              color: #000000 !important;
              width: 100% !important;
              height: auto !important;
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            }
            * {
              box-sizing: border-box !important;
              color: #000000 !important;
              border-color: #000000 !important;
              text-shadow: none !important;
              box-shadow: none !important;
            }
            .no-print {
              display: none !important;
            }
          </style>
        </head>
        <body style="background-color: #ffffff; color: #000000; margin: 0; padding: 5mm 8mm;">
          <div style="width: 100%; max-width: 100%; background-color: #ffffff; color: #000000; box-sizing: border-box;">
            ${printContent.innerHTML}
          </div>
        </body>
      </html>
    `);
    iframeDoc.close();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    setTimeout(() => {
      try {
        iframe.contentWindow.onafterprint = cleanup;
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        window.print();
        cleanup();
      } finally {
        setTimeout(cleanup, 60000);
      }
    }, 300);
  };

  // Plantilla individual para cada mitad (Original o Duplicado)
  const renderReceiptHalf = (typeLabel) => (
    <div className="border-2 border-black p-3 space-y-2 text-black bg-white" style={{ borderColor: '#000000', backgroundColor: '#ffffff', color: '#000000' }}>
      
      {/* Encabezado */}
      <div className="flex items-center justify-between pb-1.5 border-b-2 border-black" style={{ borderColor: '#000000' }}>
        <div className="flex items-center gap-2.5">
          <img
            src={`${window.location.origin}/logo-kmnd-mark.png`}
            alt="KMND"
            style={{ width: '36px', height: '36px', objectFit: 'contain' }}
          />
          <div>
            <span className="font-black text-sm tracking-wide uppercase block" style={{ color: '#000000' }}>
              {settings?.business_name || 'TALLER KATMANDÚ'}
            </span>
            <span className="text-[9px] font-bold text-neutral-800 uppercase tracking-wider block" style={{ color: '#000000' }}>
              {settings?.tagline || 'Carpintería de Muebles a Medida & Diseño'} • Tel: {settings?.phone || '-'}
            </span>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-black uppercase px-2 py-0.5 border border-black inline-block bg-white" style={{ borderColor: '#000000', color: '#000000' }}>
            {typeLabel}
          </span>
          <div className="text-xs font-mono font-black mt-0.5" style={{ color: '#000000' }}>
            REMITO N° {order.order_number}
          </div>
        </div>
      </div>

      {/* Datos del Cliente y Entrega */}
      <div className="grid grid-cols-3 gap-2 text-[10px] border border-black p-1.5" style={{ borderColor: '#000000' }}>
        <div>
          <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Cliente</span>
          <span className="font-black text-xs block" style={{ color: '#000000' }}>{order.client_name}</span>
          {order.client_phone && <span className="font-mono" style={{ color: '#000000' }}>Tel: {order.client_phone}</span>}
        </div>
        <div>
          <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Dirección de Entrega</span>
          <span className="font-bold block" style={{ color: '#000000' }}>{order.client_address || 'Retiro en taller'}</span>
        </div>
        <div>
          <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Fecha de Recepción</span>
          <span className="font-mono font-bold block" style={{ color: '#000000' }}>____ / ____ / 202___</span>
          <span className="text-[8.5px] font-semibold text-neutral-800" style={{ color: '#000000' }}>
            {order.installation_required === 1 ? '[X] Colocación en Obra' : '[X] Retiro en Taller'}
          </span>
        </div>
      </div>

      {/* Trabajo Entregado */}
      <div className="border border-black p-2" style={{ borderColor: '#000000' }}>
        <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Mueble / Trabajo Entregado Conforme</span>
        <div className="font-black text-xs uppercase" style={{ color: '#000000' }}>
          {order.title}
        </div>
        {order.notes && (
          <div className="text-[9.5px] mt-0.5 italic text-neutral-800" style={{ color: '#000000' }}>
            Detalle: {order.notes}
          </div>
        )}
      </div>

      {/* Liquidación de Saldo Cobrado */}
      <div className="border border-black p-1.5 flex items-center justify-between text-[10px]" style={{ borderColor: '#000000' }}>
        <div className="flex items-center gap-3">
          <div>
            <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Precio Total</span>
            <span className="font-mono font-bold text-xs" style={{ color: '#000000' }}>{formatCurrency(totalPrice, currency)}</span>
          </div>
          <div className="pl-3 border-l border-black" style={{ borderColor: '#000000' }}>
            <span className="text-[8.5px] uppercase font-bold text-neutral-700 block" style={{ color: '#000000' }}>Seña Previa</span>
            <span className="font-mono font-bold text-xs" style={{ color: '#000000' }}>{formatCurrency(depositPaid, currency)}</span>
          </div>
          <div className="pl-3 border-l-2 border-black" style={{ borderColor: '#000000' }}>
            <span className="text-[8.5px] uppercase font-black block" style={{ color: '#000000' }}>
              {balancePending > 0 ? 'SALDO A COBRAR EN ENTREGA' : 'ESTADO DE PAGO'}
            </span>
            <span className="font-mono font-black text-xs px-1.5 border border-black inline-block mt-0.5" style={{ borderColor: '#000000', color: '#000000' }}>
              {balancePending > 0 ? formatCurrency(balancePending, currency) : 'SALDADO ($ 0)'}
            </span>
          </div>
        </div>
        <div className="text-right text-[9px]">
          <span className="font-bold block" style={{ color: '#000000' }}>Forma de pago saldo:</span>
          <span>[ ] Efectivo  [ ] Transf.  [ ] Otro</span>
        </div>
      </div>

      {/* Cláusula y Firmas */}
      <div className="pt-1">
        <p className="text-[8px] text-neutral-700 leading-tight mb-2" style={{ color: '#000000' }}>
          El cliente declara recibir el trabajo terminado y colocado a entera conformidad técnica y estética. Garantía de fabricación de 6 meses sobre herrajes y ensambles mecánicos.
        </p>
        <div className="grid grid-cols-2 gap-8 text-center text-[9px] pt-1 border-t border-dashed border-black" style={{ borderColor: '#000000' }}>
          <div>
            <div className="font-mono pt-4 border-b border-black w-48 mx-auto" style={{ borderColor: '#000000' }}></div>
            <span className="font-bold block mt-0.5" style={{ color: '#000000' }}>Firma y Aclaración Cliente</span>
            <span className="text-[8px] text-neutral-600 block" style={{ color: '#000000' }}>DNI: _______________________</span>
          </div>
          <div>
            <div className="font-mono pt-4 border-b border-black w-48 mx-auto" style={{ borderColor: '#000000' }}></div>
            <span className="font-bold block mt-0.5" style={{ color: '#000000' }}>Por {settings?.business_name || 'Taller Katmandú'}</span>
            <span className="text-[8px] text-neutral-600 block" style={{ color: '#000000' }}>Entrega Conforme</span>
          </div>
        </div>
      </div>

    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto border border-black text-black">
        
        {/* Barra superior de acción (no imprimible) */}
        <div className="bg-slate-900 text-white p-3.5 rounded-t-xl flex items-center justify-between no-print sticky top-0 z-20 shadow-lg border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center font-black">
              <FileCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black uppercase tracking-wider block text-emerald-400">
                Remito / Constancia Duplicada de Entrega (A4)
              </span>
              <span className="text-[11px] text-slate-300">
                Orden N° {order.order_number} • {order.client_name} (Original + Duplicado)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-xl transition-all active:scale-95 border-2 border-amber-200"
              style={{ backgroundColor: '#fbbf24', color: '#090d16', borderColor: '#fef08a' }}
            >
              <Printer className="w-4 h-4 text-slate-950" style={{ color: '#090d16' }} />
              <span className="font-black uppercase tracking-wider">Imprimir Remito A4</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-base font-bold w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors border border-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* DOCUMENTO IMPRIMIBLE: 2 MITADES EN 1 SOLA HOJA A4 */}
        <div 
          id="printable-delivery-receipt"
          className="p-4 space-y-3 font-sans text-xs bg-white text-black"
          style={{ backgroundColor: '#ffffff', color: '#000000', width: '100%', boxSizing: 'border-box' }}
        >
          {/* Mitad Superior: ORIGINAL (PARA EL CLIENTE) */}
          {renderReceiptHalf('ORIGINAL - PARA EL CLIENTE')}

          {/* Línea divisoria de corte con tijera */}
          <div className="flex items-center gap-2 py-1 text-neutral-500 text-[9px] uppercase tracking-widest font-mono select-none" style={{ color: '#555555' }}>
            <Scissors className="w-3.5 h-3.5 shrink-0" />
            <div className="border-b-2 border-dashed border-neutral-400 flex-1" style={{ borderColor: '#777777' }}></div>
            <span className="font-bold shrink-0">CORTAR POR AQUÍ (LÍNEA DE PUNTOS)</span>
            <div className="border-b-2 border-dashed border-neutral-400 flex-1" style={{ borderColor: '#777777' }}></div>
            <Scissors className="w-3.5 h-3.5 shrink-0 rotate-180" />
          </div>

          {/* Mitad Inferior: DUPLICADO (PARA EL TALLER / ARCHIVO) */}
          {renderReceiptHalf('DUPLICADO - PARA EL TALLER (ARCHIVO FÍSICO)')}
        </div>

      </div>
    </div>
  );
}
