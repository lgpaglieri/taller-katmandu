import React from 'react';
import { 
  Wallet, 
  BadgeDollarSign, 
  Hammer, 
  TrendingUp, 
  PlusCircle, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle,
  ChevronRight,
  FileSpreadsheet,
  Layers,
  Calculator
} from 'lucide-react';
import { formatCurrency, formatDate, ORDER_STATUSES, CATEGORY_LABELS } from '../utils/formatters';

export default function Dashboard({ 
  summary, 
  orders, 
  transactions, 
  setActiveTab, 
  onNewOrder, 
  onNewTransaction, 
  settings 
}) {
  const currency = settings?.currency_symbol || '$';
  const fin = summary?.financiera || {};
  const eco = summary?.economica || {};

  // Pedidos activos (no entregados, cancelados ni rechazados)
  const activeOrders = orders.filter(o => !['entregado', 'cancelado', 'no_aprobado'].includes(o.status));
  
  // Próximas entregas ordenadas por fecha prometida
  const upcomingDeliveries = [...activeOrders]
    .filter(o => o.delivery_date_promised)
    .sort((a, b) => new Date(a.delivery_date_promised) - new Date(b.delivery_date_promised))
    .slice(0, 4);

  // Últimos movimientos de caja
  const recentTransactions = transactions.slice(0, 5);

  return (
    <div className="space-y-6">
      
      {/* Saludo y Botones de Acción Rápida */}
      <div className="bg-gradient-to-r from-[#463a2c] via-[#3a4537] to-[#496566] rounded-2xl p-6 text-white shadow-xl border border-[#bcbcba]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-[#bcbcba]/80 bg-[#d6d1c6] shadow-lg shrink-0">
              <img src="/logo-kmnd.png" alt="Logo KMND" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6d4023]/55 text-[#f4f3f0] text-xs font-semibold mb-1.5 border border-[#c49e83]/40">
                <Hammer className="w-3.5 h-3.5 text-[#c49e83]" /> KMND • Panel de Control de Carpintería
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#f4f3f0]">
                Bienvenido a {settings?.business_name || 'Taller Katmandú'}
              </h1>
              <p className="text-[#dcdbd8] text-sm mt-1">
                Control integral de producción, costos, catálogo de planos y salud económica del taller.
              </p>
            </div>
          </div>

          {/* Botones de acción inmediata */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNewOrder()}
              className="bg-[#8c4416] hover:bg-[#a8561e] text-white font-bold px-4 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 text-sm cursor-pointer border border-[#e0ae7f]/45"
            >
              <PlusCircle className="w-4 h-4" />
              Nuevo Pedido
            </button>
            <button
              onClick={() => setActiveTab('estimator')}
              className="bg-[#262019] hover:bg-[#3a3026] text-white font-bold px-4 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 text-sm cursor-pointer border border-[#e0ae7f]/45"
            >
              <Calculator className="w-4 h-4 text-[#f0b984]" />
              Cotizador
            </button>
            <button
              onClick={() => onNewTransaction('ingreso')}
              className="bg-[#1f6f4a] hover:bg-[#27895c] text-white font-bold px-4 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 text-sm cursor-pointer border border-[#74c49c]/40"
            >
              <ArrowDownLeft className="w-4 h-4" />
              Registrar Cobro
            </button>
            <button
              onClick={() => onNewTransaction('egreso')}
              className="bg-[#28656c] hover:bg-[#368088] text-white font-bold px-4 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 text-sm cursor-pointer border border-[#7eb8bf]/40"
            >
              <ArrowUpRight className="w-4 h-4" />
              Registrar Gasto
            </button>
          </div>
        </div>
      </div>

      {/* 4 Tarjetas de Métricas Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Caja Real Disponible */}
        <div 
          onClick={() => setActiveTab('cashflow')}
          className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Caja Disponible Hoy</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {formatCurrency(fin.saldoTotalDisponible || 0, currency)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span>Efectivo: <b>{formatCurrency(fin.saldoPorMedio?.efectivo || 0, currency)}</b></span>
            <span>•</span>
            <span>Bancos: <b>{formatCurrency(fin.saldoPorMedio?.transferencia || 0, currency)}</b></span>
          </div>
        </div>

        {/* Saldos por Cobrar a Clientes */}
        <div 
          onClick={() => setActiveTab('orders')}
          className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Cuentas por Cobrar</span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <BadgeDollarSign className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-black text-amber-600 mt-2">
            {formatCurrency(fin.cuentasACobrar || 0, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            En {fin.pedidosPendientesCobro || 0} pedidos en curso
          </p>
        </div>

        {/* Pedidos en Taller */}
        <div 
          onClick={() => setActiveTab('orders')}
          className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedidos en Producción</span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Hammer className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {activeOrders.length} muebles
          </p>
          <p className="text-xs text-slate-500 mt-2">
            En corte, armado o listos p/ entrega
          </p>
        </div>

        {/* Margen Operativo / Rentabilidad */}
        <div 
          onClick={() => setActiveTab('financial')}
          className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Margen Bruto Promedio</span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-black text-indigo-600 mt-2">
            {eco.margenBrutoPorcentaje || 0}%
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Pto. Equilibrio: <b>{formatCurrency(eco.puntoDeEquilibrioMensual || 0, currency)}/mes</b>
          </p>
        </div>
      </div>

      {/* Sección Doble: Próximas Entregas + Flujo del Taller */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Próximas Entregas (2 columnas) */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">
                Próximas Entregas en Taller
              </h2>
            </div>
            <button
              onClick={() => setActiveTab('orders')}
              className="text-xs text-amber-700 font-semibold hover:text-amber-800 flex items-center gap-1 cursor-pointer"
            >
              Ver todos los pedidos <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingDeliveries.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">
              No hay entregas pendientes registradas con fecha programada.
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingDeliveries.map((order) => {
                const statusInfo = ORDER_STATUSES.find(s => s.id === order.status) || { label: order.status, color: 'bg-slate-100 text-slate-700' };
                const daysDiff = Math.ceil((new Date(order.delivery_date_promised) - new Date()) / (1000 * 60 * 60 * 24));
                const isUrgent = daysDiff <= 5;

                return (
                  <div
                    key={order.id}
                    onClick={() => setActiveTab('orders')}
                    className="p-3.5 rounded-lg border border-slate-100 hover:border-amber-300 hover:bg-amber-50/20 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">{order.order_number}</span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusInfo.color}`}>
                          {statusInfo.label}
                        </span>
                        {isUrgent && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                            <AlertTriangle className="w-3 h-3" /> Faltan {daysDiff} días
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-slate-800 text-sm mt-1">{order.title}</h3>
                      <p className="text-xs text-slate-500">Cliente: <b>{order.client_name}</b> {order.client_phone && `• ${order.client_phone}`}</p>
                    </div>

                    <div className="text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                      <div className="text-xs text-slate-400">Entrega pactada</div>
                      <div className="font-bold text-slate-800 text-sm">{formatDate(order.delivery_date_promised)}</div>
                      <div className="text-xs font-semibold text-amber-700 mt-0.5">
                        Saldo a cobrar: {formatCurrency(order.balance_pending, currency)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Acceso Rápido a Catálogo y Cotizador */}
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl border border-amber-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                <Calculator className="w-5 h-5 text-amber-700" />
                Cotizador & Presupuestos
              </div>
              {summary?.comercial?.tasaAprobacion !== undefined && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  {summary.comercial.tasaAprobacion}% Aprobados
                </span>
              )}
            </div>
            <p className="text-xs text-amber-800 mb-4">
              Calculá placas, despiece, herrajes y horas de taller. Gestioná el historial de presupuestos aprobados vs rechazados.
            </p>
            <button
              onClick={() => setActiveTab('estimator')}
              className="w-full bg-amber-700 hover:bg-amber-800 text-white font-semibold py-2 px-3 rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              Abrir Cotizador e Historial
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-2 text-slate-900 font-bold text-base">
              <Layers className="w-5 h-5 text-slate-700" />
              Catálogo de Planos y Despieces
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Subí planos técnicos en PDF o fotos, cargá listas de corte milimétricas y cloná a pedidos con 1 clic.
            </p>
            <button
              onClick={() => setActiveTab('catalog')}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white font-semibold py-2 px-3 rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              Ver Catálogo de Muebles
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Últimos Movimientos de Dinero Registrados */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              Últimos Movimientos de Caja
            </h2>
          </div>
          <button
            onClick={() => setActiveTab('cashflow')}
            className="text-xs text-amber-700 font-semibold hover:text-amber-800 flex items-center gap-1 cursor-pointer"
          >
            Ver libro de caja completo <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3">Categoría</th>
                <th className="py-2.5 px-3">Descripción</th>
                <th className="py-2.5 px-3">Medio de Pago</th>
                <th className="py-2.5 px-3 text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const isIngreso = tx.type === 'ingreso';
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-medium text-slate-700">{formatDate(tx.date)}</td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] ${
                        isIngreso ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {isIngreso ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                        {isIngreso ? 'Ingreso' : 'Egreso'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 font-medium">
                      {CATEGORY_LABELS[tx.category] || tx.category}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 font-medium max-w-xs truncate">
                      {tx.description}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 capitalize">{tx.payment_method}</td>
                    <td className={`py-2.5 px-3 text-right font-bold text-sm ${
                      isIngreso ? 'text-emerald-600' : 'text-rose-600'
                    }`}>
                      {isIngreso ? '+' : '-'}{formatCurrency(tx.amount, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
