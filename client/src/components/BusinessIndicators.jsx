import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Users,
  CheckCircle2,
  Clock,
  Target,
  Award,
  RefreshCw,
  Calendar,
  Megaphone,
  Wallet,
  CreditCard,
  AlertTriangle,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
  Plus,
  Trash2,
  DollarSign,
  Sparkles
} from 'lucide-react';
import { api } from '../services/api';
import { confirmAction } from '../utils/feedback';
import {
  formatCurrency,
  CONTACT_CHANNELS,
  getContactChannelLabel,
  CATEGORY_LABELS,
  PAYMENT_METHODS
} from '../utils/formatters';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function formatMonthLabel(monthKey) {
  if (!monthKey || monthKey === 'all') return 'Histórico Completo';
  const [y, m] = String(monthKey).split('-');
  const idx = Number(m) - 1;
  if (idx >= 0 && idx < 12) return `${MONTH_NAMES[idx]} ${y}`;
  return monthKey;
}

function formatShortMonth(monthKey) {
  if (!monthKey) return '-';
  const [y, m] = String(monthKey).split('-');
  const idx = Number(m) - 1;
  if (idx >= 0 && idx < 12) return `${SHORT_MONTHS[idx]} ${String(y).slice(-2)}`;
  return monthKey;
}

export default function BusinessIndicators({ settings }) {
  const currency = settings?.currency_symbol || '$';
  const [selectedMonth, setSelectedMonth] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Formulario de carga/edición de inversión publicitaria mensual por canal
  const [spendForm, setSpendForm] = useState({
    month: '',
    channel: 'instagram',
    amount: '',
    notes: ''
  });
  const [savingSpend, setSavingSpend] = useState(false);

  const loadIndicators = useCallback(async (monthParam) => {
    try {
      setLoading(true);
      setError(null);
      const params = monthParam ? { month: monthParam } : {};
      const res = await api.getBusinessIndicators(params);
      setData(res);
      if (!monthParam && res?.period?.selectedMonth) {
        setSelectedMonth(res.period.selectedMonth);
      }
      setSpendForm(prev => ({
        ...prev,
        month: (!monthParam || monthParam === 'all')
          ? (prev.month || res?.period?.currentMonth || '')
          : monthParam
      }));
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los indicadores del negocio.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveSpend = async (e) => {
    e.preventDefault();
    const targetMonth = spendForm.month || data?.period?.currentMonth;
    if (!targetMonth || !spendForm.channel) return;
    const amt = parseFloat(spendForm.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      alert('Ingresá un monto de inversión válido.');
      return;
    }
    try {
      setSavingSpend(true);
      await api.saveMarketingSpend({
        month: targetMonth,
        channel: spendForm.channel,
        amount: amt,
        notes: spendForm.notes
      });
      setSpendForm(prev => ({ ...prev, amount: '', notes: '' }));
      await loadIndicators(selectedMonth || undefined);
    } catch (err) {
      alert('Error al guardar inversión: ' + err.message);
    } finally {
      setSavingSpend(false);
    }
  };

  const handleDeleteSpend = async (id) => {
    const ok = await confirmAction('¿Eliminar este registro de inversión publicitaria?', {
      title: 'Eliminar Inversión',
      confirmLabel: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteMarketingSpend(id);
      await loadIndicators(selectedMonth || undefined);
    } catch (err) {
      alert('Error al eliminar inversión: ' + err.message);
    }
  };

  useEffect(() => {
    loadIndicators(selectedMonth || undefined);
  }, [selectedMonth, loadIndicators]);

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-slate-200 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
        <span className="text-xs font-semibold">Calculando indicadores del negocio...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-3">
        <span><b>Error:</b> {error}</span>
        <button
          type="button"
          onClick={() => loadIndicators(selectedMonth || undefined)}
          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const period = data?.period || {};
  const commercial = data?.resumenComercial || {};
  const channels = data?.canales || [];
  const marketing = data?.marketing || {};
  const topProducts = data?.productosMasVendidos || [];
  const ticket = data?.ticket || {};
  const cashflow = data?.caja || {};
  const ops = data?.operacion || {};
  const clients = data?.clientes || {};
  const hasAnyAdSpend = (marketing.totalInversion || 0) > 0;

  const periodLabel = period.isAllTime ? 'Histórico Completo' : formatMonthLabel(period.selectedMonth);
  const maxTrendVal = Math.max(
    1,
    ...(cashflow.tendenciaMensual || []).flatMap(m => [m.ingresos || 0, m.egresos || 0])
  );
  const maxProductRev = Math.max(1, ...topProducts.map(p => p.facturacionTotal || 0));

  const bestChannelByConv = channels
    .filter(c => c.channel !== 'sin_especificar' && c.consultas >= 1 && c.aceptados > 0)
    .sort((a, b) => (b.tasaAceptacion - a.tasaAceptacion) || (b.aceptados - a.aceptados))[0];

  const bestChannelByRev = channels
    .filter(c => c.channel !== 'sin_especificar' && c.facturacionAprobada > 0)
    .sort((a, b) => b.facturacionAprobada - a.facturacionAprobada)[0];

  return (
    <div className="space-y-5 sm:space-y-6">

      {/* CABECERA Y SELECTOR DE PERÍODO */}
      <div className="bg-gradient-to-r from-[#26211a] via-[#3a4537] to-[#496566] p-4 sm:p-6 rounded-2xl text-white shadow-lg border border-[#bcbcba]/25">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-2 border border-amber-400/30">
              <BarChart3 className="w-3.5 h-3.5" /> Inteligencia Comercial & KPIs del Taller
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Indicadores del Negocio
            </h1>
            <p className="text-xs text-[#e3e1dc] mt-1 max-w-2xl">
              Seguí de dónde llegan tus consultas, qué canales cierran más ventas, qué muebles se venden más, tu ticket promedio y el balance real de caja mes a mes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 bg-slate-950/60 border border-white/15 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
              <select
                value={selectedMonth || period.selectedMonth || ''}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer pr-1"
                aria-label="Seleccionar período"
              >
                <option value="all" className="text-slate-900 bg-white">
                  Histórico Completo (Todo)
                </option>
                {(period.availableMonths || []).map(mk => (
                  <option key={mk} value={mk} className="text-slate-900 bg-white">
                    {formatMonthLabel(mk)}{mk === period.currentMonth ? ' (Mes actual)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => loadIndicators(selectedMonth || undefined)}
              disabled={loading}
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
              title="Actualizar indicadores"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>
        </div>
      </div>

      {/* FILA 1: 4 KPIs PRINCIPALES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">

        {/* KPI 1: Ingresos del Mes */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {period.isAllTime ? 'Ingresos Totales' : 'Ingresos del Mes'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700 tracking-tight">
            {formatCurrency(cashflow.ingresos || 0, currency)}
          </div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span>Cobros en caja ({periodLabel})</span>
            {cashflow.mesAnterior?.variacionIngresosPct !== null && cashflow.mesAnterior?.variacionIngresosPct !== undefined && (
              <span className={`inline-flex items-center font-bold shrink-0 ${cashflow.mesAnterior.variacionIngresosPct >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {cashflow.mesAnterior.variacionIngresosPct >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {Math.abs(cashflow.mesAnterior.variacionIngresosPct)}%
              </span>
            )}
          </div>
        </div>

        {/* KPI 2: Gastos del Mes & Balance */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {period.isAllTime ? 'Gastos Totales' : 'Gastos del Mes'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700 tracking-tight">
            {formatCurrency(cashflow.egresos || 0, currency)}
          </div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span>Neto período:</span>
            <span className={`font-black ${(cashflow.resultadoNeto || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {(cashflow.resultadoNeto || 0) >= 0 ? '+' : ''}{formatCurrency(cashflow.resultadoNeto || 0, currency)}
            </span>
          </div>
        </div>

        {/* KPI 3: Monto Medio de Compra */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Monto Medio de Compra
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700 tracking-tight">
            {formatCurrency(ticket.ticketPromedio || 0, currency)}
          </div>
          <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-1">
            <span>{ticket.cantidadPedidosAprobados || 0} pedido(s) confirmado(s)</span>
            {!period.isAllTime && ticket.ticketPromedioHistorico > 0 && (
              <span className="text-slate-400">
                Hist: <b>{formatCurrency(ticket.ticketPromedioHistorico, currency)}</b>
              </span>
            )}
          </div>
        </div>

        {/* KPI 4: Consultas & Tasa de Aceptación */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Aceptación de Pedidos
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {commercial.tasaAceptacionGlobal || 0}%
            </span>
            <span className="text-xs font-bold text-slate-500">
              ({commercial.totalAceptados || 0}/{commercial.totalConsultas || 0} consultas)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
            <span>En espera: <b>{commercial.totalPendientes || 0}</b></span>
            <span>No aprob: <b>{commercial.totalRechazados || 0}</b></span>
          </div>
        </div>

      </div>

      {/* SECCIÓN 2: CONSULTAS Y ACEPTACIÓN POR CANAL DE CONTACTO */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Consultas y Aceptación por Canal de Contacto
              </h2>
              <p className="text-xs text-slate-500">
                Combina presupuestos del Cotizador y pedidos directos de {periodLabel} sin duplicar conversiones.
              </p>
            </div>
          </div>

          {(bestChannelByConv || bestChannelByRev) && (
            <div className="flex flex-wrap items-center gap-2">
              {bestChannelByConv && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Mayor cierre: {getContactChannelLabel(bestChannelByConv.channel)} ({bestChannelByConv.tasaAceptacion}%)
                </span>
              )}
              {bestChannelByRev && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Top ventas: {getContactChannelLabel(bestChannelByRev.channel)}
                </span>
              )}
            </div>
          )}
        </div>

        {channels.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-1">
            <p className="font-bold text-slate-700">Todavía no hay consultas ni pedidos registrados en {periodLabel}.</p>
            <p>Cuando cargues un pedido o presupuesto, elegí el <b>Canal de Contacto</b> para ver acá el rendimiento de cada canal.</p>
          </div>
        ) : (
          <>
            {/* Tabla Desktop / Tablet */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Canal de Contacto</th>
                    <th className="py-3 px-3 text-center">Consultas</th>
                    <th className="py-3 px-3 text-center">Aceptados</th>
                    <th className="py-3 px-3 text-center">No Aprob.</th>
                    <th className="py-3 px-3 text-center">En Espera</th>
                    <th className="py-3 px-4 w-44">Tasa de Aceptación</th>
                    <th className="py-3 px-3 text-right">Facturación</th>
                    <th className="py-3 px-3 text-right">Ticket Medio</th>
                    {hasAnyAdSpend && (
                      <>
                        <th className="py-3 px-3 text-right">Inversión</th>
                        <th className="py-3 px-3 text-right">CAC</th>
                        <th className="py-3 px-3 text-right">ROAS</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {channels.map(ch => (
                    <tr key={ch.channel} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {ch.channel === 'sin_especificar' ? (
                          <span className="text-slate-400 italic">Sin especificar</span>
                        ) : (
                          getContactChannelLabel(ch.channel)
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-black text-slate-800">{ch.consultas}</td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700">{ch.aceptados}</td>
                      <td className="py-3 px-3 text-center font-semibold text-rose-700">{ch.rechazados}</td>
                      <td className="py-3 px-3 text-center font-semibold text-slate-500">{ch.pendientes}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                ch.tasaAceptacion >= 50
                                  ? 'bg-emerald-600'
                                  : ch.tasaAceptacion >= 25
                                    ? 'bg-amber-600'
                                    : 'bg-rose-500'
                              }`}
                              style={{ width: `${Math.min(100, ch.tasaAceptacion)}%` }}
                            />
                          </div>
                          <span className="font-black text-slate-800 w-11 text-right">{ch.tasaAceptacion}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                        {formatCurrency(ch.facturacionAprobada, currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-amber-800 whitespace-nowrap">
                        {ch.ticketPromedio > 0 ? formatCurrency(ch.ticketPromedio, currency) : '-'}
                      </td>
                      {hasAnyAdSpend && (
                        <>
                          <td className="py-3 px-3 text-right font-semibold text-slate-600 whitespace-nowrap">
                            {ch.inversionPublicidad > 0 ? formatCurrency(ch.inversionPublicidad, currency) : '-'}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-indigo-700 whitespace-nowrap">
                            {ch.cac !== null && ch.cac !== undefined ? formatCurrency(ch.cac, currency) : '-'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {ch.roas !== null && ch.roas !== undefined ? (
                              <span className={`inline-block font-black px-2 py-0.5 rounded-full text-[11px] ${
                                ch.roas >= 4
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : ch.roas >= 2
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}>
                                {ch.roas}x
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tarjetas Móvil (iPhone) */}
            <div className="md:hidden space-y-2.5">
              {channels.map(ch => (
                <div key={ch.channel} className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-slate-900">
                      {ch.channel === 'sin_especificar' ? 'Sin especificar' : getContactChannelLabel(ch.channel)}
                    </span>
                    <span className="text-xs font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {ch.tasaAceptacion}% cierre
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ch.tasaAceptacion >= 50
                          ? 'bg-emerald-600'
                          : ch.tasaAceptacion >= 25
                            ? 'bg-amber-600'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, ch.tasaAceptacion)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                      <span className="text-slate-500">Consultas:</span>
                      <b className="text-slate-900">{ch.consultas}</b>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                      <span className="text-slate-500">Aceptados:</span>
                      <b className="text-emerald-700">{ch.aceptados}</b>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                      <span className="text-slate-500">Facturado:</span>
                      <b className="text-slate-900">{formatCurrency(ch.facturacionAprobada, currency)}</b>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                      <span className="text-slate-500">Ticket:</span>
                      <b className="text-amber-700">{ch.ticketPromedio > 0 ? formatCurrency(ch.ticketPromedio, currency) : '-'}</b>
                    </div>
                    {ch.inversionPublicidad > 0 && (
                      <>
                        <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                          <span className="text-slate-500">CAC:</span>
                          <b className="text-indigo-700">{ch.cac !== null ? formatCurrency(ch.cac, currency) : '-'}</b>
                        </div>
                        <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex justify-between">
                          <span className="text-slate-500">ROAS:</span>
                          <b className={ch.roas >= 4 ? 'text-emerald-700' : ch.roas >= 2 ? 'text-amber-700' : 'text-rose-700'}>
                            {ch.roas !== null ? `${ch.roas}x` : '-'}
                          </b>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* SECCIÓN 2.5: INVERSIÓN PUBLICITARIA, CAC Y ROAS */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Publicidad, CAC y ROAS ({periodLabel})
              </h2>
              <p className="text-xs text-slate-500">
                Cargá tu inversión mensual por canal (Instagram, Meta Ads, Google, etc.) para saber cuánto te cuesta cada venta y cuánto retorna cada peso invertido.
              </p>
            </div>
          </div>
        </div>

        {/* 4 Tarjetas KPI de Pauta: Inversión, CPL, CAC, ROAS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-amber-700" /> Inversión en Pauta
            </span>
            <div className="text-xl font-black text-slate-900">
              {formatCurrency(marketing.totalInversion || 0, currency)}
            </div>
            <span className="text-[11px] text-slate-500 block">
              {marketing.canalesConPauta || 0} canal(es) con inversión cargada
            </span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              CPL (Costo por Consulta)
            </span>
            <div className="text-xl font-black text-blue-700">
              {marketing.cplPauta !== null && marketing.cplPauta !== undefined
                ? formatCurrency(marketing.cplPauta, currency)
                : '—'}
            </div>
            <span className="text-[11px] text-slate-500 block">
              {marketing.consultasPauta || 0} consulta(s) desde canales pagos
            </span>
          </div>

          <div className="bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-900 block">
              CAC (Costo por Venta)
            </span>
            <div className="text-xl font-black text-indigo-700">
              {marketing.cacPauta !== null && marketing.cacPauta !== undefined
                ? formatCurrency(marketing.cacPauta, currency)
                : (marketing.cacGlobal !== null && marketing.cacGlobal !== undefined
                    ? formatCurrency(marketing.cacGlobal, currency)
                    : '—')}
            </div>
            <span className="text-[11px] text-slate-600 block">
              {marketing.relacionTicketCac
                ? <>Tu ticket cubre <b>{marketing.relacionTicketCac}x</b> el CAC</>
                : `${marketing.aceptadosPauta || 0} venta(s) cerrada(s) en pauta`}
            </span>
          </div>

          <div className={`p-3.5 rounded-xl border space-y-1 ${
            marketing.roasPauta >= 4
              ? 'bg-emerald-50/70 border-emerald-200'
              : marketing.roasPauta >= 2
                ? 'bg-amber-50/70 border-amber-200'
                : marketing.totalInversion > 0
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-slate-50 border-slate-200'
          }`}>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
              ROAS (Retorno Publicitario)
            </span>
            <div className={`text-xl font-black ${
              marketing.roasPauta >= 4
                ? 'text-emerald-700'
                : marketing.roasPauta >= 2
                  ? 'text-amber-700'
                  : marketing.totalInversion > 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
            }`}>
              {marketing.roasPauta !== null && marketing.roasPauta !== undefined
                ? `${marketing.roasPauta}x`
                : '—'}
            </div>
            <span className="text-[11px] text-slate-600 block">
              {marketing.roasPauta !== null && marketing.roasPauta !== undefined
                ? <>Cada {currency}1 generó <b>{currency}{marketing.roasPauta.toLocaleString('es-AR')}</b> en ventas</>
                : 'Cargá tu gasto de pauta abajo'}
            </span>
          </div>
        </div>

        {/* Formulario Rápido de Carga de Inversión Publicitaria */}
        <form onSubmit={handleSaveSpend} className="bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-amber-700" />
            Cargar o Actualizar Inversión Publicitaria Mensual
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Mes</label>
              <input
                type="month"
                required
                value={spendForm.month || period.currentMonth || ''}
                onChange={(e) => setSpendForm(prev => ({ ...prev, month: e.target.value }))}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-semibold"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Canal de Pauta</label>
              <select
                value={spendForm.channel}
                onChange={(e) => setSpendForm(prev => ({ ...prev, channel: e.target.value }))}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                {CONTACT_CHANNELS.map(ch => (
                  <option key={ch.id} value={ch.id}>{ch.label}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Inversión ({currency})</label>
              <input
                type="number"
                min="0"
                step="any"
                required
                placeholder="Ej: 85000"
                value={spendForm.amount}
                onChange={(e) => setSpendForm(prev => ({ ...prev, amount: e.target.value }))}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-bold"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Campaña / Nota (opcional)</label>
              <input
                type="text"
                placeholder="Ej: Meta Ads Reels muebles TV"
                value={spendForm.notes}
                onChange={(e) => setSpendForm(prev => ({ ...prev, notes: e.target.value }))}
                className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <button
                type="submit"
                disabled={savingSpend}
                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingSpend ? 'Guardando...' : 'Guardar Pauta'}
              </button>
            </div>
          </div>
        </form>

        {/* Listado de Inversiones Cargadas del Período */}
        {(marketing.spends || []).length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Inversiones Registradas ({periodLabel})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(marketing.spends || []).map(sp => (
                <div key={sp.id} className="bg-slate-50 px-3 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSpendForm({
                      month: sp.month,
                      channel: sp.channel,
                      amount: String(sp.amount),
                      notes: sp.notes || ''
                    })}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                    title="Clic para editar esta inversión"
                  >
                    <div className="font-bold text-slate-900 truncate">
                      {getContactChannelLabel(sp.channel)}{' '}
                      <span className="text-[10px] font-semibold text-slate-400">({formatShortMonth(sp.month)})</span>
                    </div>
                    {sp.notes && (
                      <div className="text-[11px] text-slate-500 truncate">{sp.notes}</div>
                    )}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-black text-amber-800">{formatCurrency(sp.amount, currency)}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSpend(sp.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      title="Eliminar inversión"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECCIÓN 3: PRODUCTOS MÁS VENDIDOS + EVOLUCIÓN MENSUAL DE CAJA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">

        {/* IZQUIERDA: PRODUCTOS MÁS VENDIDOS */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Productos / Muebles Más Vendidos
                </h2>
                <p className="text-xs text-slate-500">
                  Ranking por unidades y facturación en pedidos confirmados ({periodLabel})
                </p>
              </div>
            </div>
          </div>

          {topProducts.length === 0 ? (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
              No hay pedidos confirmados o entregados en {periodLabel} todavía.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topProducts.map((prod, idx) => {
                const widthPct = Math.max(6, Math.round((prod.facturacionTotal / maxProductRev) * 100));
                return (
                  <div key={prod.name + idx} className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-600 text-white'
                            : idx === 1
                              ? 'bg-slate-700 text-white'
                              : idx === 2
                                ? 'bg-amber-800/80 text-white'
                                : 'bg-slate-200 text-slate-700'
                        }`}>
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-xs sm:text-sm text-slate-900 truncate" title={prod.name}>
                          {prod.name}
                        </span>
                      </div>
                      <span className="font-black text-xs sm:text-sm text-slate-900 whitespace-nowrap shrink-0">
                        {formatCurrency(prod.facturacionTotal, currency)}
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-600"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        <b className="text-slate-800">{prod.unidades}</b> un. en {prod.pedidos} pedido(s)
                      </span>
                      <div className="flex items-center gap-2">
                        <span>Prom: <b>{formatCurrency(prod.precioPromedio, currency)}</b></span>
                        {prod.margenPromedioPorcentaje !== null && (
                          <span className="font-bold text-emerald-700">
                            Margen {prod.margenPromedioPorcentaje}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Resumen de Rango de Ticket */}
          {ticket.cantidadPedidosAprobados > 0 && (
            <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Ticket Mín.</span>
                <span className="text-xs font-black text-slate-800">{formatCurrency(ticket.ticketMinimo, currency)}</span>
              </div>
              <div className="bg-amber-50/70 p-2 rounded-lg border border-amber-200">
                <span className="text-[10px] font-bold uppercase text-amber-800 block">Mediana</span>
                <span className="text-xs font-black text-amber-800">{formatCurrency(ticket.ticketMediano, currency)}</span>
              </div>
              <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Ticket Máx.</span>
                <span className="text-xs font-black text-slate-800">{formatCurrency(ticket.ticketMaximo, currency)}</span>
              </div>
            </div>
          )}
        </div>

        {/* DERECHA: GASTOS E INGRESOS (ÚLTIMOS 6 MESES + DESGLOSE DE GASTOS) */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Ingresos vs Gastos Mensuales
                </h2>
                <p className="text-xs text-slate-500">
                  Evolución real de caja de los últimos 6 meses
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold shrink-0">
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" /> Ingresos
              </span>
              <span className="flex items-center gap-1 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" /> Gastos
              </span>
            </div>
          </div>

          {/* Gráfico de Barras Comparativo 6 Meses */}
          <div className="grid grid-cols-6 gap-2 items-end h-44 pt-4 px-1 bg-slate-50 rounded-xl border border-slate-200 p-3">
            {(cashflow.tendenciaMensual || []).map(m => {
              const ingH = m.ingresos > 0 ? Math.max(8, Math.round((m.ingresos / maxTrendVal) * 100)) : 2;
              const egrH = m.egresos > 0 ? Math.max(8, Math.round((m.egresos / maxTrendVal) * 100)) : 2;
              const isSelected = !period.isAllTime && m.month === period.selectedMonth;
              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonth(m.month)}
                  className={`flex flex-col items-center justify-end h-full gap-1.5 rounded-lg p-1 transition-colors cursor-pointer ${
                    isSelected ? 'bg-amber-100/70 ring-1 ring-amber-400' : 'hover:bg-slate-200/50'
                  }`}
                  title={`${formatMonthLabel(m.month)} | Ingresos: ${formatCurrency(m.ingresos, currency)} | Gastos: ${formatCurrency(m.egresos, currency)} | Neto: ${formatCurrency(m.neto, currency)}`}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-0">
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t bg-emerald-600 transition-all"
                      style={{ height: `${ingH}%` }}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 rounded-t bg-rose-600 transition-all"
                      style={{ height: `${egrH}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-bold leading-none ${isSelected ? 'text-amber-800' : 'text-slate-500'}`}>
                    {formatShortMonth(m.month)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Principales Categorías de Gasto del Período */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Principales Gastos ({periodLabel})
            </h3>
            {(cashflow.egresosPorCategoria || []).length === 0 ? (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                Sin egresos registrados en {periodLabel}.
              </p>
            ) : (
              <div className="space-y-2">
                {(cashflow.egresosPorCategoria || []).slice(0, 6).map(cat => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700 truncate">
                        {CATEGORY_LABELS[cat.category] || cat.category}
                      </span>
                      <span className="font-bold text-slate-900 whitespace-nowrap shrink-0">
                        {formatCurrency(cat.total, currency)}{' '}
                        <span className="text-slate-400 font-normal">({cat.porcentaje}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-600"
                        style={{ width: `${Math.min(100, cat.porcentaje)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* SECCIÓN 4: INDICADORES COMPLEMENTARIOS CLAVE PARA EL TALLER */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-amber-700" />
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
            Indicadores Complementarios de Gestión del Taller
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">

          {/* 1. Cobertura de Punto de Equilibrio y Margen Bruto */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Meta Equilibrio & Margen
              </span>
              <Percent className="w-4 h-4 text-amber-700" />
            </div>
            {ops.coberturaEquilibrioPct !== null ? (
              <>
                <div className="text-2xl font-black text-slate-900">
                  {ops.coberturaEquilibrioPct}%
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${ops.coberturaEquilibrioPct >= 100 ? 'bg-emerald-600' : 'bg-amber-600'}`}
                    style={{ width: `${Math.min(100, ops.coberturaEquilibrioPct)}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Vendido: <b>{formatCurrency(ticket.facturacionTotalPedidos || 0, currency)}</b> / Meta:{' '}
                  <b>{formatCurrency(ops.puntoEquilibrioMensual || 0, currency)}</b>
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Equilibrio mensual: <b>{formatCurrency(ops.puntoEquilibrioMensual || 0, currency)}</b> (seleccioná un mes puntual para medir avance).
              </p>
            )}
            <div className="pt-2 border-t border-slate-100 flex justify-between text-[11px]">
              <span className="text-slate-500">Margen bruto real:</span>
              <b className="text-emerald-700">
                {ops.margenBrutoRealPct !== null ? `${ops.margenBrutoRealPct}%` : 'Sin costos cargados'}
              </b>
            </div>
          </div>

          {/* 2. Cumplimiento de Entregas & Plazo de Fabricación */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Entregas & Plazos
              </span>
              <Clock className="w-4 h-4 text-blue-700" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {ops.tasaCumplimientoEntregas !== null ? `${ops.tasaCumplimientoEntregas}%` : '—'}
            </div>
            <p className="text-[11px] text-slate-500">
              {ops.tasaCumplimientoEntregas !== null
                ? `${ops.entregasATiempo} a tiempo • ${ops.entregasConDemora} con demora`
                : 'Aún sin pedidos marcados como entregados en este período'}
            </p>
            <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Tiempo medio fabricación:</span>
                <b className="text-slate-800">
                  {ops.diasPromedioProduccion !== null ? `${ops.diasPromedioProduccion} días` : '-'}
                </b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pedidos atrasados hoy:</span>
                <b className={ops.pedidosAtrasadosActuales > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                  {ops.pedidosAtrasadosActuales || 0}
                </b>
              </div>
            </div>
          </div>

          {/* 3. Clientes Recurrentes (Fidelización) */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Clientes Recurrentes
              </span>
              <Users className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900">
                {clients.tasaRecurrencia || 0}%
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                ({clients.clientesRecurrentes || 0}/{clients.clientesUnicos || 0})
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Clientes que volvieron a encargarte muebles (histórico total).
            </p>
            {(clients.topClientes || []).length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Principales clientes</span>
                {(clients.topClientes || []).slice(0, 2).map((c, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate text-slate-700 font-semibold">{c.name} ({c.pedidos})</span>
                    <b className="text-slate-900 shrink-0">{formatCurrency(c.facturacion, currency)}</b>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Pipeline Abierto & Medios de Cobro */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pipeline & Medios de Cobro
              </span>
              <CreditCard className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Presupuestos por responder</span>
              <div className="text-xl font-black text-amber-700">
                {formatCurrency(commercial.pipelineAbiertoMonto || 0, currency)}
              </div>
              <span className="text-[11px] text-slate-500">
                {commercial.pipelineAbiertoCantidad || 0} consulta(s) pendiente(s) de seguimiento
              </span>
            </div>
            {(cashflow.ingresosPorMedio || []).length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Cobros por medio</span>
                {(cashflow.ingresosPorMedio || []).slice(0, 3).map(pm => (
                  <div key={pm.method} className="flex justify-between gap-2">
                    <span className="truncate text-slate-600">{PAYMENT_METHODS[pm.method] || pm.method}</span>
                    <b className="text-slate-900 shrink-0">{pm.porcentaje}%</b>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>

      {/* MOTIVOS DE NO APROBACIÓN (si existen) */}
      {(commercial.motivosRechazo || []).length > 0 && (
        <div className="bg-rose-50/70 rounded-2xl p-4 sm:p-5 border border-rose-200 space-y-3">
          <div className="flex items-center gap-2 text-rose-800">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
              Principales Motivos de No Aprobación ({periodLabel})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {commercial.motivosRechazo.map((m, idx) => (
              <div key={idx} className="bg-white p-3 rounded-xl border border-rose-200 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">{m.reason}</span>
                <div className="text-right shrink-0">
                  <span className="font-black text-rose-700 block">{m.count} caso(s)</span>
                  <span className="text-[10px] text-slate-400">{formatCurrency(m.amount, currency)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
