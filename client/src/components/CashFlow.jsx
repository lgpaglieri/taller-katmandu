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
  Edit
} from 'lucide-react';
import { formatCurrency, formatDate, CATEGORY_LABELS, PAYMENT_METHODS } from '../utils/formatters';
import { api } from '../services/api';

export default function CashFlow({ 
  transactions, 
  orders, 
  onRefresh, 
  settings, 
  onNewTransaction, 
  onEditTransaction 
}) {
  const currency = settings?.currency_symbol || '$';
  const [filterType, setFilterType] = useState('all'); // 'all' | 'ingreso' | 'egreso'
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMethod, setFilterMethod] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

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

  // Filtrar transacciones
  const filteredTransactions = transactions.filter(tx => {
    const matchesType = filterType === 'all' || tx.type === filterType;
    const matchesCategory = filterCategory === 'all' || tx.category === filterCategory;
    const matchesMethod = filterMethod === 'all' || tx.payment_method === filterMethod;
    const matchesSearch = 
      (tx.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (CATEGORY_LABELS[tx.category] || tx.category).toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tx.client_name || '').toLowerCase().includes(searchQuery.toLowerCase());

    return matchesType && matchesCategory && matchesMethod && matchesSearch;
  });

  // Eliminar transacción
  const handleDelete = async (id) => {
    if (window.confirm('¿Seguro que deseas eliminar este movimiento de caja?')) {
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
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
            <span>Efectivo (Caja Taller)</span>
            <Banknote className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-800 mt-2">
            {formatCurrency(saldoPorMedio.efectivo || 0, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-2">Caja chica de mostrador y cobros físicos</p>
        </div>

        {/* Banco / Transferencias */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
            <span>Banco / Transferencias</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-800 mt-2">
            {formatCurrency(saldoPorMedio.transferencia || 0, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-2">Cuentas bancarias y pagos a proveedores</p>
        </div>

        {/* Billeteras Digitales */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
            <span>Mercado Pago / Digital</span>
            <CreditCard className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-800 mt-2">
            {formatCurrency(saldoPorMedio.mercadopago || 0, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-2">Cobros con QR o transferencias digitales</p>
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
              placeholder="Buscar movimiento o detalle..."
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
        </div>

        {/* Botones Grandes Registrar */}
        <div className="flex items-center gap-2">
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
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                        {formatDate(tx.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                          isIngreso ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {isIngreso ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                          {isIngreso ? 'Ingreso' : 'Egreso'}
                        </span>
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

    </div>
  );
}
