// Utilidad centralizada para imprimir cualquier elemento en un iframe A4 aislado (siempre fondo blanco puro, inmune al Modo Oscuro)
import { escapeHtml } from './formatters';

export function printElementInIframe(elementId, docTitle = 'Taller Katmandú (KMND)', options = {}) {
  const el = document.getElementById(elementId);
  if (!el) {
    window.print();
    return;
  }

  const orientation = options.landscape ? 'landscape' : 'portrait';
  const padding = options.padding || '8mm 10mm';

  // Recolectar estilos activos de la app (sin clase .dark en el <html> del iframe!)
  const styleNodes = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map(node => node.outerHTML)
    .join('\n');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.top = '-10000px';
  iframe.style.left = '-10000px';
  iframe.style.width = options.landscape ? '297mm' : '210mm';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow.document;
  iframeDoc.open();
  iframeDoc.write(`<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(docTitle)}</title>
    ${styleNodes}
    <style>
      @page { margin: 0 !important; size: A4 ${orientation}; }
      html, body {
        color-scheme: light !important;
        background: #ffffff !important;
        color: #111827 !important;
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: auto !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print { display: none !important; }
      .overflow-x-auto, .overflow-y-auto { overflow: visible !important; max-height: none !important; }
      tr, .break-inside-avoid { break-inside: avoid !important; page-break-inside: avoid !important; }
    </style>
  </head>
  <body style="background:#ffffff;color:#111827;padding:${padding};box-sizing:border-box;">
    ${el.outerHTML}
  </body>
</html>`);
  iframeDoc.close();

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (iframe && iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  setTimeout(() => {
    try {
      const win = iframe.contentWindow;
      win.onafterprint = cleanup;
      win.focus();
      win.print();
    } catch {
      window.print();
      cleanup();
    } finally {
      // Fallback amplio (60s) en caso de que el navegador no dispare onafterprint
      setTimeout(cleanup, 60000);
    }
  }, 300);
}
