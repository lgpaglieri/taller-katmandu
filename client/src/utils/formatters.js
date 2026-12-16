// Formateadores y utilidades para Taller Katmandú

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCurrency(amount, symbol = '$') {
  if (amount === undefined || amount === null || isNaN(amount)) return `${symbol} 0`;
  const num = Math.round(Number(amount));
  return `${symbol} ${num.toLocaleString('es-AR')}`;
}

export function formatDate(dateString) {
  if (!dateString) return '-';
  try {
    const parts = dateString.slice(0, 10).split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateString;
  } catch (e) {
    return dateString;
  }
}

export function getDeliveryUrgency(deliveryDate, status) {
  if (!deliveryDate) return null;
  if (['entregado', 'cancelado', 'no_aprobado'].includes(status)) return null;

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const parts = deliveryDate.slice(0, 10).split('-');
    if (parts.length !== 3) return null;
    const targetDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    targetDate.setHours(0, 0, 0, 0);

    const diffMs = targetDate.getTime() - today.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        type: 'overdue',
        days: Math.abs(diffDays),
        label: `Atrasado ${Math.abs(diffDays)}d`,
        badgeClass: 'bg-rose-950 text-rose-200 border border-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)] animate-pulse font-black'
      };
    }
    if (diffDays === 0) {
      return {
        type: 'today',
        days: 0,
        label: '¡Entrega HOY!',
        badgeClass: 'bg-amber-950 text-amber-300 border border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)] font-black'
      };
    }
    if (diffDays === 1) {
      return {
        type: 'tomorrow',
        days: 1,
        label: 'Entrega Mañana',
        badgeClass: 'bg-amber-900/90 text-amber-200 border border-amber-500 font-bold'
      };
    }
    if (diffDays <= 3) {
      return {
        type: 'soon',
        days: diffDays,
        label: `En ${diffDays} días`,
        badgeClass: 'bg-yellow-950/80 text-yellow-300 border border-yellow-600 font-bold'
      };
    }
    return {
      type: 'normal',
      days: diffDays,
      label: `En ${diffDays}d`,
      badgeClass: 'bg-slate-800 text-slate-300 border border-slate-700 font-medium'
    };
  } catch (e) {
    return null;
  }
}

export const ORDER_STATUSES = [
  { 
    id: 'presupuesto', 
    label: '1. Presupuesto', 
    color: 'bg-cyan-950/80 text-cyan-300 border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.3)]',
    neonColor: 'cyan',
    cardBorder: 'border-l-cyan-400',
    colTop: 'border-t-4 border-t-cyan-400',
    headerText: 'text-cyan-400',
    badge: 'bg-cyan-950 text-cyan-300 border border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.3)]'
  },
  { 
    id: 'confirmado', 
    label: '2. Confirmado', 
    color: 'bg-sky-950/80 text-sky-300 border-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.3)]',
    neonColor: 'sky',
    cardBorder: 'border-l-sky-400',
    colTop: 'border-t-4 border-t-sky-400',
    headerText: 'text-sky-400',
    badge: 'bg-sky-950 text-sky-300 border border-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.3)]'
  },
  { 
    id: 'en_planos', 
    label: '3. En Planos', 
    color: 'bg-indigo-950/80 text-indigo-300 border-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.3)]',
    neonColor: 'indigo',
    cardBorder: 'border-l-indigo-400',
    colTop: 'border-t-4 border-t-indigo-400',
    headerText: 'text-indigo-400',
    badge: 'bg-indigo-950 text-indigo-300 border border-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.3)]'
  },
  { 
    id: 'materiales_listos', 
    label: '4. Materiales Listos', 
    color: 'bg-fuchsia-950/80 text-fuchsia-300 border-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.3)]',
    neonColor: 'fuchsia',
    cardBorder: 'border-l-fuchsia-400',
    colTop: 'border-t-4 border-t-fuchsia-400',
    headerText: 'text-fuchsia-400',
    badge: 'bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.3)]'
  },
  { 
    id: 'en_corte', 
    label: '5. En Corte', 
    color: 'bg-amber-950/80 text-amber-300 border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.35)]',
    neonColor: 'amber',
    cardBorder: 'border-l-amber-400',
    colTop: 'border-t-4 border-t-amber-400',
    headerText: 'text-amber-400',
    badge: 'bg-amber-950 text-amber-300 border border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.35)]'
  },
  { 
    id: 'en_armado', 
    label: '6. En Armado / Lustre', 
    color: 'bg-orange-950/80 text-orange-300 border-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.35)]',
    neonColor: 'orange',
    cardBorder: 'border-l-orange-400',
    colTop: 'border-t-4 border-t-orange-400',
    headerText: 'text-orange-400',
    badge: 'bg-orange-950 text-orange-300 border border-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.35)]'
  },
  { 
    id: 'listo_entrega', 
    label: '7. Listo p/ Entrega', 
    color: 'bg-emerald-950/80 text-emerald-300 border-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.35)]',
    neonColor: 'emerald',
    cardBorder: 'border-l-emerald-400',
    colTop: 'border-t-4 border-t-emerald-400',
    headerText: 'text-emerald-400',
    badge: 'bg-emerald-950 text-emerald-300 border border-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.35)]'
  },
  { 
    id: 'entregado', 
    label: '8. Entregado y Cobrado', 
    color: 'bg-lime-950/80 text-lime-300 border-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.35)]',
    neonColor: 'lime',
    cardBorder: 'border-l-lime-400',
    colTop: 'border-t-4 border-t-lime-400',
    headerText: 'text-lime-400',
    badge: 'bg-lime-950 text-lime-300 border border-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.35)]'
  },
];

export const CATEGORY_LABELS = {
  // Ingresos
  seña_pedido: 'Seña de Pedido',
  saldo_pedido: 'Cobro de Saldo',
  venta_stock: 'Venta de Stock / Tablas',
  otros_ingresos: 'Otros Ingresos',
  ajuste_saldo: 'Ajuste / Arqueo de Saldo',
  // Egresos
  maderas_placas: 'Maderas y Placas',
  herrajes: 'Herrajes e Insumos',
  insumos_taller: 'Insumos de Taller',
  maquinaria_herramientas: 'Herramientas / Maquinaria',
  alquiler_taller: 'Alquiler del Taller',
  servicios_luz: 'Luz Trifásica / Servicios',
  sueldos_mano_obra: 'Sueldos / Mano de Obra',
  flete_traslado: 'Fletes y Traslados',
  retiro_ganancias: 'Retiro del Dueño',
  devolucion_sena: 'Devolución de Seña',
  mantenimiento: 'Mantenimiento y Afilado',
  otros_gastos: 'Otros Gastos'
};

export const PAYMENT_METHODS = {
  efectivo: 'Efectivo (Caja Taller)',
  transferencia: 'Transferencia Bancaria',
  mercadopago: 'Mercado Pago / Digital',
  cheque: 'Cheque',
  otro: 'Otro Medio'
};

export const CONTACT_CHANNELS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'whatsapp', label: 'WhatsApp Directo' },
  { id: 'recomendacion', label: 'Recomendación / Boca en boca' },
  { id: 'facebook', label: 'Facebook / Marketplace' },
  { id: 'mercadolibre', label: 'Mercado Libre' },
  { id: 'google', label: 'Google / Maps' },
  { id: 'web', label: 'Sitio Web' },
  { id: 'cliente_recurrente', label: 'Cliente Recurrente' },
  { id: 'local_taller', label: 'Visita al Taller / Local' },
  { id: 'otro', label: 'Otro' }
];

export function getContactChannelLabel(channelId) {
  if (!channelId) return 'Sin especificar';
  const found = CONTACT_CHANNELS.find(c => c.id === channelId);
  return found ? found.label : channelId;
}

export const QUOTE_STATUSES = {
  borrador: {
    id: 'borrador',
    label: 'Borrador',
    badge: 'bg-slate-800 text-slate-300 border border-slate-600',
    color: 'text-slate-400'
  },
  enviado: {
    id: 'enviado',
    label: 'Enviado / En Negociación',
    badge: 'bg-cyan-950 text-cyan-300 border border-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.3)]',
    color: 'text-cyan-400'
  },
  aprobado: {
    id: 'aprobado',
    label: 'Aprobado (Pedido Generado)',
    badge: 'bg-emerald-950 text-emerald-300 border border-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.35)]',
    color: 'text-emerald-400'
  },
  no_aprobado: {
    id: 'no_aprobado',
    label: 'No Aprobado / Rechazado',
    badge: 'bg-rose-950 text-rose-300 border border-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.35)]',
    color: 'text-rose-400'
  }
};

export const REJECTION_REASONS = [
  'Precio elevado / Fuera de presupuesto',
  'Tiempo de entrega demasiado largo',
  'Eligió otro taller / producto',
  'Proyecto cancelado o suspendido por el cliente',
  'Sin respuesta del cliente',
  'Otro motivo'
];
