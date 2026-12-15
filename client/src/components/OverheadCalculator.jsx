import React, { useState, useEffect } from 'react';
import { 
  Factory, 
  Plus, 
  Trash2, 
  Edit, 
  Calculator, 
  CheckCircle2, 
  Clock, 
  Building2, 
  Zap, 
  Wrench, 
  Package, 
  ShieldCheck, 
  TrendingUp, 
  DollarSign, 
  Save, 
  RefreshCw, 
  Printer, 
  ArrowRight,
  HardDrive
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { api } from '../services/api';

const CATEGORY_META = {
  alquiler: { label: 'Alquiler & Inmueble', icon: Building2, color: 'text-amber-700 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800' },
  servicios: { label: 'Servicios Públicos', icon: Zap, color: 'text-blue-700 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' },
  amortizaciones: { label: 'Amortización de Activos', icon: Wrench, color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700' },
  insumos_indirectos: { label: 'Insumos Varios & Taller', icon: Package, color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' },
  mantenimiento: { label: 'Mantenimiento Mecánico', icon: Factory, color: 'text-amber-800 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800' },
  otros: { label: 'Honorarios & Otros Fijos', icon: ShieldCheck, color: 'text-slate-600 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700' },
};

const formatUsd = (amount) => {
  const num = Number(amount) || 0;
  return `US$ ${num.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

export default function OverheadCalculator({ settings, onRefreshSettings }) {
  const currency = settings?.currency_symbol || '$';

  const [activeSection, setActiveSection] = useState('overhead'); // 'overhead' | 'assets'
  const [overheadData, setOverheadData] = useState({ items: [], assets: [], summary: {} });
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [syncStatus, setSyncStatus] = useState(null);

  // Cotización del Dólar para Activos (USD -> $)
  const [usdRateInput, setUsdRateInput] = useState('1200');
  const [isSavingUsdRate, setIsSavingUsdRate] = useState(false);

  // Parámetros de Capacidad de Taller
  const [capacity, setCapacity] = useState({
    workers: 2,
    daily_hours: 8,
    monthly_days: 21,
    efficiency_percent: 82
  });
  const [isSavingCapacity, setIsSavingCapacity] = useState(false);

  // Simulador por Mueble / Proyecto
  const [simulatorHours, setSimulatorHours] = useState(14);

  // Modal Crear / Editar Gasto Operativo Indirecto
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    category: 'alquiler',
    name: '',
    monthly_cost: '',
    notes: ''
  });

  // Modal Dedicado Crear / Editar Activo del Taller (USD)
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [assetForm, setAssetForm] = useState({
    name: '',
    purchase_value_usd: '',
    period_value: '5',
    period_unit: 'years', // 'years' | 'months'
    salvage_value_usd: '',
    notes: ''
  });

  const showNotice = (msg) => {
    setSyncStatus(msg);
    setTimeout(() => setSyncStatus(null), 5000);
  };

  const loadData = async () => {
    try {
      const res = await api.getOverhead();
      setOverheadData(res);
      if (res.summary?.usdExchangeRate) {
        setUsdRateInput(String(res.summary.usdExchangeRate));
      }
      if (res.summary?.capacity) {
        setCapacity({
          workers: res.summary.capacity.workers || 2,
          daily_hours: res.summary.capacity.dailyHours || 8,
          monthly_days: res.summary.capacity.monthlyDays || 21,
          efficiency_percent: res.summary.capacity.efficiency || 82
        });
      }
    } catch (err) {
      console.error('Error cargando costos indirectos:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Actualizar Cotización USD y recalcular todas las amortizaciones
  const handleSaveUsdRate = async (e) => {
    e.preventDefault();
    const parsedRate = Number(usdRateInput);
    if (!parsedRate || parsedRate <= 0) {
      alert('Ingresá una cotización del dólar válida mayor a 0.');
      return;
    }
    try {
      setIsSavingUsdRate(true);
      const res = await api.updateOverheadUsdRate(parsedRate);
      await loadData();
      if (onRefreshSettings) onRefreshSettings();
      showNotice(`✓ Dólar actualizado a ${formatCurrency(parsedRate, currency)}/USD. Se recalcularon ${res.updatedAssetsCount} activo(s) y la Carga Fabril pasó a ${formatCurrency(res.hourlyOverheadRate, currency)}/hora.`);
    } catch (err) {
      alert('Error actualizando cotización USD: ' + err.message);
    } finally {
      setIsSavingUsdRate(false);
    }
  };

  // Guardar Parámetros de Capacidad
  const handleSaveCapacity = async (e) => {
    e.preventDefault();
    try {
      setIsSavingCapacity(true);
      await api.updateOverheadCapacity(capacity);
      await loadData();
      if (onRefreshSettings) onRefreshSettings();
      showNotice('¡Parámetros de capacidad y tasa horaria recalculados con éxito!');
    } catch (err) {
      alert('Error guardando capacidad: ' + err.message);
    } finally {
      setIsSavingCapacity(false);
    }
  };

  // Sincronizar Carga Fabril con Cotizador
  const handleSyncEstimator = async () => {
    try {
      const res = await api.syncOverheadToEstimator();
      if (onRefreshSettings) onRefreshSettings();
      showNotice(`✓ Sincronizado: Carga Fabril de ${formatCurrency(res.hourlyOverheadRate, currency)}/hora aplicada al Cotizador de Presupuestos.`);
    } catch (err) {
      alert('Error al sincronizar: ' + err.message);
    }
  };

  // Abrir Modal Crear Gasto Operativo (o Activo si elige amortizaciones)
  const handleOpenCreate = (cat = 'alquiler') => {
    if (cat === 'amortizaciones') {
      handleOpenCreateAsset();
      return;
    }
    setEditingItem(null);
    setFormData({
      category: cat,
      name: '',
      monthly_cost: '',
      notes: ''
    });
    setIsModalOpen(true);
  };

  // Abrir Modal Editar Ítem (deriva a Modal de Activos si es amortización)
  const handleOpenEdit = (item) => {
    if (item.category === 'amortizaciones') {
      handleOpenEditAsset(item);
      return;
    }
    setEditingItem(item);
    setFormData({
      category: item.category,
      name: item.name,
      monthly_cost: String(item.monthly_cost),
      notes: item.notes || ''
    });
    setIsModalOpen(true);
  };

  // Guardar Gasto Operativo
  const handleSaveItem = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.updateOverheadItem(editingItem.id, formData);
      } else {
        await api.createOverheadItem(formData);
      }
      setIsModalOpen(false);
      await loadData();
      if (onRefreshSettings) onRefreshSettings();
    } catch (err) {
      alert('Error guardando ítem: ' + err.message);
    }
  };

  // Abrir Modal Nuevo Activo (USD)
  const handleOpenCreateAsset = () => {
    setEditingAsset(null);
    setAssetForm({
      name: '',
      purchase_value_usd: '',
      period_value: '5',
      period_unit: 'years',
      salvage_value_usd: '0',
      notes: ''
    });
    setIsAssetModalOpen(true);
  };

  // Abrir Modal Editar Activo (USD)
  const handleOpenEditAsset = (asset) => {
    setEditingAsset(asset);
    const months = Number(asset.amortization_months) > 0
      ? Number(asset.amortization_months)
      : (Number(asset.useful_years) > 0 ? Math.round(Number(asset.useful_years) * 12) : 60);
    const isExactYears = months >= 12 && months % 12 === 0;
    const purchaseUsd = asset.currency_mode === 'USD' && Number(asset.purchase_value_usd) > 0
      ? Number(asset.purchase_value_usd)
      : (asset.effective_purchase_usd || '');
    const salvageUsd = asset.currency_mode === 'USD'
      ? (Number(asset.salvage_value_usd) || 0)
      : (asset.effective_salvage_usd || 0);

    setAssetForm({
      name: asset.name || '',
      purchase_value_usd: purchaseUsd !== '' ? String(purchaseUsd) : '',
      period_value: String(isExactYears ? months / 12 : months),
      period_unit: isExactYears ? 'years' : 'months',
      salvage_value_usd: String(salvageUsd),
      notes: asset.notes || ''
    });
    setIsAssetModalOpen(true);
  };

  // Guardar Activo (USD)
  const handleSaveAsset = async (e) => {
    e.preventDefault();
    const pvUsd = Number(assetForm.purchase_value_usd) || 0;
    const svUsd = Number(assetForm.salvage_value_usd) || 0;
    const periodNum = Number(assetForm.period_value) || 0;
    const months = assetForm.period_unit === 'years'
      ? Math.round(periodNum * 12)
      : Math.round(periodNum);

    if (pvUsd <= 0) {
      alert('Ingresá un valor de compra en dólares mayor a 0.');
      return;
    }
    if (months <= 0) {
      alert('Ingresá un período de amortización mayor a 0.');
      return;
    }
    if (svUsd > pvUsd) {
      alert('El valor final en dólares no puede ser mayor al valor de compra.');
      return;
    }

    const payload = {
      category: 'amortizaciones',
      name: assetForm.name.trim(),
      currency_mode: 'USD',
      purchase_value_usd: pvUsd,
      salvage_value_usd: svUsd,
      amortization_months: months,
      useful_years: Math.round((months / 12) * 100) / 100,
      notes: assetForm.notes.trim()
    };

    try {
      if (editingAsset) {
        await api.updateOverheadItem(editingAsset.id, payload);
      } else {
        await api.createOverheadItem(payload);
      }
      setIsAssetModalOpen(false);
      await loadData();
      if (onRefreshSettings) onRefreshSettings();
      showNotice(`✓ Activo "${payload.name}" guardado y amortización mensual actualizada en la Carga Fabril.`);
    } catch (err) {
      alert('Error guardando activo: ' + err.message);
    }
  };

  // Eliminar Ítem o Activo
  const handleDeleteItem = async (id, label = 'este costo indirecto') => {
    if (window.confirm(`¿Seguro que deseas eliminar ${label}?`)) {
      try {
        await api.deleteOverheadItem(id);
        await loadData();
        if (onRefreshSettings) onRefreshSettings();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  const { items = [], assets = [], summary = {} } = overheadData;
  const totalMonthlyOverhead = summary.totalMonthlyOverhead || 0;
  const productiveMonthlyHours = summary.productiveMonthlyHours || 1;
  const hourlyOverheadRate = summary.hourlyOverheadRate || 0;
  const overheadPercentOnLabor = summary.overheadPercentOnLabor || 0;
  const byCategory = summary.byCategory || {};
  const usdExchangeRate = summary.usdExchangeRate || Number(usdRateInput) || 1200;
  const assetsSummary = summary.assetsSummary || {
    count: assets.length,
    totalPurchaseUsd: 0,
    totalSalvageUsd: 0,
    totalDepreciableUsd: 0,
    totalMonthlyAmortizationUsd: 0,
    totalMonthlyAmortizationArs: byCategory.amortizaciones || 0
  };

  // Filtrado de lista en vista de Carga Fabril
  const filteredItems = items.filter(i => selectedCategory === 'all' || i.category === selectedCategory);

  // Cálculo simulado para un mueble específico
  const simulatedProjectOverhead = Math.round(Number(simulatorHours || 0) * hourlyOverheadRate);

  // Cálculo en vivo dentro del modal de Activo USD
  const previewPurchaseUsd = Number(assetForm.purchase_value_usd) || 0;
  const previewSalvageUsd = Number(assetForm.salvage_value_usd) || 0;
  const previewPeriodNum = Number(assetForm.period_value) || 0;
  const previewMonths = assetForm.period_unit === 'years'
    ? Math.round(previewPeriodNum * 12)
    : Math.round(previewPeriodNum);
  const previewDepreciableUsd = Math.max(0, previewPurchaseUsd - previewSalvageUsd);
  const previewMonthlyUsd = previewMonths > 0 ? previewDepreciableUsd / previewMonths : 0;
  const previewMonthlyArs = Math.round(previewMonthlyUsd * usdExchangeRate);

  const amortizationHourlyImpact = productiveMonthlyHours > 0
    ? Math.round((assetsSummary.totalMonthlyAmortizationArs || 0) / productiveMonthlyHours)
    : 0;

  return (
    <div className="space-y-6">
      
      {/* 1. ENCABEZADO PRINCIPAL KMND */}
      <div className="bg-gradient-to-r from-[#463a2c] via-[#3a4537] to-[#496566] p-5 sm:p-6 rounded-2xl text-white shadow-lg border border-[#bcbcba]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6d4023]/60 text-[#f4f3f0] text-xs font-semibold mb-2 border border-[#c49e83]/40">
              <Factory className="w-3.5 h-3.5 text-[#c49e83]" /> Costos Indirectos (CIF) & Activos del Taller
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#f4f3f0]">
              Estructura de Carga Fabril & Amortizaciones en USD
            </h1>
            <p className="text-xs text-[#dcdbd8] mt-1 max-w-3xl leading-relaxed">
              Administrá tus gastos fijos y el inventario de activos/máquinas en dólares para calcular automáticamente tus <b>amortizaciones mensuales</b> y tu <b>tasa horaria de carga fabril</b>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSyncEstimator}
              className="bg-[#6d4023] hover:bg-[#855130] text-white font-bold text-xs px-4 py-2 rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all duration-150 border border-[#c49e83]/30"
              title="Aplica la tasa horaria de carga fabril calculada al cotizador de presupuestos"
            >
              <RefreshCw className="w-4 h-4" />
              Sincronizar con Cotizador
            </button>
            <button
              onClick={() => window.print()}
              className="bg-[#26211a]/80 hover:bg-[#26211a] text-[#f4f3f0] font-semibold text-xs px-3.5 py-2 rounded-xl border border-[#bcbcba]/30 flex items-center gap-1.5 cursor-pointer no-print transition-colors"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
          </div>
        </div>

        {syncStatus && (
          <div className="mt-4 p-3 bg-emerald-900/70 border border-emerald-400/50 rounded-xl text-emerald-100 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{syncStatus}</span>
          </div>
        )}
      </div>

      {/* SELECTOR DE SECCIÓN: CARGA FABRIL vs ACTIVOS DEL TALLER (USD) */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 overflow-x-auto whitespace-nowrap -mx-1 px-1 no-print">
        <button
          type="button"
          onClick={() => setActiveSection('overhead')}
          className={`pb-3 px-4 text-xs font-bold transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeSection === 'overhead'
              ? 'border-amber-600 text-amber-700 dark:text-amber-300'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Factory className="w-4 h-4" />
          <span>Carga Fabril & Gastos Operativos</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
            {formatCurrency(hourlyOverheadRate, currency)}/h
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('assets')}
          className={`pb-3 px-4 text-xs font-bold transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeSection === 'assets'
              ? 'border-amber-600 text-amber-700 dark:text-amber-300'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Activos del Taller & Amortizaciones (USD)</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold">
            {assetsSummary.count} activos · {formatUsd(assetsSummary.totalMonthlyAmortizationUsd)}/mes
          </span>
        </button>
      </div>

      {/* =====================================================================
          SECCIÓN A: ACTIVOS DEL TALLER & AMORTIZACIONES EN DÓLARES (USD)
         ===================================================================== */}
      {activeSection === 'assets' && (
        <div className="space-y-6">
          
          {/* Barra de Tipo de Cambio USD */}
          <form
            onSubmit={handleSaveUsdRate}
            className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">
                  Cotización del Dólar para Amortizaciones (USD → {currency})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Todos los activos se valúan en USD para proteger tu reposición de maquinaria. Al actualizar el dólar, se recalculan automáticamente las amortizaciones mensuales en {currency} y tu tasa de Carga Fabril.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-500">1 USD = {currency}</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-24 text-sm font-black bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none text-right"
                />
              </div>
              <button
                type="submit"
                disabled={isSavingUsdRate}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSavingUsdRate ? 'animate-spin' : ''}`} />
                {isSavingUsdRate ? 'Recalculando...' : 'Actualizar Dólar'}
              </button>
            </div>
          </form>

          {/* 4 KPIs de Activos en USD y su impacto en Carga Fabril */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
                <span>Valor Compra Activos</span>
                <HardDrive className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-2">
                {formatUsd(assetsSummary.totalPurchaseUsd)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {assetsSummary.count} máquina(s) / equipo(s) en taller
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
                <span>Valor Final / Residual</span>
                <ShieldCheck className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-2">
                {formatUsd(assetsSummary.totalSalvageUsd)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Amortizable neto: <b>{formatUsd(assetsSummary.totalDepreciableUsd)}</b>
              </p>
            </div>

            <div className="bg-gradient-to-br from-[#6d4023] to-[#463a2c] text-white rounded-2xl p-5 shadow-md border border-[#c49e83]/30">
              <div className="flex items-center justify-between text-xs text-[#ede3da] uppercase font-semibold">
                <span>Amortización Mensual (USD)</span>
                <Calculator className="w-4 h-4 text-[#c49e83]" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-1.5">
                {formatUsd(assetsSummary.totalMonthlyAmortizationUsd)}
                <span className="text-xs font-normal text-[#ede3da]"> / mes</span>
              </div>
              <p className="text-[11px] text-[#ede3da]/85 mt-1.5">
                Reserva mensual en dólares para reposición
              </p>
            </div>

            <div className="bg-gradient-to-br from-[#3a4537] to-[#496566] text-white rounded-2xl p-5 shadow-md border border-[#bcbcba]/30">
              <div className="flex items-center justify-between text-xs text-[#e0e5de] uppercase font-semibold">
                <span>Impacto en Carga Fabril</span>
                <Factory className="w-4 h-4 text-[#bcbcba]" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-1.5">
                {formatCurrency(assetsSummary.totalMonthlyAmortizationArs, currency)}
                <span className="text-xs font-normal text-[#e0e5de]"> / mes</span>
              </div>
              <p className="text-[11px] text-[#e0e5de]/85 mt-1.5">
                Equivale a <b>{formatCurrency(amortizationHourlyImpact, currency)}/hora</b> productiva
              </p>
            </div>
          </div>

          {/* Tabla Inventario de Activos del Taller (USD) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Activos del Taller & Maquinaria (USD)
                  </h3>
                  <span className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full">
                    {assets.length} activos
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Fórmula: <span className="font-mono font-semibold">(Valor Compra USD − Valor Final USD) ÷ Período en Meses × Cotización USD</span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenCreateAsset}
                className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Agregar Activo (USD)
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4">Activo / Máquina</th>
                    <th className="py-3 px-4 text-right">Valor Compra (USD)</th>
                    <th className="py-3 px-4 text-center">Período Amortización</th>
                    <th className="py-3 px-4 text-right">Valor Final (USD)</th>
                    <th className="py-3 px-4 text-right">Amort. / Mes (USD)</th>
                    <th className="py-3 px-4 text-right">Amort. / Mes ({currency})</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assets.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-10 text-center text-slate-400">
                        <Wrench className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="font-semibold text-slate-500">Aún no cargaste activos del taller en dólares.</p>
                        <p className="text-[11px] mt-1">Agregá tu escuadradora, pegadora de cantos, compresor, herramientas o vehículo para calcular la amortización mensual exacta.</p>
                      </td>
                    </tr>
                  ) : (
                    assets.map(asset => {
                      const months = asset.amortization_months || (asset.useful_years ? Math.round(asset.useful_years * 12) : 0);
                      const yearsLabel = months >= 12 ? `${(months / 12).toFixed(months % 12 === 0 ? 0 : 1)} años` : `${months} meses`;
                      const isNativeUsd = asset.currency_mode === 'USD' && Number(asset.purchase_value_usd) > 0;

                      return (
                        <tr key={asset.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800 dark:text-slate-100">{asset.name}</span>
                              {isNativeUsd ? (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  USD
                                </span>
                              ) : (
                                <span
                                  className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700"
                                  title="Cargado originalmente en pesos. Editalo para fijar su valor exacto en dólares."
                                >
                                  Base {currency}
                                </span>
                              )}
                            </div>
                            {asset.notes && (
                              <div className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">{asset.notes}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatUsd(asset.effective_purchase_usd)}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex flex-col items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                              <span className="font-bold text-[11px]">{yearsLabel}</span>
                              <span className="text-[10px] text-slate-400">{months} meses</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatUsd(asset.effective_salvage_usd)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-black text-amber-700 dark:text-amber-300 whitespace-nowrap">
                            {formatUsd(asset.monthly_amortization_usd)}
                            <span className="text-[10px] text-slate-400 font-normal"> / mes</span>
                          </td>
                          <td className="py-3 px-4 text-right font-black text-sm text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            {formatCurrency(asset.monthly_cost, currency)}
                            <span className="text-[10px] text-slate-400 font-normal"> / mes</span>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleOpenEditAsset(asset)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-amber-50 cursor-pointer transition-colors"
                                title="Editar activo en USD"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteItem(asset.id, `el activo "${asset.name}"`)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title="Eliminar activo"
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
                {assets.length > 0 && (
                  <tfoot className="bg-slate-50 dark:bg-slate-800/70 font-bold border-t border-slate-200 dark:border-slate-700">
                    <tr>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                        Total Activos del Taller
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatUsd(assetsSummary.totalPurchaseUsd)}
                      </td>
                      <td className="py-3 px-4 text-center text-[11px] text-slate-500">
                        {assets.length} ítem(s)
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatUsd(assetsSummary.totalSalvageUsd)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-amber-700 dark:text-amber-300 whitespace-nowrap">
                        {formatUsd(assetsSummary.totalMonthlyAmortizationUsd)} / mes
                      </td>
                      <td className="py-3 px-4 text-right font-black text-base text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                        {formatCurrency(assetsSummary.totalMonthlyAmortizationArs, currency)} / mes
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECCIÓN B: CARGA FABRIL GENERAL & GASTOS OPERATIVOS
         ===================================================================== */}
      {activeSection === 'overhead' && (
        <div className="space-y-6">
          
          {/* 2. TARJETAS DE MÉTRICAS CLAVE (KPIs) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Costo Fijo Total Mensual */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
                <span>Costo Indirecto Mensual</span>
                <Building2 className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-2">
                {formatCurrency(totalMonthlyOverhead, currency)}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                Incluye {formatCurrency(assetsSummary.totalMonthlyAmortizationArs, currency)} de amortizaciones
              </p>
            </div>

            {/* Tasa Horaria de Carga Fabril */}
            <div className="bg-gradient-to-br from-amber-600 to-amber-700 text-white rounded-2xl p-5 shadow-md border border-amber-500/40">
              <div className="flex items-center justify-between text-xs text-amber-100 uppercase font-semibold">
                <span>Tasa de Carga Fabril</span>
                <Factory className="w-4 h-4 text-amber-200" />
              </div>
              <div className="text-3xl font-black text-white mt-1">
                {formatCurrency(hourlyOverheadRate, currency)} <span className="text-xs font-normal text-amber-100">/ hora</span>
              </div>
              <p className="text-[11px] text-amber-100/90 mt-2">
                Monto a recargar por cada hora de taller trabajada
              </p>
            </div>

            {/* Amortizaciones desde Activos USD */}
            <div
              onClick={() => setActiveSection('assets')}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 hover:border-amber-500 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
                <span>Amortizaciones (USD)</span>
                <Wrench className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-2">
                {formatUsd(assetsSummary.totalMonthlyAmortizationUsd)}
                <span className="text-xs font-normal text-slate-500"> / mes</span>
              </div>
              <div className="text-[11px] text-amber-700 font-bold mt-2 flex items-center gap-1 group-hover:underline">
                <span>{formatCurrency(assetsSummary.totalMonthlyAmortizationArs, currency)} · Gestionar {assetsSummary.count} activos</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </div>

            {/* Horas Productivas & % sobre MO */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
                <span>Horas Prod. / % s/ MO</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-2">
                {productiveMonthlyHours} <span className="text-xs font-normal text-slate-500">hs</span>
                <span className="text-sm font-bold text-emerald-600 ml-2">({overheadPercentOnLabor}%)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                {capacity.workers} operario(s) • {capacity.efficiency_percent}% eficiencia
              </p>
            </div>

          </div>

          {/* 3. SIMULADOR POR MUEBLE & PARÁMETROS DE CAPACIDAD */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Simulador de Absorción por Proyecto (5 Cols) */}
            <div className="lg:col-span-5 bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Calculator className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Simulador de Carga Fabril por Mueble
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Ingresá cuántas horas de taller requerirá la fabricación de un mueble para conocer exactamente cuánta carga fabril debe absorber:
                </p>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Horas de Taller estimadas (Corte, Enchapado, Armado):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="500"
                        value={simulatorHours}
                        onChange={(e) => setSimulatorHours(Number(e.target.value) || 0)}
                        className="w-28 text-lg font-black p-2 border border-slate-300 rounded-lg text-center"
                      />
                      <span className="text-xs font-semibold text-slate-500">horas de banco</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-600">Fórmula de absorción:</span>
                      <span className="font-mono text-xs text-slate-500">{simulatorHours} hs × {formatCurrency(hourlyOverheadRate, currency)}/h</span>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs font-bold text-slate-800">Carga Fabril para este Mueble:</span>
                      <span className="text-xl font-black text-amber-700">
                        {formatCurrency(simulatedProjectOverhead, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 mt-4 italic">
                💡 En el Cotizador de Presupuestos, este cálculo se aplica automáticamente según las horas de taller asignadas al proyecto.
              </p>
            </div>

            {/* Capacidad Productiva de Taller (7 Cols) */}
            <div className="lg:col-span-7 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Capacidad Productiva & Base de Cálculo
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Jornadas y personal efectivo
                </span>
              </div>

              <form onSubmit={handleSaveCapacity} className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Operarios en Taller
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={capacity.workers}
                      onChange={(e) => setCapacity({ ...capacity, workers: Number(e.target.value) || 1 })}
                      className="w-full text-sm font-bold p-2 border border-slate-300 rounded-lg"
                    />
                    <span className="text-[10px] text-slate-400">Carpinteros en banco</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Horas / Jornada
                    </label>
                    <input
                      type="number"
                      min="4"
                      max="12"
                      required
                      value={capacity.daily_hours}
                      onChange={(e) => setCapacity({ ...capacity, daily_hours: Number(e.target.value) || 8 })}
                      className="w-full text-sm font-bold p-2 border border-slate-300 rounded-lg"
                    />
                    <span className="text-[10px] text-slate-400">Horas diarias</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Días Hábiles / Mes
                    </label>
                    <input
                      type="number"
                      min="15"
                      max="30"
                      required
                      value={capacity.monthly_days}
                      onChange={(e) => setCapacity({ ...capacity, monthly_days: Number(e.target.value) || 21 })}
                      className="w-full text-sm font-bold p-2 border border-slate-300 rounded-lg"
                    />
                    <span className="text-[10px] text-slate-400">Días laborables</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Eficiencia Real (%)
                    </label>
                    <input
                      type="number"
                      min="50"
                      max="100"
                      required
                      value={capacity.efficiency_percent}
                      onChange={(e) => setCapacity({ ...capacity, efficiency_percent: Number(e.target.value) || 80 })}
                      className="w-full text-sm font-bold p-2 border border-slate-300 rounded-lg"
                    />
                    <span className="text-[10px] text-slate-400">Descuenta tiempos muertos</span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500">Horas brutas: <b>{capacity.workers * capacity.daily_hours * capacity.monthly_days} hs</b></span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500">Horas efectivas facturables: <b className="text-amber-800">{productiveMonthlyHours} hs</b></span>
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingCapacity}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSavingCapacity ? 'Guardando...' : 'Actualizar Capacidad'}
                  </button>
                </div>
              </form>
            </div>

          </div>

          {/* 4. DISTRIBUCIÓN PORCENTUAL DE COSTOS INDIRECTOS */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Composición del Costo Indirecto Mensual ({formatCurrency(totalMonthlyOverhead, currency)})
              </h3>
              <button
                type="button"
                onClick={() => setActiveSection('assets')}
                className="text-xs font-bold text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                Ir a Activos del Taller (USD)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {Object.entries(CATEGORY_META).map(([key, meta]) => {
                const amount = byCategory[key] || 0;
                const pct = totalMonthlyOverhead > 0 ? Math.round((amount / totalMonthlyOverhead) * 1000) / 10 : 0;
                const Icon = meta.icon;

                return (
                  <div 
                    key={key} 
                    onClick={() => setSelectedCategory(selectedCategory === key ? 'all' : key)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      selectedCategory === key 
                        ? 'ring-2 ring-amber-500 border-amber-500 bg-amber-50/50 dark:bg-amber-950/20' 
                        : 'border-slate-200 hover:border-slate-300 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Icon className="w-4 h-4 text-slate-500" />
                      <span className="text-xs font-black text-slate-700">{pct}%</span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-800 truncate" title={meta.label}>
                      {meta.label}
                    </div>
                    <div className="text-xs font-extrabold text-amber-700 mt-1">
                      {formatCurrency(amount, currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. TABLA DE DETALLE DE COSTOS INDIRECTOS & AMORTIZACIONES */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            
            {/* Cabecera de la Tabla y Filtros */}
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Detalle de Costos Indirectos & Amortizaciones
                </h3>
                <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  {filteredItems.length} registros
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                >
                  <option value="all">Todas las Categorías</option>
                  {Object.entries(CATEGORY_META).map(([k, m]) => (
                    <option key={k} value={k}>{m.label}</option>
                  ))}
                </select>

                <button
                  onClick={() => handleOpenCreate(selectedCategory !== 'all' ? selectedCategory : 'alquiler')}
                  className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Nuevo Concepto
                </button>
              </div>
            </div>

            {/* Tabla */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Concepto / Activo</th>
                    <th className="py-3 px-4">Categoría</th>
                    <th className="py-3 px-4">Detalle / Período</th>
                    <th className="py-3 px-4 text-right">Valor Compra</th>
                    <th className="py-3 px-4 text-right">Costo Mensual</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-8 text-center text-slate-400 italic">
                        No hay conceptos cargados en esta categoría.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map(item => {
                      const meta = CATEGORY_META[item.category] || CATEGORY_META.otros;
                      const Icon = meta.icon;
                      const isAmortization = item.category === 'amortizaciones';
                      const isUsdAsset = isAmortization && item.currency_mode === 'USD' && Number(item.purchase_value_usd) > 0;
                      const months = item.amortization_months || (item.useful_years ? Math.round(item.useful_years * 12) : 0);

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-800">{item.name}</div>
                            {item.notes && (
                              <div className="text-[11px] text-slate-400 truncate max-w-xs">{item.notes}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.color}`}>
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {isAmortization ? (
                              <span>
                                <b>{months} meses</b> ({(months / 12).toFixed(months % 12 === 0 ? 0 : 1)} años)
                                {isUsdAsset && ` · ${formatUsd(item.monthly_amortization_usd)}/m`}
                              </span>
                            ) : (
                              <span className="text-slate-400">Gasto mensual operativo</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                            {isAmortization ? (
                              isUsdAsset
                                ? formatUsd(item.purchase_value_usd)
                                : (item.purchase_value > 0 ? formatCurrency(item.purchase_value, currency) : '-')
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-black text-sm text-slate-900 whitespace-nowrap">
                            {formatCurrency(item.monthly_cost, currency)}
                            <span className="text-[10px] text-slate-400 font-normal"> / mes</span>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleOpenEdit(item)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-amber-50 cursor-pointer transition-colors"
                                title={isAmortization ? 'Editar activo en USD' : 'Editar concepto'}
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteItem(item.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title="Eliminar concepto"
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
                <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                  <tr>
                    <td colSpan="4" className="py-3 px-4 text-slate-700 uppercase tracking-wider text-right">
                      Total Costo Indirecto de la Selección:
                    </td>
                    <td className="py-3 px-4 text-right text-base text-amber-700 font-black whitespace-nowrap">
                      {formatCurrency(filteredItems.reduce((acc, i) => acc + (Number(i.monthly_cost) || 0), 0), currency)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: NUEVO / EDITAR ACTIVO DEL TALLER EN DÓLARES (USD)
         ===================================================================== */}
      {isAssetModalOpen && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-600" />
                {editingAsset ? 'Editar Activo del Taller (USD)' : 'Nuevo Activo del Taller (USD)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAssetModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAsset} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del Activo / Maquinaria
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Escuadradora 3200mm, Pegadora de cantos, Router CNC, Compresor..."
                  value={assetForm.name}
                  onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Valor de Compra (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">US$</span>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      placeholder="4500"
                      value={assetForm.purchase_value_usd}
                      onChange={(e) => setAssetForm({ ...assetForm, purchase_value_usd: e.target.value })}
                      className="w-full pl-10 pr-3 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Período de Amortización
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={assetForm.period_value}
                      onChange={(e) => setAssetForm({ ...assetForm, period_value: e.target.value })}
                      className="w-24 text-sm p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-black text-center"
                    />
                    <select
                      value={assetForm.period_unit}
                      onChange={(e) => setAssetForm({ ...assetForm, period_unit: e.target.value })}
                      className="flex-1 text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                    >
                      <option value="years">Años ({Math.round((Number(assetForm.period_value) || 0) * 12)} m)</option>
                      <option value="months">Meses</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Valor Final / Residual al fin de la amortización (USD)
                  </label>
                  <div className="flex items-center gap-1">
                    {[0, 10, 20, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const base = Number(assetForm.purchase_value_usd) || 0;
                          setAssetForm({ ...assetForm, salvage_value_usd: String(Math.round((base * pct) / 100)) });
                        }}
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={`Estimar valor final al ${pct}% del valor de compra`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">US$</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={assetForm.salvage_value_usd}
                    onChange={(e) => setAssetForm({ ...assetForm, salvage_value_usd: e.target.value })}
                    className="w-full pl-10 pr-3 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              {/* Tarjeta de Cálculo Automático en Vivo */}
              <div className="bg-emerald-50 dark:bg-emerald-950/40 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Monto amortizable ({previewMonths} cuotas):</span>
                  <span className="font-mono font-bold">{formatUsd(previewDepreciableUsd)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Amortización mensual en USD:</span>
                  <span className="font-mono text-base font-black text-amber-700 dark:text-amber-300">
                    {formatUsd(previewMonthlyUsd)} / mes
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-emerald-200/80 dark:border-emerald-800">
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Cuota mensual en {currency} (a {formatCurrency(usdExchangeRate, currency)}/USD):
                  </span>
                  <span className="text-lg font-black text-emerald-800 dark:text-emerald-300">
                    {formatCurrency(previewMonthlyArs, currency)} / mes
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Observaciones / Notas (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Marca, modelo, año de compra, estado..."
                  value={assetForm.notes}
                  onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAssetModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  {editingAsset ? 'Actualizar Activo' : 'Guardar Activo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: NUEVO / EDITAR GASTO OPERATIVO INDIRECTO
         ===================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Factory className="w-5 h-5 text-amber-600" />
                {editingItem ? 'Editar Costo Indirecto' : 'Nuevo Costo Indirecto Mensual'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoría</label>
                <select
                  value={formData.category}
                  onChange={(e) => {
                    if (e.target.value === 'amortizaciones') {
                      setIsModalOpen(false);
                      handleOpenCreateAsset();
                    } else {
                      setFormData({ ...formData, category: e.target.value });
                    }
                  }}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  {Object.entries(CATEGORY_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {k === 'amortizaciones' ? `${m.label} (Ir a Activos USD →)` : m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del Concepto
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Alquiler galpón, Fuerza motriz, Afilado de discos..."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Costo Mensual Estimado ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  placeholder="0"
                  value={formData.monthly_cost}
                  onChange={(e) => setFormData({ ...formData, monthly_cost: e.target.value })}
                  className="w-full text-base font-black p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Observaciones / Notas</label>
                <input
                  type="text"
                  placeholder="Ej: Incluye afilador y recambio de correas..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  {editingItem ? 'Actualizar Concepto' : 'Guardar Concepto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
