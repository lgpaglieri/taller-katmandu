import React, { useState } from 'react';
import { 
  WalletCards, 
  Plus, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Search, 
  Filter, 
  Trash2, 
  Calendar, 
  Building2, 
  DollarSign,
  TrendingDown,
  TrendingUp,
  CreditCard,
  Banknote,
  Edit,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  X,
  Download
} from 'lucide-react';
import { formatCurrency, formatDate, CATEGORY_LABELS, PAYMENT_METHODS } from '../utils/formatters';
import { api } from '../services/api';
import { confirmAction } from '../utils/feedback';

const QUICK_ADJUST_REASONS = [
  'Saldo inicial de caja',
  'Arqueo de efectivo',
  'Conciliación bancaria',
  'Comisión / retención bancaria',
  'Gasto menor no registrado'
];

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export default function CashFlow({ 
  transactions, 
  orders, 
  onRefresh, 
  settings, 
  onNewTransaction, 
  onEditTransaction 
}) {
  const currency = settings?.currency_symbol || '$';
  const [filterType, setFilterType] = useState('all'); // 'all' | 'ingreso' | 'egreso' | 'ajustes'
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMethod, setFilterMethod] = useState('all');
  const [filterMonth, setFilterMonth] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState(null);

  const availableMonths = Array.from(
    new Set(transactions.map(t => (t.date || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))
  ).sort((a, b) => b.localeCompare(a));

  // Modal Ajuste / Arqueo de Saldo de Caja
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    payment_method: 'efectivo',
    target_balance: '',
    date: getTodayIso(),
    reason: ''
  });
  const [isSavingAdjust, setIsSavingAdjust] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // Calcular saldos
  let totalIngresos = 0;
  let totalEgresos = 0;
  const saldoPorMedio = {
    efectivo: 0,
    transferencia: 0,
    mercadopago: 0,
    cheque: 0,
    otro: 0
  };

  transactions.forEach(tx => {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'ingreso') {
      totalIngresos += amt;
      saldoPorMedio[tx.payment_method] = (saldoPorMedio[tx.payment_method] || 0) + amt;
    } else {
      totalEgresos += amt;
      saldoPorMedio[tx.payment_method] = (saldoPorMedio[tx.payment_method] || 0) - amt;
    }
  });

  const saldoDisponible = totalIngresos - totalEgresos;

  // Abrir Modal de Ajuste para una caja específica
  const handleOpenAdjustModal = (method = 'efectivo') => {
    const current = Math.round((saldoPorMedio[method] || 0) * 100) / 100;
    setAdjustError('');
    setAdjustForm({
      payment_method: method,
      target_balance: String(current),
      date: getTodayIso(),
      reason: ''
    });
    setIsAdjustModalOpen(true);
  };

  const handleAdjustMethodChange = (newMethod) => {
    const current = Math.round((saldoPorMedio[newMethod] || 0) * 100) / 100;
    setAdjustError('');
    setAdjustForm(prev => ({
      ...prev,
      payment_method: newMethod,
      target_balance: String(current)
    }));
  };

  const handleSubmitAdjust = async (e) => {
    e.preventDefault();
    setAdjustError('');
    const current = Number(saldoPorMedio[adjustForm.payment_method]) || 0;
    const target = Number(adjustForm.target_balance);
    if (adjustForm.target_balance === '' || !Number.isFinite(target)) {
      setAdjustError('Ingresá un nuevo saldo real válido.');
      return;
    }
    if (!adjustForm.reason.trim()) {
      setAdjustError('Ingresá el motivo del ajuste para que quede asentado.');
      return;
    }
    if (Math.abs(target - current) < 0.01) {
      setAdjustError('El nuevo saldo es igual al saldo actual. Modificá el monto para registrar un ajuste.');
      return;
    }

    try {
      setIsSavingAdjust(true);
      const res = await api.adjustCashBalance({
        payment_method: adjustForm.payment_method,
        target_balance: target,
        date: adjustForm.date,
        reason: adjustForm.reason.trim()
      });
      setIsAdjustModalOpen(false);
      onRefresh();
      const sign = res.difference >= 0 ? '+' : '-';
      setNotice(`✓ Saldo de ${PAYMENT_METHODS[adjustForm.payment_method] || adjustForm.payment_method} ajustado a ${formatCurrency(res.newBalance, currency)} (${sign}${formatCurrency(Math.abs(res.difference), currency)}) con fecha ${formatDate(adjustForm.date)}.`);
      setTimeout(() => setNotice(null), 6000);
    } catch (err) {
      setAdjustError(err.message || 'No se pudo registrar el ajuste de saldo.');
    } finally {
      setIsSavingAdjust(false);
    }
  };

  const adjustCurrentBalance = Number(saldoPorMedio[adjustForm.payment_method]) || 0;
  const adjustTargetNum = adjustForm.target_balance !== '' && Number.isFinite(Number(adjustForm.target_balance))
    ? Number(adjustForm.target_balance)
    : adjustCurrentBalance;
  const adjustDiff = Math.round((adjustTargetNum - adjustCurrentBalance) * 100) / 100;

  // Filtrar transacciones
  const filteredTransactions = transactions.filter(tx => {
    const matchesType =
      filterType === 'all' ||
      (filterType === 'ajustes' ? tx.category === 'ajuste_saldo' : tx.type === filterType);
    const matchesCategory = filterCategory === 'all' || tx.category === filterCategory;
    const matchesMethod = filterMethod === 'all' || tx.payment_method === filterMethod;
    const matchesMonth = filterMonth === 'all' || String(tx.date || '').startsWith(filterMonth);
    const matchesSearch = 
      (tx.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (CATEGORY_LABELS[tx.category] || tx.category).toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tx.client_name || '').toLowerCase().includes(searchQuery.toLowerCase());

    return matchesType && matchesCategory && matchesMethod && matchesMonth && matchesSearch;
  });

  const handleExportExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const rows = filteredTransactions.map(tx => ({
        Fecha: tx.date || '',
        Tipo: tx.type === 'ingreso' ? 'Ingreso' : 'Egreso',
        Categoria: CATEGORY_LABELS[tx.category] || tx.category,
        Medio_de_Pago: PAYMENT_METHODS[tx.payment_method] || tx.payment_method,
        Monto: tx.type === 'ingreso' ? Number(tx.amount) || 0 : -(Number(tx.amount) || 0),
        Pedido: tx.order_number || '',
        Cliente: tx.client_name || '',
        Detalle: tx.description || ''
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Movimientos_Caja');
      const suffix = filterMonth !== 'all' ? filterMonth : getTodayIso();
      XLSX.writeFile(wb, `Taller_Katmandu_Caja_${suffix}.xlsx`);
    } catch (err) {
      alert('Error al exportar Excel: ' + err.message);
    }
  };

  // Eliminar transacción
  const handleDelete = async (id) => {
    const ok = await confirmAction('¿Seguro que deseas eliminar este movimiento de caja?', {
      title: 'Eliminar Movimiento',
      confirmLabel: 'Eliminar',
      danger: true
    });
    if (ok) {
      try {
        await api.deleteTransaction(id);
        onRefresh();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  return (
    <div className="space-y-6">
      
      {notice && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 4 Tarjetas de Dinero en Mano y Bancos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Saldo Total */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white rounded-2xl p-5 shadow-md border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase font-semibold">
            <span>Saldo Total Disponible</span>
            <WalletCards className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-2">
            {formatCurrency(saldoDisponible, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-2 flex justify-between">
            <span>Ingresos: +{formatCurrency(totalIngresos, currency)}</span>
            <span>Egresos: -{formatCurrency(totalEgresos, currency)}</span>
          </div>
        </div>

        {/* Efectivo en Taller */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
              <span>Efectivo (Caja Taller)</span>
              <Banknote className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-800 mt-2">
              {formatCurrency(saldoPorMedio.efectivo || 0, currency)}
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">Caja chica y cobros físicos</p>
            <button
              type="button"
              onClick={() => handleOpenAdjustModal('efectivo')}
              className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" /> Ajustar
            </button>
          </div>
        </div>

        {/* Banco / Transferencias */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
              <span>Banco / Transferencias</span>
              <Building2 className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-800 mt-2">
              {formatCurrency(saldoPorMedio.transferencia || 0, currency)}
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">Cuentas bancarias y pagos</p>
            <button
              type="button"
              onClick={() => handleOpenAdjustModal('transferencia')}
              className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" /> Ajustar
            </button>
          </div>
        </div>

        {/* Billeteras Digitales */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
              <span>Mercado Pago / Digital</span>
              <CreditCard className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-800 mt-2">
              {formatCurrency(saldoPorMedio.mercadopago || 0, currency)}
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">Cobros QR o digitales</p>
            <button
              type="button"
              onClick={() => handleOpenAdjustModal('mercadopago')}
              className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" /> Ajustar
            </button>
          </div>
        </div>

      </div>

      {/* Barra de Filtros y Botones para Registrar Movimiento */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Búsqueda y Filtros */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 flex-1">
          <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar movimiento, motivo o detalle..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="all">Ingresos y Egresos</option>
            <option value="ingreso">Solo Ingresos (+)</option>
            <option value="egreso">Solo Egresos (-)</option>
            <option value="ajustes">Solo Ajustes de Saldo</option>
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="all">Todas las Categorías</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          <select
            value={filterMethod}
            onChange={(e) => setFilterMethod(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="all">Todos los Medios de Pago</option>
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          {availableMonths.length > 0 && (
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-semibold"
            >
              <option value="all">Todos los Meses</option>
              {availableMonths.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          )}
        </div>

        {/* Botones Grandes Registrar, Exportar y Ajustar Saldo */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredTransactions.length === 0}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            title="Exportar movimientos filtrados a Excel (.xlsx)"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdjustModal(filterMethod !== 'all' ? filterMethod : 'efectivo')}
            className="bg-[#463a2c] hover:bg-[#6d4023] text-white font-bold px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            title="Realizar arqueo o ajuste manual de saldo dejando asentada fecha y motivo"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Ajustar Saldo
          </button>
          <button
            onClick={() => onNewTransaction('ingreso')}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Nuevo Ingreso
          </button>
          <button
            onClick={() => onNewTransaction('egreso')}
            className="bg-rose-700 hover:bg-rose-600 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Nuevo Egreso
          </button>
        </div>

      </div>

      {/* Tabla de Movimientos de Dinero */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Descripción / Detalle</th>
                <th className="py-3 px-4">Pedido Vinculado</th>
                <th className="py-3 px-4">Medio de Pago</th>
                <th className="py-3 px-4 text-right">Monto</th>
                <th className="py-3 px-4 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-slate-400 text-xs">
                    No hay movimientos registrados con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map(tx => {
                  const isIngreso = tx.type === 'ingreso';
                  const isAdjustment = tx.category === 'ajuste_saldo';
                  return (
                    <tr key={tx.id} className={`hover:bg-slate-50 transition-colors ${isAdjustment ? 'bg-amber-50/35' : ''}`}>
                      <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                        {formatDate(tx.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isAdjustment ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] bg-amber-100 text-amber-900 border border-amber-300">
                            <SlidersHorizontal className="w-3 h-3" />
                            Ajuste ({isIngreso ? '+' : '-'})
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                            isIngreso ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {isIngreso ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                            {isIngreso ? 'Ingreso' : 'Egreso'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        {CATEGORY_LABELS[tx.category] || tx.category}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium max-w-sm">
                        {tx.description || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {tx.order_number ? (
                          <span className="font-mono text-[11px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                            {tx.order_number} {tx.client_name ? `(${tx.client_name})` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {PAYMENT_METHODS[tx.payment_method] || tx.payment_method}
                      </td>
                      <td className={`py-3 px-4 text-right font-black text-sm whitespace-nowrap ${
                        isIngreso ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {isIngreso ? '+' : '-'}{formatCurrency(tx.amount, currency)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onEditTransaction(tx)}
                            className="text-slate-400 hover:text-amber-600 p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer transition-colors"
                            title="Editar / Corregir movimiento"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(tx.id)}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                            title="Eliminar movimiento"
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

      {/* MODAL AJUSTAR / ARQUEAR SALDO DE CAJA */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto border border-slate-200 dark:border-slate-700">
            <div className="bg-gradient-to-r from-[#463a2c] via-[#3a4537] to-[#496566] text-white p-4 sm:p-5 rounded-t-2xl flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <SlidersHorizontal className="w-5 h-5 text-[#ede3da]" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Ajustar Saldo de Caja</h3>
                  <p className="text-[11px] text-[#dcdbd8]">Asentá el arqueo con fecha y motivo en el historial</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-white/70 hover:text-white p-1.5 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdjust} className="p-5 space-y-4">
              {adjustError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{adjustError}</span>
                </div>
              )}

              {/* Selección de Caja / Medio de Pago */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Caja / Cuenta a Ajustar
                </label>
                <select
                  value={adjustForm.payment_method}
                  onChange={(e) => handleAdjustMethodChange(e.target.value)}
                  className="w-full text-sm p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                >
                  {Object.entries(PAYMENT_METHODS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label} — Actual: {formatCurrency(saldoPorMedio[k] || 0, currency)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Saldo Actual vs Nuevo Saldo Real */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Saldo Actual en Sistema</span>
                  <span className="text-lg font-black font-mono text-slate-700 dark:text-slate-200 mt-1 block">
                    {formatCurrency(adjustCurrentBalance, currency)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nuevo Saldo Real ({currency})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">{currency}</span>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="0"
                      value={adjustForm.target_balance}
                      onChange={(e) => setAdjustForm({ ...adjustForm, target_balance: e.target.value })}
                      className="w-full pl-8 pr-3 py-2.5 text-base font-black font-mono border border-amber-400 dark:border-amber-600 rounded-xl bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Diferencia calculada en vivo */}
              <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                adjustDiff > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : adjustDiff < 0
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
              }`}>
                <span className="font-bold">
                  {adjustDiff > 0
                    ? 'Diferencia a asentar (Ajuste positivo +):'
                    : adjustDiff < 0
                      ? 'Diferencia a asentar (Ajuste negativo -):'
                      : 'Diferencia a asentar:'}
                </span>
                <span className="font-mono text-sm font-black">
                  {adjustDiff > 0
                    ? `+${formatCurrency(adjustDiff, currency)}`
                    : adjustDiff < 0
                      ? `-${formatCurrency(Math.abs(adjustDiff), currency)}`
                      : formatCurrency(0, currency)}
                </span>
              </div>

              {/* Fecha del Ajuste */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  Fecha del Ajuste
                </label>
                <input
                  type="date"
                  required
                  value={adjustForm.date}
                  onChange={(e) => setAdjustForm({ ...adjustForm, date: e.target.value })}
                  className="w-full text-sm p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-semibold"
                />
              </div>

              {/* Motivo obligatorio + sugerencias rápidas */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Motivo del Ajuste (Obligatorio)
                </label>
                <textarea
                  rows="2"
                  required
                  placeholder="Ej: Saldo inicial al comenzar a usar el sistema, arqueo de caja del viernes, comisión bancaria..."
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  className="w-full text-sm p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ADJUST_REASONS.map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAdjustForm(prev => ({ ...prev, reason: r }))}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdjust || Math.abs(adjustDiff) < 0.01}
                  className="px-5 py-2.5 text-xs font-bold bg-[#6d4023] hover:bg-[#855130] text-white rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSavingAdjust ? 'Asentando...' : 'Asentar Ajuste de Saldo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
