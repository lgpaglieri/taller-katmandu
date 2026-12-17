import React from 'react';
import { 
  TrendingUp, 
  Wallet, 
  Scale, 
  PieChart as PieChartIcon, 
  BarChart3, 
  BadgeDollarSign, 
  Building2, 
  CheckCircle, 
  AlertCircle, 
  AlertTriangle,
  Info,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Target,
  CheckCircle2,
  XCircle,
  Percent,
  Clock,
  FileText
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { formatCurrency, CATEGORY_LABELS } from '../utils/formatters';

const COLORS = ['#d97706', '#2563eb', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#f59e0b', '#64748b'];

export default function FinancialPosition({ summary, settings }) {
  const currency = settings?.currency_symbol || '$';
  const fin = summary?.financiera || {};
  const eco = summary?.economica || {};
  const com = summary?.comercial || {
    totalQuotes: 0,
    approvedCount: 0,
    rejectedCount: 0,
    pendingCount: 0,
    totalCotizado: 0,
    montoAprobado: 0,
    montoRechazado: 0,
    montoPendiente: 0,
    tasaAprobacion: 0,
    tasaAprobacionTotal: 0,
    motivosRechazo: []
  };

  // Posición financiera neta (Caja + A cobrar)
  const capitalDeTrabajo = (fin.saldoTotalDisponible || 0) + (fin.cuentasACobrar || 0);

  // Cobertura de costos fijos en meses (sin fallback inventado)
  const gastosFijos = Number(eco.gastosFijosMensualesEstimados) || 0;
  const mesesCoberturaNum = gastosFijos > 0 ? (capitalDeTrabajo / gastosFijos) : 0;
  const mesesCobertura = gastosFijos > 0 ? mesesCoberturaNum.toFixed(1) : '—';
  const beneficioOperativoDevengado = (Number(eco.margenBrutoTotal) || 0) - gastosFijos;
  const liquidityStatus = (fin.saldoTotalDisponible || 0) < 0 || (gastosFijos > 0 && mesesCoberturaNum < 1)
    ? 'critical'
    : (gastosFijos > 0 && mesesCoberturaNum < 2)
      ? 'warning'
      : 'healthy';

  // Preparar datos para gráfico de barras histórico mensual
  const historyData = (eco.historicoMensual || []).map(h => ({
    mes: h.month,
    Ingresos: Number(h.ingresos) || 0,
    Egresos: Number(h.egresos) || 0,
    Ganancia: (Number(h.ingresos) || 0) - (Number(h.egresos) || 0)
  }));

  // Preparar datos para gráfico de torta de egresos
  const expensePieData = (eco.desgloseEgresos || []).map(e => ({
    name: CATEGORY_LABELS[e.category] || e.category,
    value: Number(e.total) || 0
  }));

  return (
    <div className="space-y-6">
      
      {/* Encabezado Explicativo */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-4 sm:p-6 rounded-2xl text-white shadow-lg border border-amber-800/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-2 border border-amber-500/30">
              <Scale className="w-3.5 h-3.5" /> Diagnóstico Financiero & Económico
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Posición Económica y Financiera del Taller
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl">
              Distinguir entre <b>Finanzas (¿dónde está la plata hoy?)</b> y <b>Economía (¿el taller es rentable?)</b> es la clave para que tu negocio de carpintería crezca seguro y nunca te quedes sin flujo de caja.
            </p>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-700/80 text-xs">
            <span className="text-slate-400 block uppercase font-bold text-[10px]">Capital de Trabajo Total</span>
            <span className="text-xl font-black text-amber-400">{formatCurrency(capitalDeTrabajo, currency)}</span>
            <span className="text-[11px] text-emerald-400 block mt-0.5">
              Cubre <b>{mesesCobertura} meses</b> de costos fijos
            </span>
          </div>
        </div>
      </div>

      {/* COMPARATIVA LADO A LADO: FINANCIERA VS ECONÓMICA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* BLOQUE 1: POSICIÓN FINANCIERA (LIQUIDEZ Y CAJA) */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  1. Posición Financiera (Caja & Liquidez)
                </h2>
                <span className="text-xs text-slate-400">¿Con qué dinero contás en mano y en cuentas?</span>
              </div>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              Caja Real
            </span>
          </div>

          {/* Tarjetas de Saldo Inmediato */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Disponible Hoy en Caja</span>
              <span className="text-2xl font-black text-emerald-600 block mt-1">
                {formatCurrency(fin.saldoTotalDisponible || 0, currency)}
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Efectivo + Cuentas bancarias
              </span>
            </div>

            <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200">
              <span className="text-[10px] text-amber-800 uppercase font-bold block">Cuentas a Cobrar (Saldos)</span>
              <span className="text-2xl font-black text-amber-700 block mt-1">
                {formatCurrency(fin.cuentasACobrar || 0, currency)}
              </span>
              <span className="text-[11px] text-amber-900/80 mt-1 block">
                De {fin.pedidosPendientesCobro || 0} pedidos en taller
              </span>
            </div>
          </div>

          {/* Desglose por Medio de Pago */}
          <div className="space-y-2 pt-2">
            <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Disponibilidad por Medio de Pago:
            </h4>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-600 font-medium">Efectivo en Caja de Taller:</span>
                <span className="font-bold text-slate-800">{formatCurrency(fin.saldoPorMedio?.efectivo || 0, currency)}</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-600 font-medium">Banco / Transferencias:</span>
                <span className="font-bold text-slate-800">{formatCurrency(fin.saldoPorMedio?.transferencia || 0, currency)}</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-600 font-medium">Mercado Pago / Billeteras Digitales:</span>
                <span className="font-bold text-slate-800">{formatCurrency(fin.saldoPorMedio?.mercadopago || 0, currency)}</span>
              </div>
            </div>
          </div>

          {/* Semáforo de Liquidez Dinámico */}
          <div className={`p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
            liquidityStatus === 'critical'
              ? 'bg-rose-50/70 border-rose-200 text-rose-900'
              : liquidityStatus === 'warning'
                ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
          }`}>
            {liquidityStatus === 'healthy' ? (
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${liquidityStatus === 'critical' ? 'text-rose-600' : 'text-amber-600'}`} />
            )}
            <div>
              <span className="font-bold block">
                {liquidityStatus === 'critical'
                  ? 'Diagnóstico de Liquidez: Atención Requerida'
                  : liquidityStatus === 'warning'
                    ? 'Diagnóstico de Liquidez: Cobertura Ajustada'
                    : 'Diagnóstico de Liquidez: Estado Saludable'}
              </span>
              <span className="text-[11px] opacity-90">
                {liquidityStatus === 'critical'
                  ? 'Tu capital de trabajo actual cubre menos de 1 mes de costos fijos o la caja está negativa. Priorizá cobrar saldos pendientes y revisar gastos.'
                  : liquidityStatus === 'warning'
                    ? 'Tu capital de trabajo cubre entre 1 y 2 meses de costos fijos. Conviene sostener las señas del 50% para evitar tensiones de caja.'
                    : 'Tu caja actual más los saldos a cobrar cubren cómodamente tus insumos y costos fijos mensuales.'}
              </span>
            </div>
          </div>
        </div>

        {/* BLOQUE 2: POSICIÓN ECONÓMICA (RENTABILIDAD Y RESULTADOS) */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  2. Posición Económica (Rentabilidad & Margen)
                </h2>
                <span className="text-xs text-slate-400">¿El taller está generando ganancia real?</span>
              </div>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 shrink-0">
              Estado de Resultados
            </span>
          </div>

          {/* KPIs Económicos Clave */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Margen Bruto de Taller</span>
              <span className="text-2xl font-black text-indigo-600 block mt-1">
                {eco.margenBrutoPorcentaje || 0}%
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                {formatCurrency(eco.margenBrutoTotal || 0, currency)} ganancia bruta
              </span>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Punto de Equilibrio Mensual</span>
              <span className="text-2xl font-black text-slate-800 block mt-1">
                {formatCurrency(eco.puntoDeEquilibrioMensual || 0, currency)}
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Venta mínima para cubrir costos fijos
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block font-mono leading-snug">
                {formatCurrency(eco.gastosFijosMensualesEstimados || 0, currency)} ÷ {eco.margenPuntoEquilibrioUsado || 40}%{' '}
                <span className="font-sans">
                  {eco.usaMargenReferencia !== false && !(eco.margenBrutoPorcentaje > 0)
                    ? '(margen ref. sin pedidos aún)'
                    : '(margen bruto real)'}
                </span>
              </span>
            </div>
          </div>

          {/* Cascada de Resultados Operativos (P&L) */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center gap-2 p-2 rounded-lg bg-slate-50">
              <span className="text-slate-600 font-semibold">(+) Ventas Totales Pactadas / Devengadas:</span>
              <span className="font-bold text-slate-900 shrink-0 whitespace-nowrap">{formatCurrency(eco.ventasTotalesDevengadas || 0, currency)}</span>
            </div>
            <div className="flex justify-between items-center gap-2 p-2 rounded-lg bg-rose-50/60 text-rose-800">
              <span className="font-semibold">(-) Costo Directo de Mercadería (Maderas + Herrajes):</span>
              <span className="font-bold shrink-0 whitespace-nowrap">-{formatCurrency(eco.costosDirectosEstimados || 0, currency)}</span>
            </div>
            <div className="flex justify-between items-center gap-2 p-2 rounded-lg bg-indigo-50/60 text-indigo-900 font-bold border border-indigo-100">
              <span>(=) Margen Bruto de Producción:</span>
              <span className="shrink-0 whitespace-nowrap">{formatCurrency(eco.margenBrutoTotal || 0, currency)} ({eco.margenBrutoPorcentaje}%)</span>
            </div>
            <div className="flex justify-between items-center gap-2 p-2 rounded-lg bg-slate-50 text-slate-600">
              <span className="font-semibold">(-) Gastos Fijos Mensuales Taller (Alquiler, Luz, Amortización):</span>
              <span className="font-bold shrink-0 whitespace-nowrap">-{formatCurrency(eco.gastosFijosMensualesEstimados || 0, currency)}</span>
            </div>
            <div className={`flex justify-between items-center gap-2 p-2.5 rounded-lg font-black text-sm border ${
              beneficioOperativoDevengado >= 0
                ? 'bg-emerald-100/70 text-emerald-950 border-emerald-300'
                : 'bg-rose-50 text-rose-900 border-rose-300'
            }`}>
              <span>(=) Resultado Operativo Devengado:</span>
              <span className={`shrink-0 whitespace-nowrap ${beneficioOperativoDevengado >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {beneficioOperativoDevengado >= 0 ? '+' : '-'}{formatCurrency(Math.abs(beneficioOperativoDevengado), currency)}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2 p-2 rounded-lg bg-slate-50 text-slate-600 border border-slate-200">
              <span className="font-semibold">Saldo Neto Real en Caja (Ingresos − Egresos):</span>
              <span className={`font-black shrink-0 whitespace-nowrap ${(eco.resultadoNetoCaja || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {(eco.resultadoNetoCaja || 0) >= 0 ? '+' : '-'}{formatCurrency(Math.abs(eco.resultadoNetoCaja || 0), currency)}
              </span>
            </div>
          </div>

          {/* Información Didáctica */}
          <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
            <Target className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Regla de Oro en Carpintería</span>
              <span className="text-[11px] text-amber-800">
                Mantener el margen bruto por encima del 45% te permite absorber mermas de placas, desgaste de fresas y variaciones de precios sin perder rentabilidad.
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* BLOQUE 3: EFECTIVIDAD COMERCIAL & TASA DE PRESUPUESTOS APROBADOS (WIN RATE) */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-400 flex items-center justify-center font-bold">
              <Percent className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                3. Efectividad Comercial: % de Presupuestos Aprobados
              </h2>
              <span className="text-xs text-slate-400">
                Mide cuántos presupuestos se convierten en pedidos en taller y analiza motivos de rechazo
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-black px-3 py-1 rounded-full border ${
              com.tasaAprobacion >= 60 
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                : com.tasaAprobacion >= 40 
                  ? 'bg-amber-50 text-amber-700 border-amber-300' 
                  : 'bg-rose-50 text-rose-700 border-rose-300'
            }`}>
              Win Rate: {com.tasaAprobacion}% Aprobados
            </span>
          </div>
        </div>

        {/* 4 Métricas Clave de Presupuestos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          
          {/* Indicador Principal: % Aprobación */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider block">
                Tasa de Presupuestos Aprobados
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-black text-amber-700">
                  {com.tasaAprobacion}%
                </span>
                <span className="text-xs font-bold text-slate-500">
                  de {com.approvedCount + com.rejectedCount} decididos
                </span>
              </div>
            </div>
            
            {/* Barra de progreso de aprobación */}
            <div className="mt-3">
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden flex">
                <div 
                  className="bg-emerald-500 h-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, com.tasaAprobacion)}%` }}
                  title={`Aprobados: ${com.tasaAprobacion}%`}
                ></div>
                <div 
                  className="bg-rose-500 h-full transition-all duration-500" 
                  style={{ width: `${Math.max(0, 100 - com.tasaAprobacion)}%` }}
                  title={`No aprobados: ${100 - com.tasaAprobacion}%`}
                ></div>
              </div>
              <div className="flex justify-between text-[10px] font-bold mt-1 text-slate-500">
                <span className="text-emerald-700">✓ {com.approvedCount} Ganados</span>
                <span className="text-rose-700">✕ {com.rejectedCount} No Aprobados</span>
              </div>
            </div>
          </div>

          {/* Dinero Ganado en Presupuestos */}
          <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200">
            <span className="text-[10px] text-emerald-800 uppercase font-black tracking-wider block">
              Monto Aprobado / Ganado
            </span>
            <span className="text-2xl font-black text-emerald-700 block mt-1">
              {formatCurrency(com.montoAprobado, currency)}
            </span>
            <span className="text-[11px] text-emerald-900/80 mt-1 block">
              <b>{com.approvedCount} proyectos</b> confirmados
            </span>
          </div>

          {/* Dinero en Presupuestos No Aprobados */}
          <div className="bg-rose-50/70 p-4 rounded-xl border border-rose-200">
            <span className="text-[10px] text-rose-800 uppercase font-black tracking-wider block">
              Monto No Aprobado / Perdido
            </span>
            <span className="text-2xl font-black text-rose-700 block mt-1">
              {formatCurrency(com.montoRechazado, currency)}
            </span>
            <span className="text-[11px] text-rose-900/80 mt-1 block">
              <b>{com.rejectedCount} presupuestos</b> no aceptados
            </span>
          </div>

          {/* Presupuestos en Espera / Enviados */}
          <div className="bg-cyan-50/70 p-4 rounded-xl border border-cyan-200">
            <span className="text-[10px] text-cyan-800 uppercase font-black tracking-wider block">
              En Negociación / Espera
            </span>
            <span className="text-2xl font-black text-cyan-700 block mt-1">
              {formatCurrency(com.montoPendiente, currency)}
            </span>
            <span className="text-[11px] text-cyan-900/80 mt-1 block">
              <b>{com.pendingCount} cotizaciones</b> enviadas sin respuesta
            </span>
          </div>

        </div>

        {/* Motivos de Rechazo y Diagnóstico */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          
          {/* Desglose de Motivos */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                Motivos por los que no se aprueban presupuestos
              </h4>
              <span className="text-[10px] font-bold text-slate-400">Total: {com.rejectedCount}</span>
            </div>

            {(!com.motivosRechazo || com.motivosRechazo.length === 0) ? (
              <div className="text-xs text-slate-400 italic py-4 text-center">
                Aún no registraste presupuestos no aprobados con motivo.
              </div>
            ) : (
              <div className="space-y-2">
                {com.motivosRechazo.map((m, idx) => {
                  const percentOfRejections = com.rejectedCount > 0 
                    ? Math.round((m.count / com.rejectedCount) * 100) 
                    : 0;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{m.reason}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 font-bold">{m.count} ({percentOfRejections}%)</span>
                          <span className="text-slate-400 text-[11px]">[{formatCurrency(m.amount, currency)}]</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-rose-500 h-full rounded-full" 
                          style={{ width: `${percentOfRejections}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Diagnóstico y Recomendación Comercial Inteligente */}
          <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200/80 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs uppercase tracking-wider">
                <Target className="w-4 h-4 text-amber-700" />
                Diagnóstico de Estrategia Comercial de Taller
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {com.tasaAprobacion >= 75 ? (
                  <>
                    Tu tasa de aprobación del <b>{com.tasaAprobacion}%</b> es excepcionalmente alta. En carpintería a medida esto suele indicar que tus precios están muy competitivos; <b>tenés margen para incrementar tu markup un 5% a 10%</b> y ganar más dinero por hora de banco sin perder clientes.
                  </>
                ) : com.tasaAprobacion >= 50 ? (
                  <>
                    Tu tasa de aprobación del <b>{com.tasaAprobacion}%</b> es <b>óptima y saludable</b> para carpintería personalizada de calidad. Indica que filtrás clientes adecuadamente y mantenés un equilibrio entre volumen de pedidos y rentabilidad.
                  </>
                ) : (
                  <>
                    Tu tasa de aprobación del <b>{com.tasaAprobacion}%</b> está por debajo del promedio. Revisá los motivos de rechazo a la izquierda: si es <b>Precio</b>, considerá ofrecer alternativas de herrajes o melaminas más económicas; si es <b>Tiempo de entrega</b>, evaluá planificar cortes por lote o incorporar optimizador de corte.
                  </>
                )}
              </p>
            </div>

            <div className="pt-3 border-t border-amber-200/60 flex items-center justify-between text-[11px] text-amber-900/90 font-medium">
              <span>Total Cotizado Histórico: <b>{formatCurrency(com.totalCotizado, currency)}</b></span>
              <span>Presupuestos emitidos: <b>{com.totalQuotes}</b></span>
            </div>
          </div>

        </div>
      </div>

      {/* GRÁFICOS INTERACTIVOS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Gráfico 1: Evolución Mensual Ingresos vs Egresos (2 columnas) */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-800">
                Evolución de Ingresos, Egresos y Ganancia por Mes
              </h3>
            </div>
            <span className="text-xs text-slate-400">Valores en {currency}</span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={historyData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="mes" stroke="#64748b" fontSize={12} />
                <YAxis 
                  stroke="#64748b" 
                  fontSize={11}
                  tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                />
                <Tooltip 
                  formatter={(value) => [formatCurrency(value, currency), '']}
                  contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Bar dataKey="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Egresos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Ganancia" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 2: Desglose de Gastos por Categoría (1 columna) */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-800">
                Distribución de Egresos
              </h3>
            </div>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {expensePieData.length === 0 ? (
              <span className="text-xs text-slate-400">Sin datos de gastos</span>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expensePieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {expensePieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value) => [formatCurrency(value, currency), '']}
                    contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Leyenda de Categorías */}
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-[11px]">
            {expensePieData.map((item, index) => (
              <div key={index} className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 truncate">
                  <span 
                    className="w-2.5 h-2.5 rounded-full shrink-0" 
                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                  ></span>
                  <span className="text-slate-600 truncate">{item.name}</span>
                </div>
                <span className="font-bold text-slate-800 shrink-0">
                  {formatCurrency(item.value, currency)}
                </span>
              </div>
            ))}
          </div>

        </div>

      </div>

    </div>
  );
}
