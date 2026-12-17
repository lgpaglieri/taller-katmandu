import React, { useState, useEffect } from 'react';
import { 
  ArrowDownLeft, 
  ArrowUpRight, 
  X, 
  DollarSign, 
  Calendar, 
  Tag, 
  CreditCard, 
  FileText,
  AlertCircle
} from 'lucide-react';
import { api } from '../services/api';

export default function TransactionModal({
  isOpen,
  onClose,
  onSave,
  transaction = null,
  initialType = 'ingreso',
  orders = [],
  settings = {}
}) {
  const currency = settings?.currency_symbol || '$';

  const [txType, setTxType] = useState(initialType);
  const [txCategory, setTxCategory] = useState(initialType === 'ingreso' ? 'seña_pedido' : 'maderas_placas');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txMethod, setTxMethod] = useState('transferencia');
  const [txDescription, setTxDescription] = useState('');
  const [txOrderId, setTxOrderId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Sincronizar estado cuando se abre el modal o cambia la transacción
  useEffect(() => {
    if (isOpen) {
      setErrorMessage('');
      if (transaction) {
        setTxType(transaction.type || 'ingreso');
        setTxCategory(transaction.category || (transaction.type === 'ingreso' ? 'seña_pedido' : 'maderas_placas'));
        setTxAmount(transaction.amount ? String(transaction.amount) : '');
        setTxDate(transaction.date ? transaction.date.slice(0, 10) : new Date().toISOString().slice(0, 10));
        setTxMethod(transaction.payment_method || 'transferencia');
        setTxDescription(transaction.description || '');
        setTxOrderId(transaction.order_id ? String(transaction.order_id) : '');
      } else {
        const type = initialType || 'ingreso';
        setTxType(type);
        setTxCategory(type === 'ingreso' ? 'seña_pedido' : 'maderas_placas');
        setTxAmount('');
        setTxDate(new Date().toISOString().slice(0, 10));
        setTxMethod('transferencia');
        setTxDescription('');
        setTxOrderId('');
      }
    }
  }, [isOpen, transaction, initialType]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amountNum = parseFloat(txAmount);
    if (!amountNum || amountNum <= 0) {
      setErrorMessage('Por favor ingresá un monto válido mayor a 0');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage('');

      const payload = {
        type: txType,
        category: txCategory,
        amount: amountNum,
        date: txDate,
        payment_method: txMethod,
        description: txDescription.trim(),
        order_id: txOrderId ? parseInt(txOrderId, 10) : null
      };

      if (transaction && transaction.id) {
        await api.updateTransaction(transaction.id, payload);
      } else {
        await api.createTransaction(payload);
      }

      if (onSave) onSave();
      onClose();
    } catch (err) {
      console.error('Error guardando transacción:', err);
      setErrorMessage(err.message || 'Error al guardar el movimiento en la base de datos');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div 
        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 border border-slate-200 dark:border-slate-800 transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Encabezado */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              txType === 'ingreso' 
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' 
                : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
            }`}>
              {txType === 'ingreso' ? (
                <ArrowDownLeft className="w-5 h-5" />
              ) : (
                <ArrowUpRight className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                {transaction 
                  ? 'Modificar Movimiento de Caja' 
                  : (txType === 'ingreso' ? 'Registrar Cobro / Ingreso' : 'Registrar Gasto / Egreso')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Taller Katmandú • Libro Diario de Caja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMessage && (
          <div className="mt-3 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          
          {/* Selector Tipo: Ingreso / Egreso */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTxType('ingreso');
                setTxCategory('seña_pedido');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                txType === 'ingreso' 
                  ? 'bg-emerald-600 text-white shadow-md' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              + Cobro / Ingreso
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType('egreso');
                setTxCategory('maderas_placas');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                txType === 'egreso' 
                  ? 'bg-rose-700 text-white shadow-md' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              - Gasto / Egreso
            </button>
          </div>

          {/* Monto */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Monto ({currency}) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-lg">
                {currency}
              </span>
              <input
                type="number"
                required
                min="0.01"
                step="any"
                placeholder="0.00"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className="w-full pl-8 pr-3 py-2.5 text-xl font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
                autoFocus
              />
            </div>
          </div>

          {/* Categoría */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Categoría del Movimiento
            </label>
            <select
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
            >
              {txType === 'ingreso' ? (
                <>
                  <option value="seña_pedido">Seña 50% de Pedido</option>
                  <option value="saldo_pedido">Saldo Final contra Entrega</option>
                  <option value="venta_stock">Venta Directa de Mueble / Tablas</option>
                  <option value="otros_ingresos">Otros Ingresos del Taller</option>
                  <option value="ajuste_saldo">Ajuste / Arqueo de Saldo</option>
                </>
              ) : (
                <>
                  <option value="maderas_placas">Maderas y Placas (Maderera)</option>
                  <option value="herrajes">Herrajes y Correderas</option>
                  <option value="insumos_taller">Insumos (Colas, lijas, tornillos, laca)</option>
                  <option value="maquinaria_herramientas">Herramientas / Maquinaria</option>
                  <option value="alquiler_taller">Alquiler del Taller</option>
                  <option value="servicios_luz">Luz Trifásica / Gas / Servicios</option>
                  <option value="sueldos_mano_obra">Sueldos / Ayudantes / Montadores</option>
                  <option value="flete_traslado">Flete y Traslados de Muebles</option>
                  <option value="mantenimiento">Mantenimiento y Afilado de Hojas</option>
                  <option value="retiro_ganancias">Retiro de Ganancias del Titular</option>
                  <option value="devolucion_sena">Devolución de Seña a Cliente</option>
                  <option value="otros_gastos">Otros Gastos Varios</option>
                  <option value="ajuste_saldo">Ajuste / Arqueo de Saldo</option>
                </>
              )}
            </select>
          </div>

          {/* Medio de Pago & Fecha */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Medio de Pago
              </label>
              <select
                value={txMethod}
                onChange={(e) => setTxMethod(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
              >
                <option value="efectivo">Efectivo (Caja Taller)</option>
                <option value="transferencia">Transferencia Bancaria</option>
                <option value="mercadopago">Mercado Pago / Billetera Digital</option>
                <option value="cheque">Cheque</option>
                <option value="otro">Otro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Fecha
              </label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
              />
            </div>
          </div>

          {/* Vincular a Pedido (Opcional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Vincular a Pedido (Opcional)
            </label>
            <select
              value={txOrderId}
              onChange={(e) => setTxOrderId(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
            >
              <option value="">-- Sin vincular a pedido específico --</option>
              {orders.map(o => (
                <option key={o.id} value={o.id}>
                  {o.order_number} - {o.client_name} ({o.title})
                </option>
              ))}
            </select>
          </div>

          {/* Descripción */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Descripción / Concepto
            </label>
            <input
              type="text"
              placeholder={txType === 'ingreso' ? 'Ej: Seña 50% por Bajo Mesada...' : 'Ej: Compra de 2 placas roble dakar en maderera...'}
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-hidden"
            />
          </div>

          {/* Botones de Acción */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2.5 text-xs font-bold text-white rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 ${
                txType === 'ingreso' 
                  ? 'bg-emerald-600 hover:bg-emerald-500 active:scale-95' 
                  : 'bg-rose-700 hover:bg-rose-600 active:scale-95'
              } ${submitting ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              {submitting ? (
                <span>Guardando...</span>
              ) : (
                <>
                  {transaction ? 'Actualizar Movimiento' : (txType === 'ingreso' ? 'Guardar Cobro' : 'Guardar Gasto')}
                </>
              )}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
