import React, { useState } from 'react';
import { 
  ShoppingCart, 
  Plus, 
  Search, 
  Filter, 
  Calendar, 
  Building2, 
  DollarSign, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Trash2, 
  Edit, 
  ArrowUpRight,
  PackageCheck,
  Check,
  Hammer
} from 'lucide-react';
import { formatCurrency, formatDate, CATEGORY_LABELS } from '../utils/formatters';
import { api } from '../services/api';
import { confirmAction } from '../utils/feedback';

export default function PurchasesPlanner({ 
  purchases = [], 
  orders = [], 
  materials = [],
  onRefresh, 
  settings 
}) {
  const currency = settings?.currency_symbol || '$';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');

  // Modales
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);

  // Modal Marcar Comprado
  const [confirmingPurchase, setConfirmingPurchase] = useState(null);
  const [actualAmount, setActualAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('transferencia');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [registerExpense, setRegisterExpense] = useState(true);
  const [syncToMaterialMaster, setSyncToMaterialMaster] = useState(true);

  // Formulario de Compra
  const [formData, setFormData] = useState({
    item_name: '',
    category: 'maderas_placas',
    quantity: 1,
    unit: 'unidad',
    estimated_unit_cost: 0,
    estimated_total: 0,
    supplier: '',
    target_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    priority: 'normal',
    status: 'pendiente',
    notes: '',
    order_id: ''
  });

  // Proveedores únicos
  const suppliers = ['all', ...new Set(purchases.map(p => p.supplier).filter(Boolean))];

  // Métricas
  const pendingPurchases = purchases.filter(p => p.status !== 'comprado' && p.status !== 'cancelado');
  const totalPendingCost = pendingPurchases.reduce((acc, p) => acc + (Number(p.estimated_total) || 0), 0);
  const urgentCount = pendingPurchases.filter(p => p.priority === 'urgente').length;
  const completedPurchases = purchases.filter(p => p.status === 'comprado');
  const totalCompletedCost = completedPurchases.reduce((acc, p) => acc + (Number(p.estimated_total) || 0), 0);

  // Filtrado
  const filteredPurchases = purchases.filter(p => {
    const matchesSearch = 
      (p.item_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.supplier || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.notes || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.order_number || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || p.priority === priorityFilter;
    const matchesSupplier = supplierFilter === 'all' || p.supplier === supplierFilter;

    return matchesSearch && matchesStatus && matchesPriority && matchesSupplier;
  });

  // Abrir Modal Crear
  const handleOpenCreate = () => {
    setEditingPurchase(null);
    setFormData({
      item_name: '',
      category: 'maderas_placas',
      quantity: 1,
      unit: 'unidad',
      estimated_unit_cost: 0,
      estimated_total: 0,
      supplier: '',
      target_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      priority: 'normal',
      status: 'pendiente',
      notes: '',
      order_id: ''
    });
    setIsModalOpen(true);
  };

  // Abrir Modal Editar
  const handleOpenEdit = (p) => {
    setEditingPurchase(p);
    setFormData({
      item_name: p.item_name || '',
      category: p.category || 'maderas_placas',
      quantity: p.quantity || 1,
      unit: p.unit || 'unidad',
      estimated_unit_cost: p.estimated_unit_cost || 0,
      estimated_total: p.estimated_total || 0,
      supplier: p.supplier || '',
      target_date: p.target_date || new Date().toISOString().slice(0, 10),
      priority: p.priority || 'normal',
      status: p.status || 'pendiente',
      notes: p.notes || '',
      order_id: p.order_id || ''
    });
    setIsModalOpen(true);
  };

  // Guardar Compra
  const handleSavePurchase = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        quantity: Number(formData.quantity) || 1,
        estimated_unit_cost: Number(formData.estimated_unit_cost) || 0,
        estimated_total: Number(formData.estimated_total) || ((Number(formData.quantity) || 1) * (Number(formData.estimated_unit_cost) || 0)),
        order_id: formData.order_id ? parseInt(formData.order_id, 10) : null
      };

      if (editingPurchase) {
        await api.updatePurchase(editingPurchase.id, payload);
        alert('Compra actualizada con éxito');
      } else {
        await api.createPurchase(payload);
        alert('Compra programada con éxito');
      }

      setIsModalOpen(false);
      onRefresh();
    } catch (err) {
      alert('Error al guardar: ' + err.message);
    }
  };

  // Abrir Diálogo de Confirmar Compra
  const handleOpenConfirm = (p) => {
    setConfirmingPurchase(p);
    setActualAmount(String(p.estimated_total || 0));
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('transferencia');
    setRegisterExpense(true);
  };

  // Confirmar y Marcar como Comprado (y opcionalmente actualizar stock/costo en Maestro de Materiales)
  const handleConfirmPurchase = async (e) => {
    e.preventDefault();
    if (!confirmingPurchase) return;

    try {
      const paidTotal = Number(actualAmount) || 0;
      await api.markPurchased(confirmingPurchase.id, {
        actual_amount: paidTotal,
        payment_method: paymentMethod,
        date: purchaseDate,
        register_expense: registerExpense
      });

      // Si coincide con un insumo del Maestro de Materiales y el usuario dejó tildada la sincronización
      if (syncToMaterialMaster && (materials || []).length > 0) {
        const cleanItem = String(confirmingPurchase.item_name || '').trim().toLowerCase();
        const matchedMat = (materials || []).find(m =>
          cleanItem === String(m.name || '').trim().toLowerCase() ||
          cleanItem.startsWith(String(m.name || '').trim().toLowerCase())
        );
        if (matchedMat) {
          const qtyBought = Number(confirmingPurchase.quantity) || 1;
          const unitPaid = paidTotal > 0 && qtyBought > 0 ? Math.round(paidTotal / qtyBought) : matchedMat.unit_cost;
          await api.updateMaterial(matchedMat.id, {
            ...matchedMat,
            unit_cost: unitPaid || matchedMat.unit_cost,
            stock_quantity: (Number(matchedMat.stock_quantity) || 0) + qtyBought
          });
        }
      }

      alert('¡Compra registrada como realizada' + (registerExpense ? ' e ingresada al libro de caja!' : '!'));
      setConfirmingPurchase(null);
      onRefresh();
    } catch (err) {
      alert('Error al marcar compra: ' + err.message);
    }
  };

  // Eliminar
  const handleDelete = async (id) => {
    const ok = await confirmAction('¿Seguro que deseas eliminar esta compra programada?', {
      title: 'Eliminar Compra',
      confirmLabel: 'Eliminar',
      danger: true
    });
    if (ok) {
      try {
        await api.deletePurchase(id);
        onRefresh();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  return (
    <div className="space-y-6">
      
      {/* 4 Tarjetas de Métricas de Compras */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Presupuesto Requerido Pendiente */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase font-bold">
            <span>Presupuesto a Comprar</span>
            <ShoppingCart className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-2">
            {formatCurrency(totalPendingCost, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            En {pendingPurchases.length} compras pendientes
          </p>
        </div>

        {/* Compras Urgentes */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase font-bold">
            <span>Urgentes de Taller</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-2">
            {urgentCount} ítems
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Para pedidos próximos a entrar en corte
          </p>
        </div>

        {/* Total Compras Realizadas */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase font-bold">
            <span>Compras Completadas</span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-2">
            {completedPurchases.length} compras
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">
            {formatCurrency(totalCompletedCost, currency)} invertidos
          </p>
        </div>

        {/* Proveedores Activos */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase font-bold">
            <span>Proveedores Habituales</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-2">
            {suppliers.filter(s => s !== 'all').length} madereras y casas
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Madereras, herrajes y pinturas
          </p>
        </div>

      </div>

      {/* Barra de Filtros y Botón Programar Compra */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar insumo, proveedor o pedido..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos los Estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="presupuestado">Presupuestado</option>
            <option value="comprado">Comprado</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="text-xs border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todas las Prioridades</option>
            <option value="urgente">Urgente 🔥</option>
            <option value="normal">Normal</option>
            <option value="baja">Baja</option>
          </select>

          {suppliers.length > 2 && (
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="text-xs border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">Todos los Proveedores</option>
              {suppliers.filter(s => s !== 'all').map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
        </div>

        <button
          onClick={handleOpenCreate}
          className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Programar Nueva Compra
        </button>

      </div>

      {/* Tabla de Compras Programadas */}
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Insumo / Material</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4 text-center">Cantidad</th>
                <th className="py-3 px-4 text-right">Costo Estimado</th>
                <th className="py-3 px-4">Proveedor</th>
                <th className="py-3 px-4">Fecha Prevista</th>
                <th className="py-3 px-4">Pedido</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-slate-400 text-xs">
                    No hay compras programadas registradas con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map(p => {
                  const isCompleted = p.status === 'comprado';
                  const daysDiff = Math.ceil((new Date(p.target_date) - new Date()) / (1000 * 60 * 60 * 24));
                  const isOverdue = !isCompleted && daysDiff < 0;
                  const isImminent = !isCompleted && daysDiff >= 0 && daysDiff <= 3;

                  return (
                    <tr 
                      key={p.id} 
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                        isCompleted ? 'opacity-70 bg-slate-50/40 dark:bg-slate-900/40' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{p.item_name}</div>
                        {p.notes && <div className="text-[11px] text-slate-400 truncate max-w-xs">{p.notes}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                          {CATEGORY_LABELS[p.category] || p.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800 dark:text-slate-200">
                        {p.quantity} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-sm text-slate-900 dark:text-slate-100">
                        {formatCurrency(p.estimated_total, currency)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        {p.supplier || '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-700 dark:text-slate-300">
                          {formatDate(p.target_date)}
                        </div>
                        {isOverdue && (
                          <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                            Vencido ({Math.abs(daysDiff)} d)
                          </span>
                        )}
                        {isImminent && (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Próximo ({daysDiff} d)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {p.order_number ? (
                          <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                            {p.order_number}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3" /> Comprado
                          </span>
                        ) : (
                          <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                            p.priority === 'urgente' 
                              ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                            {p.status === 'presupuestado' ? 'Presupuestado' : 'Pendiente'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {!isCompleted && (
                            <button
                              onClick={() => handleOpenConfirm(p)}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow-xs"
                              title="Marcar como comprado y registrar gasto en caja"
                            >
                              <Check className="w-3 h-3" /> Comprar
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEdit(p)}
                            className="p-1 text-slate-500 hover:text-amber-600 rounded cursor-pointer"
                            title="Editar compra"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(p.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* MODAL CREAR / EDITAR COMPRA */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 border border-slate-200 dark:border-slate-800">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-amber-600" />
                {editingPurchase ? 'Editar Compra Programada' : 'Programar Nueva Compra'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="mt-4 space-y-3.5">
              
              {(materials || []).length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-amber-800 mb-1">
                    Elegir del Maestro de Materiales (opcional)
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const mat = (materials || []).find(m => String(m.id) === String(e.target.value));
                      if (!mat) return;
                      const catMap = {
                        placas: 'maderas_placas',
                        maderas: 'maderas_placas',
                        herrajes: 'herrajes',
                        tapacantos: 'insumos_taller',
                        acabados: 'insumos_taller',
                        consumibles: 'insumos_taller'
                      };
                      const unitMap = ['unidad', 'placa', 'par', 'metro', 'litro', 'kg'];
                      const qty = Number(formData.quantity) || 1;
                      const uCost = Number(mat.unit_cost) || 0;
                      setFormData(prev => ({
                        ...prev,
                        item_name: mat.name,
                        category: catMap[mat.category] || 'otros',
                        unit: unitMap.includes(mat.unit) ? mat.unit : 'unidad',
                        estimated_unit_cost: uCost,
                        estimated_total: qty * uCost,
                        supplier: mat.supplier || prev.supplier
                      }));
                    }}
                    className="w-full text-xs p-2 border border-amber-300 bg-amber-50/70 text-amber-900 font-bold rounded-lg cursor-pointer"
                  >
                    <option value="">+ Autocompletar desde Maestro de Materiales...</option>
                    {materials.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit} {m.supplier ? `(${m.supplier})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Insumo / Material a Comprar
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 3 placas Melamina Paraíso 18mm"
                  value={formData.item_name}
                  onChange={(e) => setFormData({ ...formData, item_name: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoría</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="maderas_placas">Maderas y Placas</option>
                    <option value="herrajes">Herrajes y Guías</option>
                    <option value="insumos_taller">Insumos (Colas, lijas)</option>
                    <option value="maquinaria_herramientas">Herramientas / Fresas</option>
                    <option value="otros">Otros</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Prioridad</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgente">Urgente 🔥</option>
                    <option value="baja">Baja</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={formData.quantity}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const qty = parseFloat(raw);
                      const numericQty = Number.isFinite(qty) ? qty : 0;
                      setFormData({
                        ...formData,
                        quantity: raw === '' ? '' : numericQty,
                        estimated_total: numericQty * (Number(formData.estimated_unit_cost) || 0)
                      });
                    }}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-center font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Unidad</label>
                  <select
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="unidad">unidad</option>
                    <option value="placa">placa</option>
                    <option value="par">par</option>
                    <option value="metro">metro</option>
                    <option value="litro">litro</option>
                    <option value="kg">kg</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Costo Unit. ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={formData.estimated_unit_cost}
                    onChange={(e) => {
                      const cost = parseFloat(e.target.value) || 0;
                      setFormData({
                        ...formData,
                        estimated_unit_cost: cost,
                        estimated_total: (Number(formData.quantity) || 1) * cost
                      });
                    }}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono text-right"
                  />
                </div>
              </div>

              <div className="bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60 flex justify-between items-center text-xs">
                <span className="font-bold text-amber-900 dark:text-amber-300">Total Estimado de Compra:</span>
                <span className="font-black text-amber-700 dark:text-amber-300 text-base">
                  {formatCurrency(formData.estimated_total, currency)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Proveedor Habitual</label>
                  <input
                    type="text"
                    placeholder="Ej: Maderera Central"
                    value={formData.supplier}
                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Fecha Programada</label>
                  <input
                    type="date"
                    required
                    value={formData.target_date}
                    onChange={(e) => setFormData({ ...formData, target_date: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Vincular a Pedido (Opcional)</label>
                <select
                  value={formData.order_id}
                  onChange={(e) => setFormData({ ...formData, order_id: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  <option value="">-- Sin vincular a pedido específico --</option>
                  {orders.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.order_number} - {o.client_name} ({o.title})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Notas / Observaciones</label>
                <input
                  type="text"
                  placeholder="Detalle de color, espesor, marca..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  Guardar Compra
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR COMPRA Y REGISTRAR EN CAJA */}
      {confirmingPurchase && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 border border-slate-200 dark:border-slate-800">
            
            <h3 className="text-base font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Marcar Compra Realizada
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Insumo: <b>{confirmingPurchase.item_name}</b> {confirmingPurchase.supplier ? `(${confirmingPurchase.supplier})` : ''}
            </p>

            <form onSubmit={handleConfirmPurchase} className="mt-4 space-y-4">
              
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Monto Real Pagado ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={actualAmount}
                  onChange={(e) => setActualAmount(e.target.value)}
                  className="w-full text-xl font-black p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Medio de Pago</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  <option value="transferencia">Transferencia Bancaria</option>
                  <option value="efectivo">Efectivo en Taller</option>
                  <option value="mercadopago">Mercado Pago / Billetera Digital</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Fecha de Pago</label>
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={registerExpense}
                      onChange={(e) => setRegisterExpense(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    Registrar automáticamente como Egreso en la Caja Diaria
                  </label>
                  <span className="text-[10px] text-slate-500 block mt-1 pl-6">
                    Descontará este valor del saldo de caja y quedará asentado en el libro contable.
                  </span>
                </div>
                {(materials || []).length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={syncToMaterialMaster}
                        onChange={(e) => setSyncToMaterialMaster(e.target.checked)}
                        className="w-4 h-4 text-amber-600 rounded"
                      />
                      Sumar al stock y actualizar costo si existe en Maestro de Materiales
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setConfirmingPurchase(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  Confirmar y Guardar
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}
