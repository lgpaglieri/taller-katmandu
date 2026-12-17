import React, { useState, useMemo } from 'react';
import { Hammer, X, Calendar, DollarSign, User, MapPin, CreditCard, Search, AlertTriangle, Ban, CheckCircle2 } from 'lucide-react';
import { formatCurrency, ORDER_STATUSES, PAYMENT_METHODS, CONTACT_CHANNELS } from '../utils/formatters';
import { api } from '../services/api';

export default function OrderFormModal({ 
  order, 
  initialProduct, 
  initialClient,
  clients = [],
  settings, 
  onClose, 
  onSave 
}) {
  const currency = settings?.currency_symbol || '$';
  const isEditing = !!order;

  const initialMatchedClient = useMemo(() => {
    if (initialClient) return initialClient;
    if (order?.client_id) {
      return (clients || []).find(c => Number(c.id) === Number(order.client_id)) || null;
    }
    return null;
  }, [initialClient, order, clients]);

  const [formData, setFormData] = useState({
    order_number: order?.order_number || `TK-${new Date().getFullYear()}-${Date.now().toString().slice(-3)}`,
    client_id: order?.client_id || initialClient?.id || null,
    client_name: order?.client_name || initialClient?.name || '',
    client_phone: order?.client_phone || initialClient?.phone || '',
    client_email: order?.client_email || initialClient?.email || '',
    client_address: order?.client_address || initialClient?.address || '',
    contact_channel: order?.contact_channel || initialClient?.contact_channel || '',
    title: order?.title || (initialProduct ? initialProduct.name : ''),
    status: order?.status || 'confirmado',
    priority: order?.priority || 'normal',
    total_price: order?.total_price ?? (initialProduct ? initialProduct.sale_price : 0),
    deposit_paid: order?.deposit_paid ?? (initialProduct ? Math.round(initialProduct.sale_price * 0.5) : 0),
    deposit_payment_method: 'transferencia',
    estimated_cost: order?.estimated_cost ?? (initialProduct ? initialProduct.base_cost : 0),
    order_date: order?.order_date || new Date().toISOString().slice(0, 10),
    delivery_date_promised: order?.delivery_date_promised || new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
    completion_date: order?.completion_date || '',
    notes: order?.notes || (initialProduct ? initialProduct.description : ''),
    installation_required: order?.installation_required ? 1 : 0,
    items: order?.items || (initialProduct ? [{ name: initialProduct.name, qty: 1 }] : []),
    cutlist: order?.cutlist || (initialProduct ? initialProduct.cutlist : []),
    blueprints: order?.blueprints || (initialProduct ? initialProduct.blueprints : []),
    cut_layout: order?.cut_layout || (initialProduct ? initialProduct.cut_layout : null)
  });

  const [clientSearch, setClientSearch] = useState('');
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [selectedClientObj, setSelectedClientObj] = useState(initialMatchedClient);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const matchedClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const list = clients || [];
    if (!q) return list.slice(0, 8);
    return list.filter(c =>
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.phone || '').toLowerCase().includes(q) ||
      String(c.address || '').toLowerCase().includes(q)
    ).slice(0, 8);
  }, [clients, clientSearch]);

  const handlePickClient = (client) => {
    setSelectedClientObj(client);
    setFormData(prev => ({
      ...prev,
      client_id: client.id,
      client_name: client.name || prev.client_name,
      client_phone: client.phone || '',
      client_email: client.email || '',
      client_address: client.address || '',
      contact_channel: client.contact_channel || prev.contact_channel
    }));
    setClientSearch('');
    setShowClientDropdown(false);
  };

  const handleUnlinkClient = () => {
    setSelectedClientObj(null);
    setFormData(prev => ({ ...prev, client_id: null }));
  };

  const balance = Math.max(0, (Number(formData.total_price) || 0) - (Number(formData.deposit_paid) || 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.client_name) {
      alert('Por favor ingresá el nombre del cliente');
      return;
    }

    try {
      setIsSubmitting(true);
      if (isEditing) {
        await api.updateOrder(order.id, {
          ...formData,
          balance_pending: balance
        });
        alert('Pedido actualizado con éxito');
      } else {
        await api.createOrder({
          ...formData,
          balance_pending: balance
        });
        alert('¡Nuevo pedido creado con éxito y registrado en el taller!');
      }
      onSave();
      onClose();
    } catch (err) {
      alert('Error al guardar pedido: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <Hammer className="w-5 h-5 text-amber-500 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {isEditing ? `Editar Pedido ${order.order_number}` : 'Nuevo Pedido en Taller'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          
          {/* Código y Estado */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">N° de Orden</label>
              <input
                type="text"
                required
                value={formData.order_number}
                onChange={(e) => setFormData({ ...formData, order_number: e.target.value })}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Estado Inicial</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
              >
                {ORDER_STATUSES.map(s => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
                <option value="no_aprobado">✕ No Aprobado / Rechazado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Prioridad</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente 🔥</option>
              </select>
            </div>
          </div>

          {/* Mueble / Título del Trabajo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mueble o Trabajo a Fabricar</label>
            <input
              type="text"
              required
              placeholder="Ej: Bajo mesada en Roble Dakar con mesada y alacena"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold text-slate-800"
            />
          </div>

          {/* Datos del Cliente */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Datos del Cliente
              </h3>
              {selectedClientObj && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Registrado en Maestro
                  </span>
                  <button
                    type="button"
                    onClick={handleUnlinkClient}
                    className="text-slate-500 hover:text-slate-800 underline font-semibold cursor-pointer"
                  >
                    Cambiar / Nuevo
                  </button>
                </div>
              )}
            </div>

            {/* Buscador de Clientes Registrados */}
            {(clients || []).length > 0 && (
              <div className="relative">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Buscar cliente ya registrado por nombre, teléfono o dirección..."
                    value={clientSearch}
                    onFocus={() => setShowClientDropdown(true)}
                    onBlur={() => setTimeout(() => setShowClientDropdown(false), 180)}
                    onChange={(e) => {
                      setClientSearch(e.target.value);
                      setShowClientDropdown(true);
                    }}
                    className="w-full pl-8 pr-3 py-2 text-xs border border-amber-300 rounded-lg bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {showClientDropdown && matchedClients.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-30 max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {matchedClients.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handlePickClient(c);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-amber-50/70 transition-colors cursor-pointer flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{c.name}</span>
                            {c.status === 'no_vender' && (
                              <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-300">
                                🚫 NO VENDER
                              </span>
                            )}
                            {c.status !== 'no_vender' && String(c.observations || '').trim() && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                ⚠️ Con obs.
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {[c.phone, c.address].filter(Boolean).join(' • ') || 'Sin datos adicionales'}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-amber-700 shrink-0">Elegir</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Alerta inmediata si el cliente seleccionado tiene Observaciones o NO VENDER */}
            {selectedClientObj && (selectedClientObj.status === 'no_vender' || String(selectedClientObj.observations || '').trim()) && (
              <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                selectedClientObj.status === 'no_vender'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}>
                {selectedClientObj.status === 'no_vender' ? (
                  <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider block">
                    {selectedClientObj.status === 'no_vender'
                      ? '🚫 ALERTA: CLIENTE MARCADO COMO NO VENDER'
                      : '⚠️ Observaciones del Cliente'}
                  </span>
                  <p className="font-bold mt-0.5 break-words">
                    {selectedClientObj.observations || 'Este cliente fue marcado como NO VENDER en tu Maestro de Clientes.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo</label>
                <input
                  type="text"
                  required
                  placeholder="Nombre y Apellido del cliente"
                  value={formData.client_name}
                  onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  placeholder="+54 9 11 ..."
                  value={formData.client_phone}
                  onChange={(e) => setFormData({ ...formData, client_phone: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dirección de Entrega / Instalación</label>
                <input
                  type="text"
                  placeholder="Calle, altura, localidad"
                  value={formData.client_address}
                  onChange={(e) => setFormData({ ...formData, client_address: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Canal de Contacto</label>
                <select
                  value={formData.contact_channel}
                  onChange={(e) => setFormData({ ...formData, contact_channel: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">Seleccionar canal...</option>
                  {CONTACT_CHANNELS.map(ch => (
                    <option key={ch.id} value={ch.id}>{ch.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Email del Cliente (opcional)</label>
                <input
                  type="email"
                  placeholder="cliente@correo.com"
                  value={formData.client_email}
                  onChange={(e) => setFormData({ ...formData, client_email: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          {/* Montos y Seña */}
          <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-200 space-y-3">
            <h3 className="text-[11px] font-bold text-amber-900 uppercase tracking-wider">
              Condiciones de Pago & Costos
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Precio Total ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={formData.total_price}
                  onChange={(e) => setFormData({ ...formData, total_price: parseFloat(e.target.value) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold text-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Costo Directo Est. ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Placas, herrajes, MO"
                  value={formData.estimated_cost}
                  onChange={(e) => setFormData({ ...formData, estimated_cost: parseFloat(e.target.value) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold text-slate-700 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Seña Cobrada ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={formData.deposit_paid}
                  onChange={(e) => setFormData({ ...formData, deposit_paid: parseFloat(e.target.value) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold text-emerald-700 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Saldo a Cobrar</label>
                <div className="w-full text-xs p-2 border border-amber-200 rounded-lg font-black text-amber-700 bg-white">
                  {formatCurrency(balance, currency)}
                </div>
              </div>
            </div>

            {Number(formData.total_price) > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white px-3 py-1.5 rounded-lg border border-amber-200/70">
                <span className="text-slate-600">
                  Ganancia estimada del pedido:{' '}
                  <b className={(Number(formData.total_price) - Number(formData.estimated_cost || 0)) >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    {formatCurrency((Number(formData.total_price) || 0) - (Number(formData.estimated_cost) || 0), currency)}
                  </b>
                </span>
                {Number(formData.estimated_cost) > 0 && (
                  <span className="text-amber-800 font-bold">
                    Margen bruto: {Math.round((((Number(formData.total_price) || 0) - (Number(formData.estimated_cost) || 0)) / (Number(formData.total_price) || 1)) * 1000) / 10}%
                  </span>
                )}
              </div>
            )}

            {isEditing && (
              <p className="text-[11px] text-amber-900/80">
                Nota: para registrar cobros adicionales con movimiento automático en Caja, usá el botón <b>+ Registrar Cobro</b> en la ficha del pedido.
              </p>
            )}

            {!isEditing && Number(formData.deposit_paid) > 0 && (
              <div className="pt-2 border-t border-amber-200/80 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
                      Medio de Pago de la Seña
                    </label>
                    <select
                      value={formData.deposit_payment_method}
                      onChange={(e) => setFormData({ ...formData, deposit_payment_method: e.target.value })}
                      className="w-full text-xs p-2 border border-emerald-300 rounded-lg bg-white font-bold text-slate-800"
                    >
                      {Object.entries(PAYMENT_METHODS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="text-xs text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    ✓ La seña de <b>{formatCurrency(formData.deposit_paid, currency)}</b> ingresará automáticamente en <b>{PAYMENT_METHODS[formData.deposit_payment_method] || formData.deposit_payment_method}</b>.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fecha de Entrega & Checkbox Instalación */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de Entrega Prometida</label>
              <input
                type="date"
                required
                value={formData.delivery_date_promised}
                onChange={(e) => setFormData({ ...formData, delivery_date_promised: e.target.value })}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="pt-4">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.installation_required === 1}
                  onChange={(e) => setFormData({ ...formData, installation_required: e.target.checked ? 1 : 0 })}
                  className="w-4 h-4 text-amber-600 rounded"
                />
                Requiere Instalación / Colocación en Obra
              </label>
            </div>
          </div>

          {/* Notas y Observaciones */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notas Técnicas / Observaciones</label>
            <textarea
              rows="2"
              placeholder="Detalles constructivos, tipo de herrajes, medidas especiales..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full text-xs p-2 border border-slate-300 rounded-lg"
            ></textarea>
          </div>

          {/* Botones */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : (isEditing ? 'Actualizar Pedido' : 'Guardar Pedido')}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
