import React, { useState, useEffect } from 'react';
import { 
  Printer, 
  X, 
  FolderArchive 
} from 'lucide-react';
import { formatCurrency, formatDate, ORDER_STATUSES, PAYMENT_METHODS, escapeHtml } from '../utils/formatters';
import { isPieceExcludedFromCutPlan } from '../utils/cutOptimizer';

export default function PrintOrderDossierModal({ 
  order, 
  transactions = [], 
  settings = {}, 
  onClose 
}) {
  const [isPrinting, setIsPrinting] = useState(false);

  // Garantizar modo claro nativo y fondo blanco durante la impresión
  useEffect(() => {
    const handleBeforePrint = () => {
      setIsPrinting(true);
      document.documentElement.classList.remove('dark');
      document.documentElement.style.backgroundColor = '#ffffff';
      document.body.style.backgroundColor = '#ffffff';
    };
    const handleAfterPrint = () => {
      setIsPrinting(false);
      const savedTheme = localStorage.getItem('tk_theme');
      if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark');
      }
      document.documentElement.style.backgroundColor = '';
      document.body.style.backgroundColor = '';
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  if (!order) return null;

  const currency = settings?.currency_symbol || '$';
  const cutlist = order.cutlist || [];
  const blueprints = order.blueprints || [];

  // Filtrar cobros/pagos vinculados a este pedido
  const orderTransactions = transactions.filter(t => t.order_id === order.id);

  const totalPrice = Number(order.total_price) || 0;
  const depositPaid = Number(order.deposit_paid) || 0;
  const balancePending = Number(order.balance_pending) || 0;

  const handlePrint = () => {
    const printContent = document.getElementById('printable-order-dossier');
    if (!printContent) {
      window.print();
      return;
    }

    // Eliminar iframe previo si existiera
    const existingFrame = document.getElementById('print-order-dossier-iframe');
    if (existingFrame) {
      existingFrame.remove();
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'print-order-dossier-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow.document;

    // Copiar hojas de estilo del documento actual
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
          <title>Hoja de Taller - Orden ${escapeHtml(order.order_number)}</title>
          ${stylesHtml}
          <style>
            @page {
              size: A4 portrait;
              margin: 0 !important;
            }
            html, body {
              margin: 0 !important;
              padding: 6mm 8mm !important;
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
            .break-inside-avoid, .print-card {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            table {
              page-break-inside: auto !important;
              border-collapse: collapse !important;
              width: 100% !important;
            }
            thead {
              display: table-header-group !important;
            }
            tr {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
          </style>
        </head>
        <body style="background-color: #ffffff; color: #000000; margin: 0; padding: 6mm 8mm;">
          <div class="font-sans text-xs space-y-2 monochrome-sheet" style="width: 100%; max-width: 100%; background-color: #ffffff; color: #000000; box-sizing: border-box;">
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

    // Esperar a que el navegador procese los estilos en el iframe y lanzar la impresión
    setTimeout(() => {
      try {
        iframe.contentWindow.onafterprint = cleanup;
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.warn('Iframe print falló, usando window.print fallback:', err);
        window.print();
        cleanup();
      } finally {
        setTimeout(cleanup, 60000);
      }
    }, 300);
  };

  const statusObj = ORDER_STATUSES.find(s => s.id === order.status) || { label: order.status };

  return (
    <div 
      className={
        isPrinting 
          ? "w-full bg-white p-0 m-0 static print-modal-backdrop" 
          : "fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto print-modal-backdrop"
      }
      style={isPrinting ? { backgroundColor: '#ffffff', padding: 0, margin: 0, position: 'static' } : undefined}
    >
      <div 
        className={
          isPrinting
            ? "w-full bg-white p-0 m-0 static border-0 rounded-none shadow-none max-w-none print-modal-container"
            : "rounded-xl shadow-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto border border-black print-modal-container"
        }
        style={{ backgroundColor: '#ffffff', color: '#000000' }}
      >
        
        {/* =========================================================================
            BARRA DE ACCIÓN SUPERIOR (NO IMPRIMIBLE)
           ========================================================================= */}
        {!isPrinting && (
          <div className="bg-slate-900 text-white p-3.5 rounded-t-xl flex items-center justify-between no-print sticky top-0 z-20 shadow-lg border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-sm">
                <FolderArchive className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-black uppercase tracking-wider block text-amber-400">
                  Hoja de Taller (Fondo Blanco • Tóner Negro A4)
                </span>
                <span className="text-[11px] text-slate-300">
                  Orden N° {order.order_number} • {order.client_name}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Botón Imprimir en A4 de alta visibilidad (Ámbar brillante con texto oscuro) */}
              <button
                onClick={handlePrint}
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-xl transition-all active:scale-95 border-2 border-amber-200"
                style={{ backgroundColor: '#fbbf24', color: '#090d16', borderColor: '#fef08a' }}
                title="Abrir diálogo de impresión para impresora láser A4"
              >
                <Printer className="w-4 h-4 text-slate-950" style={{ color: '#090d16' }} />
                <span className="font-black uppercase tracking-wider text-xs">Imprimir en A4</span>
              </button>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white text-base font-bold w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors border border-slate-700"
                title="Cerrar vista previa"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            HOJA DE TALLER MONOCROMÁTICA A4 (FONDO BLANCO PURO Y CONTENIDO NEGRO)
           ========================================================================= */}
        <div 
          className="p-4 sm:p-5 font-sans text-xs space-y-2 monochrome-sheet" 
          id="printable-order-dossier"
          style={{ backgroundColor: '#ffffff', color: '#000000', width: '100%', boxSizing: 'border-box' }}
        >
          
          {/* 1. ENCABEZADO MONOCROMÁTICO CON BORDE NEGRO */}
          <div 
            className="border-2 border-black p-2 space-y-1"
            style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}
          >
            {/* Fila Superior: Taller y N° de Orden */}
            <div 
              className="flex flex-col sm:flex-row sm:items-center justify-between pb-1 border-b border-black gap-1"
              style={{ borderColor: '#000000' }}
            >
              <div className="flex items-center gap-2.5">
                <img
                  src={`${window.location.origin}/logo-kmnd-mark.png`}
                  alt="KMND"
                  style={{ width: '34px', height: '34px', objectFit: 'contain' }}
                />
                <div>
                  <span className="font-black text-xs sm:text-sm tracking-wide uppercase block" style={{ color: '#000000' }}>
                    {settings?.business_name || 'TALLER KATMANDÚ'}
                  </span>
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-neutral-800" style={{ color: '#000000' }}>
                    HOJA DE TALLER & GUÍA DE FABRICACIÓN
                  </span>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <span 
                  className="font-mono text-xs sm:text-sm font-black px-2 py-0.5 border-2 border-black inline-block"
                  style={{ backgroundColor: '#ffffff', color: '#000000', borderColor: '#000000' }}
                >
                  ORDEN: {order.order_number}
                </span>
                <div className="text-[9.5px] font-bold mt-0.5" style={{ color: '#000000' }}>
                  PRIORIDAD: <span className="uppercase">{order.priority || 'Normal'}</span> • ESTADO: <span className="uppercase">{statusObj.label}</span>
                </div>
              </div>
            </div>

            {/* Mueble / Proyecto */}
            <div className="pt-0.5">
              <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Mueble / Trabajo</span>
              <h1 className="text-sm sm:text-base font-black uppercase tracking-tight text-black leading-tight" style={{ color: '#000000' }}>
                {order.title}
              </h1>
            </div>

            {/* Grilla de Datos Clave: Cliente, Lugar, Fecha y Montaje */}
            <div 
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-black text-[10.5px]"
              style={{ borderColor: '#000000', color: '#000000' }}
            >
              <div>
                <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Cliente</span>
                <span className="font-bold block" style={{ color: '#000000' }}>{order.client_name}</span>
                {order.client_phone && (
                  <span className="text-[9.5px] block font-mono" style={{ color: '#000000' }}>Tel: {order.client_phone}</span>
                )}
              </div>

              <div>
                <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Dirección / Destino</span>
                <span className="font-semibold block" style={{ color: '#000000' }}>{order.client_address || 'Retira en taller'}</span>
              </div>

              <div>
                <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Fecha de Entrega</span>
                <span 
                  className="font-black border border-black px-1.5 py-0.5 inline-block mt-0.5"
                  style={{ backgroundColor: '#ffffff', color: '#000000', borderColor: '#000000' }}
                >
                  {order.delivery_date_promised ? formatDate(order.delivery_date_promised) : 'A coordinar'}
                </span>
              </div>

              <div>
                <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Colocación</span>
                <span className="font-bold block" style={{ color: '#000000' }}>
                  {order.installation_required === 1 ? '[X] Colocación en Obra' : '[X] Retiro en Taller'}
                </span>
              </div>
            </div>

          </div>

          {/* 2. CONTROL DE PLATA & SALDO PENDIENTE */}
          <div 
            className="border border-black p-1.5 print-card"
            style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div className="flex items-center gap-3">
                <div>
                  <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Precio Total</span>
                  <span className="text-xs sm:text-sm font-black" style={{ color: '#000000' }}>{formatCurrency(totalPrice, currency)}</span>
                </div>
                <div className="pl-2.5 border-l border-black" style={{ borderColor: '#000000' }}>
                  <span className="text-[8.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Seña Recibida</span>
                  <span className="text-xs sm:text-sm font-black" style={{ color: '#000000' }}>{formatCurrency(depositPaid, currency)}</span>
                </div>
                <div className="pl-2.5 border-l-2 border-black" style={{ borderColor: '#000000' }}>
                  <span className="text-[8.5px] uppercase font-black block" style={{ color: '#000000' }}>SALDO A COBRAR EN ENTREGA</span>
                  <span 
                    className="text-xs sm:text-sm font-black px-1.5 py-0.5 border border-black inline-block"
                    style={{ backgroundColor: '#ffffff', color: '#000000', borderColor: '#000000' }}
                  >
                    {balancePending > 0 ? formatCurrency(balancePending, currency) : 'SALDADO ✓'}
                  </span>
                </div>
              </div>

              {/* Detalle compacto de cobros */}
              {orderTransactions.length > 0 && (
                <div className="text-[9.5px] sm:text-right border-t sm:border-t-0 pt-0.5 sm:pt-0" style={{ color: '#000000' }}>
                  <span className="font-bold block">Cobros en libro diario:</span>
                  {orderTransactions.map(t => (
                    <span key={t.id} className="block font-mono">
                      {formatDate(t.date)}: {formatCurrency(t.amount, currency)} ({PAYMENT_METHODS[t.payment_method] || t.payment_method})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. CHECKLIST PRÁCTICO DE FABRICACIÓN (6 FASES CON CASILLEROS CLAROS) */}
          <div 
            className="border-2 border-black p-2 print-card"
            style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}
          >
            <div 
              className="flex items-center justify-between pb-1 mb-1 border-b border-black"
              style={{ borderColor: '#000000' }}
            >
              <span className="font-black text-[11px] sm:text-xs uppercase tracking-wider" style={{ color: '#000000' }}>
                Checklist de Taller (Ir tildando con lápiz al avanzar)
              </span>
              <span className="text-[9.5px] font-bold" style={{ color: '#000000' }}>
                [✓] Control de Procesos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              
              {/* Columna Izquierda: Fases 1, 2, 3 */}
              <div className="space-y-1">
                
                {/* Fase 1 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    1. Acopio & Preparación
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Medidas y replanteo verificados en obra / planos OK</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Placas y tapacantos recibidos en taller</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Herrajes acopiados (correderas, bisagras, tornillería)</span>
                    </div>
                  </div>
                </div>

                {/* Fase 2 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    2. Corte & Canteado
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Corte de placas según despiece / mapa 2D</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Tapacantos pegados y refilados parejos</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Ranurado para fondos y rebajes listos</span>
                    </div>
                  </div>
                </div>

                {/* Fase 3 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    3. Mecanizados & Módulos
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Perforado cazoletas 35mm, cremalleras y ensamble</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Cajas armadas y escuadradas (control diagonales)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Fondos clavados / atornillados</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Columna Derecha: Fases 4, 5, 6 */}
              <div className="space-y-1">
                
                {/* Fase 4 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    4. Cajones, Puertas & Frentes
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Correderas colocadas a nivel</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Cajones armados y probados (deslizan suave)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Puertas montadas y luces calibradas (2-3 mm)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Tiradores / manijas colocados</span>
                    </div>
                  </div>
                </div>

                {/* Fase 5 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    5. Terminación & Limpieza
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Limpieza de cola/cemento de contacto con solvente</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Retoque de filos y repaso sin rayas</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Prueba final de apertura y cierre de todo</span>
                    </div>
                  </div>
                </div>

                {/* Fase 6 */}
                <div className="border border-black p-1 space-y-0.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
                  <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black" style={{ borderColor: '#000000' }}>
                    6. Embalaje, Entrega & Cobro
                  </span>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Mueble embalado con esquineros protegidos</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Bolsa de tornillería y tarugos para obra lista</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Entregado / colocado en obra</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-bold">
                      <div className="w-3 h-3 border-2 border-black shrink-0" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                      <span>Cobrado saldo de {formatCurrency(balancePending, currency)}</span>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          </div>

          {/* 4. DESPIECE DE TALLER (LISTA DE CORTES EN TABLA CON BORDES NEGROS) */}
          <div 
            className="border-2 border-black p-1.5 print-card"
            style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}
          >
            <div 
              className="flex items-center justify-between pb-0.5 mb-1 border-b border-black"
              style={{ borderColor: '#000000' }}
            >
              <span className="font-black text-[11px] sm:text-xs uppercase tracking-wider" style={{ color: '#000000' }}>
                Despiece de Taller ({cutlist.length} piezas) - Medidas en milímetros (mm)
              </span>
              <span className="text-[9.5px] font-bold" style={{ color: '#000000' }}>
                [✓] Corte y Canteado en Banco
              </span>
            </div>

            {cutlist.length === 0 ? (
              <div className="p-1 border border-dashed border-black text-center italic text-[9.5px]" style={{ borderColor: '#000000', color: '#000000' }}>
                Sin despiece cargado para este pedido.
              </div>
            ) : (
              <div className="border border-black overflow-x-auto" style={{ borderColor: '#000000' }}>
                <table className="w-full text-left text-[9.5px]" style={{ borderCollapse: 'collapse', backgroundColor: '#ffffff', color: '#000000' }}>
                  <thead className="border-b border-black font-black text-[8.5px] uppercase" style={{ borderColor: '#000000', color: '#000000' }}>
                    <tr style={{ borderColor: '#000000' }}>
                      <th className="py-0.5 px-1 text-center w-6 border-r border-black" style={{ borderColor: '#000000' }}>#</th>
                      <th className="py-0.5 px-1.5 border-r border-black" style={{ borderColor: '#000000' }}>Pieza / Módulo</th>
                      <th className="py-0.5 px-1 text-center w-7 border-r border-black" style={{ borderColor: '#000000' }}>Cant</th>
                      <th className="py-0.5 px-1 text-right w-11 border-r border-black" style={{ borderColor: '#000000' }}>Largo</th>
                      <th className="py-0.5 px-1 text-right w-11 border-r border-black" style={{ borderColor: '#000000' }}>Ancho</th>
                      <th className="py-0.5 px-1 text-center w-9 border-r border-black" style={{ borderColor: '#000000' }}>Esp.</th>
                      <th className="py-0.5 px-1.5 border-r border-black" style={{ borderColor: '#000000' }}>Material / Color</th>
                      <th className="py-0.5 px-1.5 border-r border-black" style={{ borderColor: '#000000' }}>Cantos (L1 L2 A1 A2)</th>
                      <th className="py-0.5 px-1 text-center w-7 border-r border-black" style={{ borderColor: '#000000' }}>Corte</th>
                      <th className="py-0.5 px-1 text-center w-7" style={{ borderColor: '#000000' }}>Canto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-[9.5px]" style={{ borderColor: '#000000' }}>
                    {cutlist.map((item, idx) => (
                      <tr key={idx} style={{ borderColor: '#000000' }}>
                        <td className="py-0.5 px-1 text-center font-bold text-[8.5px] border-r border-black" style={{ borderColor: '#000000' }}>{idx + 1}</td>
                        <td className="py-0.5 px-1.5 font-bold border-r border-black" style={{ borderColor: '#000000' }}>{item.piece_name}</td>
                        <td className="py-0.5 px-1 text-center font-black border-r border-black" style={{ borderColor: '#000000' }}>{item.qty}</td>
                        <td className="py-0.5 px-1 text-right font-mono font-bold border-r border-black" style={{ borderColor: '#000000' }}>{item.length}</td>
                        <td className="py-0.5 px-1 text-right font-mono font-bold border-r border-black" style={{ borderColor: '#000000' }}>{item.width}</td>
                        <td className="py-0.5 px-1 text-center font-mono border-r border-black" style={{ borderColor: '#000000' }}>{item.thickness} mm</td>
                        <td className="py-0.5 px-1.5 border-r border-black" style={{ borderColor: '#000000' }}>
                          {item.material || '-'}
                          {isPieceExcludedFromCutPlan(item) && (
                            <span className="ml-1 font-bold text-[8px]">[Sin corte 2D]</span>
                          )}
                        </td>
                        <td className="py-0.5 px-1.5 text-[8.5px] border-r border-black" style={{ borderColor: '#000000' }}>
                          {item.edge_L1 && item.edge_L1 !== 'No' ? `L1:${item.edge_L1} ` : ''}
                          {item.edge_L2 && item.edge_L2 !== 'No' ? `L2:${item.edge_L2} ` : ''}
                          {item.edge_W1 && item.edge_W1 !== 'No' ? `A1:${item.edge_W1} ` : ''}
                          {item.edge_W2 && item.edge_W2 !== 'No' ? `A2:${item.edge_W2}` : ''}
                          {(!item.edge_L1 || item.edge_L1 === 'No') && (!item.edge_L2 || item.edge_L2 === 'No') && 
                           (!item.edge_W1 || item.edge_W1 === 'No') && (!item.edge_W2 || item.edge_W2 === 'No') ? '-' : ''}
                        </td>
                        <td className="py-0.5 px-1 text-center border-r border-black" style={{ borderColor: '#000000' }}>
                          <div className="w-2.5 h-2.5 border border-black mx-auto" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                        </td>
                        <td className="py-0.5 px-1 text-center" style={{ borderColor: '#000000' }}>
                          <div className="w-2.5 h-2.5 border border-black mx-auto" style={{ backgroundColor: '#ffffff', borderColor: '#000000' }}></div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. PLANOS Y NOTAS / MEDIDAS TOMADAS EN OBRA A MANO (2 RENGLONES PUNTEADOS) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 print-card">
            
            {/* Planos adjuntos */}
            <div className="border border-black p-1.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
              <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black mb-0.5" style={{ borderColor: '#000000' }}>
                Planos Técnicos ({blueprints.length})
              </span>
              {blueprints.length === 0 ? (
                <p className="text-[9.5px] italic py-0.5 text-neutral-700" style={{ color: '#000000' }}>
                  Sin planos digitales en sistema. Adjuntar plano en papel a esta carpeta.
                </p>
              ) : (
                <div className="space-y-0.5 pt-0.5 text-[9.5px]">
                  {blueprints.map((bp, idx) => (
                    <div key={idx} className="flex items-center gap-1 font-bold">
                      <span>•</span>
                      <span className="truncate">{bp.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Notas del sistema y renglones para anotar a mano */}
            <div className="border border-black p-1.5" style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}>
              <span className="text-[9.5px] font-black uppercase tracking-wider block pb-0.5 border-b border-black mb-0.5" style={{ borderColor: '#000000' }}>
                Notas & Medidas de Obra (Anotaciones a mano)
              </span>
              {order.notes && (
                <div className="text-[9px] font-bold pb-0.5 border-b border-black mb-0.5" style={{ borderColor: '#000000' }}>
                  Nota del pedido: {order.notes}
                </div>
              )}
              <div className="space-y-1 pt-0.5">
                <div className="border-b border-dashed border-black h-3" style={{ borderColor: '#000000' }}></div>
                <div className="border-b border-dashed border-black h-3" style={{ borderColor: '#000000' }}></div>
              </div>
            </div>

          </div>

          {/* 6. CONSTANCIA RÁPIDA DE ENTREGA Y SALDO (SIN BUROCRACIA) */}
          <div 
            className="border-2 border-black p-1.5 print-card"
            style={{ backgroundColor: '#ffffff', borderColor: '#000000', color: '#000000' }}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5">
              <div>
                <span className="font-black text-[10.5px] uppercase block" style={{ color: '#000000' }}>
                  ENTREGA DEL TRABAJO & COBRO FINAL
                </span>
                <span className="text-[8.5px] text-neutral-700" style={{ color: '#000000' }}>
                  Trabajo recibido e instalado conforme lo especificado.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[9.5px]">
                <div>
                  <span className="text-[7.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Fecha de Entrega</span>
                  <span className="font-mono font-bold" style={{ color: '#000000' }}>____ / ____ / 202___</span>
                </div>
                <div>
                  <span className="text-[7.5px] uppercase font-black block" style={{ color: '#000000' }}>Saldo Cobrado</span>
                  <span className="font-mono font-bold" style={{ color: '#000000' }}>{currency} _________________</span>
                </div>
                <div>
                  <span className="text-[7.5px] uppercase font-bold block text-neutral-700" style={{ color: '#000000' }}>Firma Cliente</span>
                  <span className="font-mono font-bold" style={{ color: '#000000' }}>_______________________</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pie de página discreto */}
          <div 
            className="pt-0.5 flex items-center justify-between text-[7.5px] border-t border-black text-neutral-600"
            style={{ borderColor: '#000000', color: '#000000' }}
          >
            <span>{settings?.business_name || 'Taller Katmandú'} • Hoja de Fabricación A4 Tóner Negro</span>
            <span>Orden N° {order.order_number}</span>
          </div>

        </div>

      </div>
    </div>
  );
}
