import React, { useState, useEffect } from 'react';
import { 
  Kanban, 
  List, 
  Plus, 
  Search, 
  Filter, 
  Calendar, 
  Phone, 
  MapPin, 
  FileText, 
  Upload, 
  Eye, 
  Download, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ArrowRight,
  DollarSign,
  Printer,
  ChevronDown,
  Hammer,
  ChevronLeft,
  ChevronRight,
  Scissors,
  XCircle,
  Check,
  Percent,
  Tag,
  FolderArchive,
  MessageSquare,
  FileCheck,
  X,
  RotateCcw,
  Edit
} from 'lucide-react';
import { formatCurrency, formatDate, ORDER_STATUSES, REJECTION_REASONS, PAYMENT_METHODS, getDeliveryUrgency, getContactChannelLabel } from '../utils/formatters';
import { api } from '../services/api';
import { isPieceExcludedFromCutPlan, getPieceExclusionLabel } from '../utils/cutOptimizer';
import WhatsAppModal from './WhatsAppModal';

export default function OrdersPipeline({ 
  orders, 
  onRefresh, 
  onNewOrder, 
  onEditOrder, 
  settings,
  onPrintCutlist,
  onOptimizeCutlist,
  onPrintDossier,
  onPrintDeliveryReceipt
}) {
  const currency = settings?.currency_symbol || '$';
  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'list'
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  
  // Modal de Detalle
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Mantener sincronizado el pedido abierto en el modal de detalle cuando se guarda un croquis 2D
  useEffect(() => {
    if (!selectedOrder) return;
    const fresh = orders.find(o => o.id === selectedOrder.id);
    if (fresh && fresh !== selectedOrder) {
      setSelectedOrder(fresh);
    }
  }, [orders, selectedOrder]);

  // Modal WhatsApp Directo
  const [whatsAppModalOrder, setWhatsAppModalOrder] = useState(null);
  
  // Modal de Pago
  const [paymentModalOrder, setPaymentModalOrder] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('transferencia');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Modal para registrar presupuesto como No Aprobado
  const [rejectOrderModal, setRejectOrderModal] = useState({
    isOpen: false,
    order: null,
    reason: REJECTION_REASONS[0],
    customReason: '',
    notes: ''
  });

  // Subida de Plano
  const [uploadingBlueprint, setUploadingBlueprint] = useState(false);

  // Métricas rápidas de aprobación de pedidos
  const noAprobadosCount = orders.filter(o => o.status === 'no_aprobado').length;
  const aprobadosCount = orders.filter(o => !['presupuesto', 'no_aprobado', 'cancelado'].includes(o.status)).length;
  const totalDecididosOrders = aprobadosCount + noAprobadosCount;
  const tasaAprobacionOrders = totalDecididosOrders > 0 
    ? Math.round((aprobadosCount / totalDecididosOrders) * 100) 
    : 0;

  // Filtrado de pedidos
  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      (o.client_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.order_number || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.rejection_reason || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' 
      ? o.status !== 'no_aprobado' // Por defecto no mezclar rechazados en el kanban normal a menos que se filtre
      : o.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || o.priority === priorityFilter;

    return matchesSearch && matchesStatus && matchesPriority;
  });

  // Cambiar estado rápido
  const handleQuickStatusChange = async (orderId, newStatus) => {
    if (newStatus === 'no_aprobado') {
      const ord = orders.find(o => o.id === orderId);
      if (ord) {
        setRejectOrderModal({
          isOpen: true,
          order: ord,
          reason: ord.rejection_reason || REJECTION_REASONS[0],
          customReason: '',
          notes: ord.notes || ''
        });
      }
      return;
    }

    try {
      await api.updateOrderStatus(orderId, newStatus);
      onRefresh();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, status: newStatus }));
      }
    } catch (err) {
      alert('Error al actualizar estado: ' + err.message);
    }
  };

  // Confirmar rechazo de presupuesto en pedido
  const handleConfirmOrderReject = async () => {
    if (!rejectOrderModal.order) return;
    const finalReason = rejectOrderModal.reason === 'Otro motivo' && rejectOrderModal.customReason.trim()
      ? rejectOrderModal.customReason.trim()
      : rejectOrderModal.reason;

    try {
      await api.updateOrderStatus(rejectOrderModal.order.id, 'no_aprobado', {
        rejection_reason: finalReason
      });
      setRejectOrderModal({ ...rejectOrderModal, isOpen: false });
      onRefresh();
      if (selectedOrder && selectedOrder.id === rejectOrderModal.order.id) {
        setSelectedOrder(prev => ({
          ...prev,
          status: 'no_aprobado',
          rejection_reason: finalReason,
          rejected_at: new Date().toISOString().slice(0, 10)
        }));
      }
    } catch (err) {
      alert('Error al registrar presupuesto no aprobado: ' + err.message);
    }
  };

  // Subir plano al pedido
  const handleFileUpload = async (e, orderId) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingBlueprint(true);
      const res = await api.uploadOrderBlueprint(orderId, file);
      alert('Plano subido con éxito');
      onRefresh();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(prev => ({
          ...prev,
          blueprints: res.blueprints
        }));
      }
    } catch (err) {
      alert('Error al subir plano: ' + err.message);
    } finally {
      setUploadingBlueprint(false);
    }
  };

  // Registrar Cobro
  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!paymentModalOrder || !paymentAmount) return;

    try {
      setIsSubmittingPayment(true);
      await api.addOrderPayment(paymentModalOrder.id, {
        amount: Number(paymentAmount),
        payment_method: paymentMethod,
        date: paymentDate,
        description: paymentNotes || `Cobro Pedido ${paymentModalOrder.order_number} (${paymentModalOrder.client_name})`,
        type: paymentModalOrder.balance_pending - Number(paymentAmount) <= 0 ? 'saldo_pedido' : 'seña_pedido'
      });
      alert('Cobro registrado e ingresado a caja correctamente');
      setPaymentModalOrder(null);
      setPaymentAmount('');
      setPaymentNotes('');
      onRefresh();
      if (selectedOrder && selectedOrder.id === paymentModalOrder.id) {
        // refrescar selectedOrder
        const updated = await api.getOrder(paymentModalOrder.id);
        setSelectedOrder(updated);
      }
    } catch (err) {
      alert('Error al registrar cobro: ' + err.message);
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Modal Eliminar Pedido con opción de Devolver Seña
  const [deleteOrderModal, setDeleteOrderModal] = useState({
    isOpen: false,
    order: null,
    refundDeposit: false,
    refundAmount: '',
    refundMethod: 'transferencia',
    refundDate: new Date().toISOString().slice(0, 10),
    refundNotes: ''
  });
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  // Abrir Modal Confirmar Eliminación de Pedido
  const handleDeleteOrder = (orderOrId) => {
    const targetOrder = typeof orderOrId === 'object'
      ? orderOrId
      : (selectedOrder?.id === orderOrId ? selectedOrder : orders.find(o => o.id === orderOrId));
    if (!targetOrder) return;

    const deposit = Number(targetOrder.deposit_paid) || 0;
    setDeleteOrderModal({
      isOpen: true,
      order: targetOrder,
      refundDeposit: deposit > 0,
      refundAmount: deposit > 0 ? String(deposit) : '',
      refundMethod: 'transferencia',
      refundDate: new Date().toISOString().slice(0, 10),
      refundNotes: deposit > 0
        ? `Devolución de seña por eliminación de Pedido ${targetOrder.order_number} (${targetOrder.client_name})`
        : ''
    });
  };

  // Confirmar eliminación (con o sin devolución de seña en Caja)
  const handleConfirmDeleteOrder = async (e) => {
    e.preventDefault();
    if (!deleteOrderModal.order) return;

    if (deleteOrderModal.refundDeposit) {
      const amt = Number(deleteOrderModal.refundAmount) || 0;
      if (amt <= 0) {
        alert('Ingresá un monto de devolución válido mayor a 0, o desmarcá la opción de devolver la seña.');
        return;
      }
    }

    try {
      setIsDeletingOrder(true);
      const res = await api.deleteOrderWithOptions(deleteOrderModal.order.id, {
        refund_deposit: deleteOrderModal.refundDeposit,
        refund_amount: deleteOrderModal.refundDeposit ? Number(deleteOrderModal.refundAmount) : 0,
        refund_payment_method: deleteOrderModal.refundMethod,
        refund_date: deleteOrderModal.refundDate,
        refund_notes: deleteOrderModal.refundNotes
      });
      setDeleteOrderModal(prev => ({ ...prev, isOpen: false, order: null }));
      setSelectedOrder(null);
      onRefresh();
      if (res?.refunded) {
        alert(`Pedido eliminado y devolución de seña (${formatCurrency(res.refundAmount, currency)}) registrada como egreso en Caja.`);
      }
    } catch (err) {
      alert('Error al eliminar el pedido: ' + err.message);
    } finally {
      setIsDeletingOrder(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Barra de Filtros, Búsqueda y Botón Nuevo Pedido */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Búsqueda y Filtros */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 flex-1">
          <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por cliente, pedido o mueble..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Filtro Estado */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
          >
            <option value="all">Todos los Estados</option>
            {ORDER_STATUSES.map(s => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
            <option value="no_aprobado">✕ No Aprobados / Rechazados ({noAprobadosCount})</option>
          </select>

          {/* Filtro Prioridad */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
          >
            <option value="all">Todas las Prioridades</option>
            <option value="normal">Normal</option>
            <option value="alta">Alta</option>
            <option value="urgente">Urgente 🔥</option>
          </select>

          {/* Indicador de % Aprobación de Presupuestos */}
          {totalDecididosOrders > 0 && (
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 shadow-xs">
              <Percent className="w-3.5 h-3.5 text-amber-700" />
              <span>Aprobación Pedidos: <b>{tasaAprobacionOrders}%</b></span>
              <span className="text-slate-400 font-normal">({aprobadosCount}/{totalDecididosOrders})</span>
            </div>
          )}
        </div>

        {/* Toggle Vista & Nuevo Pedido */}
        <div className="flex items-center gap-3">
          <div className="bg-slate-100 p-1 rounded-lg flex items-center">
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded-md text-xs font-medium flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Vista Tablero Kanban"
            >
              <Kanban className="w-4 h-4" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-md text-xs font-medium flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Vista Lista"
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            <button
              onClick={() => {
                const el = document.getElementById('kanban-scroll-container');
                if (el) el.scrollBy({ left: -380, behavior: 'smooth' });
              }}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-amber-700 hover:bg-white dark:hover:bg-slate-700 rounded transition-all cursor-pointer"
              title="Desplazar a la izquierda"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-bold text-slate-400 px-1 uppercase tracking-wider hidden sm:inline">Desplazar</span>
            <button
              onClick={() => {
                const el = document.getElementById('kanban-scroll-container');
                if (el) el.scrollBy({ left: 380, behavior: 'smooth' });
              }}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-amber-700 hover:bg-white dark:hover:bg-slate-700 rounded transition-all cursor-pointer"
              title="Desplazar a la derecha"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => onNewOrder()}
            className="bg-amber-600 hover:bg-amber-500 text-white font-semibold px-4 py-2 rounded-lg text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo Pedido
          </button>
        </div>

      </div>

      {/* VISTA KANBAN CON BARRA VISIBLE Y SNAP TÁCTIL EN IPHONE/IPAD */}
      {viewMode === 'kanban' && (
        <div 
          id="kanban-scroll-container"
          className="flex gap-3 sm:gap-4 overflow-x-auto pb-6 pt-1 items-start min-h-[520px] sm:min-h-[600px] kanban-scrollbar snap-x snap-mandatory sm:snap-none"
        >
          {ORDER_STATUSES.map(col => {
            const colOrders = filteredOrders.filter(o => o.status === col.id);
            const totalColAmount = colOrders.reduce((sum, o) => sum + (Number(o.total_price) || 0), 0);

            return (
              <div 
                key={col.id} 
                className={`w-[84vw] max-w-[320px] sm:w-72 shrink-0 snap-start bg-[#26211a] dark:bg-[#1c1914] rounded-2xl p-3.5 border border-[#463a2c] flex flex-col max-h-[750px] shadow-lg ${col.colTop || 'border-t-4 border-t-amber-400'}`}
              >
                {/* Cabecera de Columna */}
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className={`font-black text-xs tracking-wider uppercase ${col.headerText || 'text-amber-400'}`}>
                      {col.label}
                    </span>
                    <span className="text-[11px] font-black bg-slate-800 text-slate-100 px-2 py-0.5 rounded-full border border-slate-700 shadow-xs">
                      {colOrders.length}
                    </span>
                  </div>
                  <span className="text-xs font-black text-slate-200">
                    {formatCurrency(totalColAmount, currency)}
                  </span>
                </div>

                {/* Lista de Tarjetas en Columna */}
                <div className="space-y-3 overflow-y-auto flex-1 pr-1 scrollbar-thin">
                  {colOrders.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-xs italic">
                      Sin pedidos en este estado
                    </div>
                  ) : (
                    colOrders.map(order => (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className={`relative bg-[#1c1914] dark:bg-[#231f19] p-4 rounded-xl border-2 border-[#463a2c] shadow-md hover:shadow-2xl transition-all duration-200 cursor-pointer group space-y-3 border-l-[5px] ${col.cardBorder || 'border-l-amber-400'} hover:border-[#bcbcba]/60 hover:scale-[1.01]`}
                      >
                        {/* Header de la tarjeta con N° Pedido, Prioridad y Acciones de Impresión */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-black tracking-wider text-amber-300 bg-amber-950/80 border border-amber-500/60 px-2.5 py-0.5 rounded-md shadow-[0_0_8px_rgba(245,158,11,0.25)]">
                              {order.order_number}
                            </span>
                            {order.priority === 'urgente' && (
                              <span className="text-[10px] font-black uppercase tracking-wider text-rose-200 bg-rose-950 border border-rose-500 px-2 py-0.5 rounded shadow-[0_0_10px_rgba(244,63,94,0.5)] flex items-center gap-1 animate-pulse">
                                🔥 URGENTE
                              </span>
                            )}
                            {order.priority === 'alta' && (
                              <span className="text-[10px] font-black uppercase tracking-wider text-amber-200 bg-amber-950 border border-amber-400 px-2 py-0.5 rounded shadow-[0_0_8px_rgba(251,191,36,0.35)] flex items-center gap-1">
                                ⚡ ALTA
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {onPrintDeliveryReceipt && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPrintDeliveryReceipt(order);
                                }}
                                className="text-slate-400 hover:text-emerald-300 hover:bg-slate-800 p-1 rounded-md transition-colors cursor-pointer"
                                title="Imprimir Remito / Recibo de Entrega Duplicado (A4)"
                              >
                                <FileCheck className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onPrintDossier && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPrintDossier(order);
                                }}
                                className="text-slate-400 hover:text-amber-300 hover:bg-slate-800 p-1 rounded-md transition-colors cursor-pointer"
                                title="Imprimir Carpeta Completa / Ficha Técnica de Pedido"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Título del Mueble y Cliente */}
                        <div>
                          <h4 className="font-black text-white text-sm leading-snug group-hover:text-amber-400 transition-colors tracking-wide drop-shadow-xs">
                            {order.title}
                          </h4>
                          <div className="flex items-center gap-1.5 text-xs mt-1">
                            <span className="text-slate-400 text-[11px]">Cliente:</span>
                            <span className="text-amber-200 font-bold tracking-wide">{order.client_name}</span>
                          </div>
                          {order.client_phone && (
                            <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1 truncate">
                                <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="truncate">{order.client_phone}</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setWhatsAppModalOrder(order);
                                }}
                                className="text-emerald-400 hover:text-emerald-300 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/50 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                                title="Enviar WhatsApp con mensaje pre-cargado"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Fecha, Alerta de Entrega y Badges de Planos / Despiece */}
                        <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-800">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1 text-slate-300 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="font-bold">{order.delivery_date_promised ? formatDate(order.delivery_date_promised) : 'S/ fecha'}</span>
                            </div>
                            {(() => {
                              const urgency = getDeliveryUrgency(order.delivery_date_promised, order.status);
                              if (!urgency) return null;
                              return (
                                <span className={`text-[9px] px-1.5 py-0.2 rounded ${urgency.badgeClass}`}>
                                  {urgency.label}
                                </span>
                              );
                            })()}
                          </div>
                          <div className="flex items-center gap-1">
                            {order.blueprints?.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-cyan-300 bg-cyan-950 border border-cyan-500/60 px-2 py-0.5 rounded shadow-[0_0_8px_rgba(6,182,212,0.3)]">
                                <FileText className="w-3 h-3" /> {order.blueprints.length}p
                              </span>
                            )}
                            {order.cutlist?.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-violet-300 bg-violet-950 border border-violet-500/60 px-2 py-0.5 rounded shadow-[0_0_8px_rgba(139,92,246,0.3)]">
                                <Scissors className="w-3 h-3" /> {order.cutlist.length}pz
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Importes: Total y Saldo con alto contraste */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between">
                          <div>
                            <span className="text-slate-400 block text-[9px] uppercase font-black tracking-wider">Total</span>
                            <span className="font-black text-white text-sm">{formatCurrency(order.total_price, currency)}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-400 block text-[9px] uppercase font-black tracking-wider">Saldo</span>
                            {order.balance_pending > 0 ? (
                              <span className="font-black text-sm text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                                {formatCurrency(order.balance_pending, currency)}
                              </span>
                            ) : (
                              <span className="font-black text-[11px] text-emerald-300 bg-emerald-950 border border-emerald-500/60 px-2 py-0.5 rounded shadow-[0_0_8px_rgba(52,211,153,0.4)]">
                                ✓ Saldado
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Selector de avance de estado rápido */}
                        <div className="pt-1 flex items-center justify-between gap-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Mover:</span>
                            {order.status === 'presupuesto' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRejectOrderModal({
                                    isOpen: true,
                                    order: order,
                                    reason: REJECTION_REASONS[0],
                                    customReason: '',
                                    notes: order.notes || ''
                                  });
                                }}
                                className="text-[10px] font-bold text-rose-300 hover:text-white bg-rose-950 border border-rose-500/70 px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer shadow-xs transition-colors"
                                title="Marcar presupuesto como no aprobado"
                              >
                                ✕ Rechazar
                              </button>
                            )}
                          </div>
                          <select
                            value={order.status}
                            onChange={(e) => handleQuickStatusChange(order.id, e.target.value)}
                            className="text-xs bg-slate-950 border border-slate-700 text-amber-300 font-bold rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs max-w-[130px] truncate"
                          >
                            {ORDER_STATUSES.map(s => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                            <option value="no_aprobado">✕ No Aprobado</option>
                          </select>
                        </div>

                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VISTA LISTA */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Mueble / Proyecto</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4">Entrega</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Seña</th>
                  <th className="py-3 px-4 text-right">Saldo</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-center py-8 text-slate-400 text-xs">
                      No se encontraron pedidos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map(order => {
                    const statusInfo = ORDER_STATUSES.find(s => s.id === order.status) || { label: order.status, badge: 'bg-slate-800 text-slate-300' };
                    return (
                      <tr 
                        key={order.id} 
                        onClick={() => setSelectedOrder(order)}
                        className="hover:bg-amber-50/70 transition-colors cursor-pointer border-b border-slate-100"
                      >
                        <td className="py-3 px-4 font-mono font-black text-xs text-amber-800 whitespace-nowrap">
                          <span className="bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                            {order.order_number}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-slate-900 text-sm">{order.client_name}</div>
                          {order.client_phone && (
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span>{order.client_phone}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setWhatsAppModalOrder(order);
                                }}
                                className="text-emerald-700 hover:text-emerald-600 inline-flex items-center gap-0.5 font-bold cursor-pointer transition-colors"
                                title="Enviar WhatsApp al cliente"
                              >
                                <MessageSquare className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{order.title}</div>
                          {order.installation_required === 1 && (
                            <span className="text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-300 font-bold">
                              + Instalación
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-1 rounded-full font-black text-xs ${statusInfo.badge || 'bg-slate-800 text-slate-200'}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-bold text-xs whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <span>{formatDate(order.delivery_date_promised)}</span>
                            {(() => {
                              const urgency = getDeliveryUrgency(order.delivery_date_promised, order.status);
                              if (!urgency) return null;
                              return (
                                <span className={`text-[9px] px-1.5 py-0.2 rounded ${urgency.badgeClass}`}>
                                  {urgency.label}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-black text-sm text-slate-900 whitespace-nowrap">
                          {formatCurrency(order.total_price, currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-xs text-emerald-700 whitespace-nowrap">
                          {formatCurrency(order.deposit_paid, currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-sm whitespace-nowrap">
                          {order.balance_pending > 0 ? (
                            <span className="text-amber-700">
                              {formatCurrency(order.balance_pending, currency)}
                            </span>
                          ) : (
                            <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded">
                              ✓ Saldado
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setSelectedOrder(order)}
                              className="p-1 text-slate-500 hover:text-amber-700 hover:bg-slate-100 rounded cursor-pointer"
                              title="Ver detalle y planos"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setPaymentModalOrder(order)}
                              className="p-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Registrar cobro"
                            >
                              <DollarSign className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setWhatsAppModalOrder(order)}
                              className="p-1 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40 rounded transition-colors cursor-pointer"
                              title="Enviar WhatsApp al cliente"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                            {onPrintDeliveryReceipt && (
                              <button
                                onClick={() => onPrintDeliveryReceipt(order)}
                                className="p-1 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-950/40 rounded transition-colors cursor-pointer"
                                title="Imprimir Remito / Recibo de Entrega Duplicado"
                              >
                                <FileCheck className="w-4 h-4" />
                              </button>
                            )}
                            {onPrintDossier && (
                              <button
                                onClick={() => onPrintDossier(order)}
                                className="p-1 text-amber-600 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded transition-colors cursor-pointer"
                                title="Imprimir Carpeta Completa / Ficha Técnica"
                              >
                                <FolderArchive className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DETALLE COMPLETO DEL PEDIDO */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            
            {/* Header del Modal — apilado limpio en iPhone, en fila en escritorio */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 sticky top-0 z-10 border-b border-slate-800">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Hammer className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-amber-400 whitespace-nowrap">
                        {selectedOrder.order_number}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap">
                        Prioridad: {selectedOrder.priority}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-extrabold text-white mt-1 leading-snug break-words">
                      {selectedOrder.title}
                    </h2>
                  </div>
                </div>

                {/* Botón cerrar arriba a la derecha en móvil */}
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="lg:hidden text-slate-300 hover:text-white bg-slate-800/80 rounded-lg text-base font-bold w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setWhatsAppModalOrder(selectedOrder)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-xs px-3 py-2 sm:py-1.5 rounded-lg text-white font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  title="Enviar mensaje de WhatsApp al cliente"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </button>
                {onPrintDeliveryReceipt && (
                  <button
                    type="button"
                    onClick={() => onPrintDeliveryReceipt(selectedOrder)}
                    className="bg-cyan-700 hover:bg-cyan-600 text-xs px-3 py-2 sm:py-1.5 rounded-lg text-white font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                    title="Imprimir Remito / Recibo de Entrega Duplicado (A4)"
                  >
                    <FileCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Remito</span>
                  </button>
                )}
                {onPrintDossier && (
                  <button
                    type="button"
                    onClick={() => onPrintDossier(selectedOrder)}
                    className="bg-amber-600 hover:bg-amber-500 text-xs px-3 py-2 sm:py-1.5 rounded-lg text-white font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                    title="Imprimir Carpeta Completa del Pedido (Ficha técnica, finanzas, despiece, checklist y acta de entrega)"
                  >
                    <FolderArchive className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Ficha Completa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onEditOrder(selectedOrder);
                    setSelectedOrder(null);
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-xs px-3 py-2 sm:py-1.5 rounded-lg text-white font-semibold border border-slate-700 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Edit className="w-3.5 h-3.5 shrink-0" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="hidden lg:inline-flex text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Contenido del Modal */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
              
              {/* Alerta de Presupuesto No Aprobado si corresponde */}
              {selectedOrder.status === 'no_aprobado' && (
                <div className="bg-rose-950/80 border-2 border-rose-500 p-4 rounded-xl text-rose-200 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                  <div className="flex items-start gap-2.5">
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-sm text-white block">
                        Presupuesto No Aprobado / Rechazado
                      </span>
                      <span className="text-xs text-rose-300">
                        Motivo: <b>{selectedOrder.rejection_reason || 'Sin motivo especificado'}</b>
                      </span>
                      {selectedOrder.rejected_at && (
                        <span className="text-[11px] text-rose-400/80 block mt-0.5">
                          Fecha registrada: {formatDate(selectedOrder.rejected_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(selectedOrder.id, 'presupuesto')}
                      className="bg-rose-900 hover:bg-rose-800 text-rose-100 text-xs font-bold px-3 py-1.5 rounded-lg border border-rose-600 cursor-pointer shadow-xs"
                    >
                      Reactivar a Presupuesto
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(selectedOrder.id, 'confirmado')}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
                    >
                      Aprobar y Pasar a Taller
                    </button>
                  </div>
                </div>
              )}

              {/* Selector de Estado del Pedido */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs min-w-0">
                  <span className="text-slate-500 font-semibold uppercase block">Estado de Fabricación en Taller:</span>
                  <span className="font-bold text-slate-800 text-sm">
                    {ORDER_STATUSES.find(s => s.id === selectedOrder.status)?.label || 
                      (selectedOrder.status === 'no_aprobado' ? '✕ No Aprobado / Rechazado' : selectedOrder.status)}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
                  <span className="text-xs text-slate-500 shrink-0">Cambiar estado:</span>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) => handleQuickStatusChange(selectedOrder.id, e.target.value)}
                    className="w-full sm:w-auto min-w-0 text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 font-bold text-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                  >
                    {ORDER_STATUSES.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                    <option value="no_aprobado">✕ No Aprobado / Rechazado</option>
                  </select>
                </div>
              </div>

              {/* Grid 2 Columnas: Cliente + Finanzas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Datos del Cliente */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Datos del Cliente</h3>
                    {selectedOrder.contact_channel && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        <Tag className="w-2.5 h-2.5" />
                        {getContactChannelLabel(selectedOrder.contact_channel)}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-800">{selectedOrder.client_name}</div>
                  {selectedOrder.client_phone && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <div className="flex items-center gap-2 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{selectedOrder.client_phone}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setWhatsAppModalOrder(selectedOrder)}
                        className="text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs shrink-0"
                        title="Enviar WhatsApp"
                      >
                        <MessageSquare className="w-3 h-3 text-emerald-600" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  )}
                  {selectedOrder.client_address && (
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{selectedOrder.client_address}</span>
                    </div>
                  )}
                  <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-1.5">
                    <span>Fecha Pedido: <b>{formatDate(selectedOrder.order_date)}</b></span>
                    <div className="flex items-center gap-1.5">
                      <span>Entrega: <b>{formatDate(selectedOrder.delivery_date_promised)}</b></span>
                      {(() => {
                        const urgency = getDeliveryUrgency(selectedOrder.delivery_date_promised, selectedOrder.status);
                        if (!urgency) return null;
                        return (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${urgency.badgeClass}`}>
                            {urgency.label}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Finanzas y Cobros del Pedido */}
                <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-200/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider">Monto & Saldos</h3>
                    <button
                      onClick={() => setPaymentModalOrder(selectedOrder)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer shadow-xs shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Registrar Cobro
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:text-center">
                    <div className="bg-white px-3 py-2.5 sm:p-2 rounded-lg border border-amber-100 flex sm:block items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Total</span>
                      <span className="font-bold text-slate-900 text-sm">{formatCurrency(selectedOrder.total_price, currency)}</span>
                    </div>
                    <div className="bg-white px-3 py-2.5 sm:p-2 rounded-lg border border-amber-100 flex sm:block items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Seña Cobrada</span>
                      <span className="font-bold text-emerald-600 text-sm">{formatCurrency(selectedOrder.deposit_paid, currency)}</span>
                    </div>
                    <div className="bg-white px-3 py-2.5 sm:p-2 rounded-lg border border-amber-100 flex sm:block items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Saldo Pendiente</span>
                      <span className="font-bold text-amber-600 text-sm">{formatCurrency(selectedOrder.balance_pending, currency)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Planos Técnicos Adjuntos */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-700 shrink-0" />
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Planos Técnicos & Archivos de Taller
                    </h3>
                  </div>

                  {/* Subir archivo */}
                  <label className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-2 sm:py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors border border-slate-300 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingBlueprint ? 'Subiendo...' : 'Subir Plano (PDF / Imagen)'}
                    <input
                      type="file"
                      onChange={(e) => handleFileUpload(e, selectedOrder.id)}
                      className="hidden"
                      accept=".pdf,image/*,.dwg,.dxf"
                    />
                  </label>
                </div>

                {(!selectedOrder.blueprints || selectedOrder.blueprints.length === 0) ? (
                  <div className="text-xs text-slate-400 italic py-3 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    No hay planos cargados para este pedido todavía. Podés subir el PDF o plano en imagen.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedOrder.blueprints.map((bp, i) => (
                      <div key={i} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 truncate pr-2">
                          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                          <span className="font-medium text-slate-800 truncate" title={bp.name}>{bp.name}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">{bp.size}</span>
                        </div>
                        {bp.path && (
                          <a
                            href={bp.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1 shrink-0 bg-white px-2 py-1 rounded border border-slate-200"
                          >
                            <Eye className="w-3.5 h-3.5" /> Abrir
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Lista de Corte / Despiece Técnico */}
              {selectedOrder.cutlist && selectedOrder.cutlist.length > 0 && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <Hammer className="w-4 h-4 text-amber-700 shrink-0" />
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Despiece de Taller ({selectedOrder.cutlist.length} piezas)
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onOptimizeCutlist && (
                        <button
                          onClick={() => onOptimizeCutlist(selectedOrder.title, selectedOrder.cutlist, {
                            entityType: 'order',
                            entityId: selectedOrder.id,
                            initialLayout: selectedOrder.cut_layout || null
                          })}
                          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                        >
                          <Scissors className="w-3.5 h-3.5" /> Optimizar Corte 2D
                        </button>
                      )}
                      <button
                        onClick={() => onPrintCutlist(selectedOrder)}
                        className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      >
                        <Printer className="w-3.5 h-3.5" /> Imprimir Hoja de Taller
                      </button>
                      {onPrintDossier && (
                        <button
                          onClick={() => onPrintDossier(selectedOrder)}
                          className="bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                          title="Imprimir Carpeta / Ficha Completa del Pedido (Finanzas, despiece, checklist y entrega)"
                        >
                          <FolderArchive className="w-3.5 h-3.5" /> Ficha Completa
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Pieza</th>
                          <th className="py-2 px-3 text-center">Cant.</th>
                          <th className="py-2 px-3 text-right">Largo (mm)</th>
                          <th className="py-2 px-3 text-right">Ancho (mm)</th>
                          <th className="py-2 px-3 text-right">Esp.</th>
                          <th className="py-2 px-3">Material</th>
                          <th className="py-2 px-3">Filos / Cantos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedOrder.cutlist.map((item, idx) => {
                          const excluded = isPieceExcludedFromCutPlan(item);
                          return (
                            <tr key={idx} className={excluded ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'}>
                              <td className="py-2 px-3 font-bold text-slate-800">{item.piece_name}</td>
                              <td className="py-2 px-3 text-center font-bold text-amber-700">{item.qty}</td>
                              <td className="py-2 px-3 text-right font-mono">{item.length}</td>
                              <td className="py-2 px-3 text-right font-mono">{item.width}</td>
                              <td className="py-2 px-3 text-right font-mono">{item.thickness} mm</td>
                              <td className="py-2 px-3 text-slate-600">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span>{item.material || '-'}</span>
                                  {excluded && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                      {getPieceExclusionLabel(item)} · Sin corte 2D
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-slate-500 text-[11px]">
                                {excluded ? (
                                  <span className="text-slate-400 italic">No aplica</span>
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
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Notas Técnicas de Carpintería */}
              {selectedOrder.notes && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Notas Técnicas / Observaciones</h4>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">{selectedOrder.notes}</p>
                </div>
              )}

              {/* Botón Eliminar Pedido */}
              <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
                <button
                  onClick={() => handleDeleteOrder(selectedOrder.id)}
                  className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar Pedido
                </button>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR COBRO / SEÑA */}
      {paymentModalOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              Registrar Cobro para Pedido
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Pedido: <b>{paymentModalOrder.order_number}</b> - {paymentModalOrder.client_name}
            </p>

            <form onSubmit={handleAddPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Monto a Cobrar ({currency})
                </label>
                <input
                  type="number"
                  min="1"
                  max={paymentModalOrder.balance_pending || undefined}
                  required
                  placeholder={`Saldo restante: ${paymentModalOrder.balance_pending}`}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full text-base font-bold p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                  <span>Saldo pendiente: {formatCurrency(paymentModalOrder.balance_pending, currency)}</span>
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(String(paymentModalOrder.balance_pending))}
                    className="text-emerald-600 font-bold hover:underline cursor-pointer"
                  >
                    Cobrar saldo total
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Medio de Pago</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                >
                  <option value="transferencia">Transferencia Bancaria</option>
                  <option value="efectivo">Efectivo en Taller</option>
                  <option value="mercadopago">Mercado Pago / Billetera Digital</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de Cobro</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nota / Detalle</label>
                <input
                  type="text"
                  placeholder="Ej: Seña 50% recibida por Alias..."
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalOrder(null)}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingPayment ? 'Registrando...' : 'Confirmar Cobro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL INTERACTIVO PARA REGISTRAR PEDIDO/PRESUPUESTO COMO NO APROBADO */}
      {rejectOrderModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            <div className="bg-rose-950 text-white p-4 sm:p-5 flex items-center justify-between gap-2 border-b border-rose-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-600 flex items-center justify-center">
                  <XCircle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Registrar Presupuesto No Aprobado
                  </h3>
                  <span className="text-[11px] text-rose-300">
                    Pedido: {rejectOrderModal.order?.order_number} ({rejectOrderModal.order?.client_name})
                  </span>
                </div>
              </div>
              <button
                onClick={() => setRejectOrderModal({ ...rejectOrderModal, isOpen: false })}
                className="text-rose-300 hover:text-white font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1">
                <div className="font-bold text-slate-800 text-sm">{rejectOrderModal.order?.title}</div>
                <div className="text-slate-500">
                  Total Cotizado: <b className="text-slate-900">{formatCurrency(rejectOrderModal.order?.total_price, currency)}</b>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ¿Por qué motivo el cliente no aprobó este presupuesto? *
                </label>
                <div className="space-y-1.5">
                  {REJECTION_REASONS.map((r, i) => (
                    <label 
                      key={i} 
                      className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        rejectOrderModal.reason === r 
                          ? 'bg-rose-50 border-rose-400 font-bold text-rose-900' 
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="orderRejectionReason"
                        checked={rejectOrderModal.reason === r}
                        onChange={() => setRejectOrderModal({ ...rejectOrderModal, reason: r })}
                        className="accent-rose-600"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>
              </div>

              {rejectOrderModal.reason === 'Otro motivo' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Especificar motivo personalizado:
                  </label>
                  <input
                    type="text"
                    placeholder="Detalles del motivo..."
                    value={rejectOrderModal.customReason}
                    onChange={(e) => setRejectOrderModal({ ...rejectOrderModal, customReason: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRejectOrderModal({ ...rejectOrderModal, isOpen: false })}
                className="bg-white hover:bg-slate-100 text-slate-700 font-semibold px-4 py-2 rounded-lg text-xs border border-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmOrderReject}
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Confirmar No Aprobado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINACIÓN DE PEDIDO CON OPCIÓN DE DEVOLVER SEÑA */}
      {deleteOrderModal.isOpen && deleteOrderModal.order && (
        <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full border border-rose-200 dark:border-rose-900/60 overflow-hidden">
            <div className="bg-rose-700 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black">Eliminar Pedido</h3>
                  <p className="text-[11px] text-rose-100">
                    {deleteOrderModal.order.order_number} • {deleteOrderModal.order.client_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOrderModal(prev => ({ ...prev, isOpen: false }))}
                className="text-rose-200 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeleteOrder} className="p-5 space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                <p className="font-bold text-slate-800 dark:text-slate-100">{deleteOrderModal.order.title}</p>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 pt-1">
                  <span>Precio Total: <b>{formatCurrency(deleteOrderModal.order.total_price || 0, currency)}</b></span>
                  <span>
                    Seña Cobrada:{' '}
                    <b className={Number(deleteOrderModal.order.deposit_paid) > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                      {formatCurrency(deleteOrderModal.order.deposit_paid || 0, currency)}
                    </b>
                  </span>
                </div>
              </div>

              {Number(deleteOrderModal.order.deposit_paid) > 0 ? (
                <div className="space-y-3 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200 dark:border-amber-800">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={deleteOrderModal.refundDeposit}
                      onChange={(e) => setDeleteOrderModal(prev => ({ ...prev, refundDeposit: e.target.checked }))}
                      className="w-4 h-4 mt-0.5 accent-[#8c4416] cursor-pointer"
                    />
                    <div className="text-xs">
                      <span className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                        Devolver la seña al cliente (registrar egreso en Caja)
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        Si destildás esta opción, el pedido se elimina sin descontar dinero de la caja.
                      </span>
                    </div>
                  </label>

                  {deleteOrderModal.refundDeposit && (
                    <div className="space-y-3 pt-2 border-t border-amber-200/80 dark:border-amber-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Monto a Devolver ({currency})
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            required
                            value={deleteOrderModal.refundAmount}
                            onChange={(e) => setDeleteOrderModal(prev => ({ ...prev, refundAmount: e.target.value }))}
                            className="w-full text-sm font-black font-mono p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-rose-700"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Fecha Devolución
                          </label>
                          <input
                            type="date"
                            required
                            value={deleteOrderModal.refundDate}
                            onChange={(e) => setDeleteOrderModal(prev => ({ ...prev, refundDate: e.target.value }))}
                            className="w-full text-xs font-semibold p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Medio de Pago de la Devolución
                        </label>
                        <select
                          value={deleteOrderModal.refundMethod}
                          onChange={(e) => setDeleteOrderModal(prev => ({ ...prev, refundMethod: e.target.value }))}
                          className="w-full text-xs font-bold p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                        >
                          {Object.entries(PAYMENT_METHODS).map(([k, label]) => (
                            <option key={k} value={k}>{label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Detalle / Motivo en Caja
                        </label>
                        <input
                          type="text"
                          value={deleteOrderModal.refundNotes}
                          onChange={(e) => setDeleteOrderModal(prev => ({ ...prev, refundNotes: e.target.value }))}
                          className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Este pedido no tiene seña cobrada registrada. ¿Confirmás que deseás eliminarlo permanentemente?
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeleteOrderModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeletingOrder}
                  className="px-4 py-2 text-xs font-bold bg-rose-700 hover:bg-rose-600 text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isDeletingOrder
                    ? 'Eliminando...'
                    : (deleteOrderModal.refundDeposit ? 'Eliminar y Devolver Seña' : 'Eliminar Pedido')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Envío Mensaje WhatsApp Directo */}
      {whatsAppModalOrder && (
        <WhatsAppModal
          order={whatsAppModalOrder}
          settings={settings}
          onClose={() => setWhatsAppModalOrder(null)}
        />
      )}

    </div>
  );
}
