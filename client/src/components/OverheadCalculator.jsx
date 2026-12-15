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
  HelpCircle, 
  FileSpreadsheet, 
  Printer, 
  ArrowRight,
  Layers,
  ChevronRight
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { api } from '../services/api';

const CATEGORY_META = {
  alquiler: { label: 'Alquiler & Inmueble', icon: Building2, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800' },
  servicios: { label: 'Servicios Públicos', icon: Zap, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' },
  amortizaciones: { label: 'Amortización de Máquinas', icon: Wrench, color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800' },
  insumos_indirectos: { label: 'Insumos Varios & Taller', icon: Package, color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' },
  mantenimiento: { label: 'Mantenimiento Mecánico', icon: Factory, color: 'text-orange-500 bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800' },
  otros: { label: 'Honorarios & Otros Fijos', icon: ShieldCheck, color: 'text-slate-500 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700' },
};

export default function OverheadCalculator({ settings, onRefreshSettings }) {
  const currency = settings?.currency_symbol || '$';

  const [loading, setLoading] = useState(true);
  const [overheadData, setOverheadData] = useState({ items: [], summary: {} });
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [syncStatus, setSyncStatus] = useState(null);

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

  // Modal Crear / Editar Ítem
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    category: 'alquiler',
    name: '',
    monthly_cost: '',
    purchase_value: '',
    useful_years: 5,
    salvage_value: '',
    notes: ''
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.getOverhead();
      setOverheadData(res);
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Guardar Parámetros de Capacidad
  const handleSaveCapacity = async (e) => {
    e.preventDefault();
    try {
      setIsSavingCapacity(true);
      await api.updateOverheadCapacity(capacity);
      await loadData();
      if (onRefreshSettings) onRefreshSettings();
      setSyncStatus('¡Parámetros de capacidad y tasa horaria recalculados con éxito!');
      setTimeout(() => setSyncStatus(null), 4000);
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
      setSyncStatus(`✓ Sincronizado: Carga Fabril de ${formatCurrency(res.hourlyOverheadRate, currency)}/hora aplicada al Cotizador de Presupuestos.`);
      setTimeout(() => setSyncStatus(null), 5000);
    } catch (err) {
      alert('Error al sincronizar: ' + err.message);
    }
  };

  // Abrir Modal Crear
  const handleOpenCreate = (cat = 'alquiler') => {
    setEditingItem(null);
    setFormData({
      category: cat,
      name: '',
      monthly_cost: '',
      purchase_value: '',
      useful_years: 5,
      salvage_value: '',
      notes: ''
    });
    setIsModalOpen(true);
  };

  // Abrir Modal Editar
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormData({
      category: item.category,
      name: item.name,
      monthly_cost: String(item.monthly_cost),
      purchase_value: item.purchase_value ? String(item.purchase_value) : '',
      useful_years: item.useful_years || 5,
      salvage_value: item.salvage_value ? String(item.salvage_value) : '',
      notes: item.notes || ''
    });
    setIsModalOpen(true);
  };

  // Guardar Ítem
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

  // Eliminar Ítem
  const handleDeleteItem = async (id) => {
    if (window.confirm('¿Seguro que deseas eliminar este costo indirecto?')) {
      try {
        await api.deleteOverheadItem(id);
        await loadData();
        if (onRefreshSettings) onRefreshSettings();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  const { items = [], summary = {} } = overheadData;
  const totalMonthlyOverhead = summary.totalMonthlyOverhead || 0;
  const productiveMonthlyHours = summary.productiveMonthlyHours || 1;
  const hourlyOverheadRate = summary.hourlyOverheadRate || 0;
  const overheadPercentOnLabor = summary.overheadPercentOnLabor || 0;
  const byCategory = summary.byCategory || {};

  // Filtrado de lista
  const filteredItems = items.filter(i => selectedCategory === 'all' || i.category === selectedCategory);

  // Cálculo simulado para un mueble específico
  const simulatedProjectOverhead = Math.round(Number(simulatorHours || 0) * hourlyOverheadRate);

  return (
    <div className="space-y-6">
      
      {/* 1. ENCABEZADO EXPLICATIVO INDUSTRIAL / CARPINTERÍA */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-6 rounded-2xl text-white shadow-lg border border-amber-800/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-2 border border-amber-500/30">
              <Factory className="w-3.5 h-3.5" /> Costos Indirectos de Fabricación (CIF) & Carga Fabril
            </div>
            <h1 className="text-2xl font-black tracking-tight">
              Estructura de Costos Indirectos & Carga Fabril
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Calcula con precisión matemática cuánto te cuesta tener el taller abierto por hora (alquiler, fuerza motriz, amortización de escuadradora y máquinas, afilados y consumibles). Permite traducir los gastos fijos a una <b>tasa horaria de carga fabril</b> para absorberlos en cada mueble sin perder dinero.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSyncEstimator}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all duration-150"
              title="Aplica la tasa horaria de carga fabril calculada al cotizador de presupuestos"
            >
              <RefreshCw className="w-4 h-4" />
              Sincronizar con Cotizador
            </button>
            <button
              onClick={() => window.print()}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs px-3.5 py-2 rounded-xl border border-slate-700 flex items-center gap-1.5 cursor-pointer no-print transition-colors"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
          </div>
        </div>

        {syncStatus && (
          <div className="mt-4 p-3 bg-emerald-900/60 border border-emerald-500/50 rounded-xl text-emerald-200 text-xs flex items-center gap-2 animate-pulse">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{syncStatus}</span>
          </div>
        )}
      </div>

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
            Alquiler, servicios, amortizaciones e insumos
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

        {/* Horas Productivas Mensuales */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
            <span>Horas Productivas Taller</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {productiveMonthlyHours} <span className="text-xs font-normal text-slate-500">hs / mes</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            {capacity.workers} operario(s) • {capacity.efficiency_percent}% eficiencia
          </p>
        </div>

        {/* % Carga Fabril s/ Mano de Obra */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 uppercase font-semibold">
            <span>% Carga Fabril s/ MO</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {overheadPercentOnLabor}%
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            Relación de costos indirectos sobre costo de mano de obra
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
              <Factory className="w-4 h-4 text-blue-600" />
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
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Horas brutas de taller: <b>{capacity.workers * capacity.daily_hours * capacity.monthly_days} hs</b></span>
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
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
          Composición del Costo Indirecto Mensual ({formatCurrency(totalMonthlyOverhead, currency)})
        </h3>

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

          <div className="flex items-center gap-2">
            {/* Filtro por Categoría */}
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
                <th className="py-3 px-4">Concepto / Máquina</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Detalle / Vida Útil</th>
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
                      <td className="py-3 px-4 text-slate-600">
                        {isAmortization ? (
                          <span>Vida útil: <b>{item.useful_years} años</b> ({item.useful_years * 12} cuotas)</span>
                        ) : (
                          <span className="text-slate-400">Gasto mensual operativo</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                        {isAmortization && item.purchase_value > 0 ? (
                          formatCurrency(item.purchase_value, currency)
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
                            title="Editar concepto"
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
                <td className="py-3 px-4 text-right text-base text-amber-700 font-black">
                  {formatCurrency(filteredItems.reduce((acc, i) => acc + (Number(i.monthly_cost) || 0), 0), currency)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 6. MODAL CREAR / EDITAR ÍTEM DE COSTO INDIRECTO */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Factory className="w-5 h-5 text-amber-600" />
                {editingItem ? 'Editar Costo Indirecto' : 'Nuevo Costo Indirecto / Amortización'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {Object.entries(CATEGORY_META).map(([k, m]) => (
                    <option key={k} value={k}>{m.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del Concepto o Máquina
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Alquiler galpón, Escuadradora 3200mm, Fuerza motriz..."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg font-medium"
                />
              </div>

              {formData.category === 'amortizaciones' ? (
                <div className="bg-indigo-50/60 p-3.5 rounded-xl border border-indigo-100 space-y-3">
                  <div className="text-[11px] font-bold text-indigo-900">
                    Cálculo Automático de Amortización Mensual
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Valor de Compra / Reposición ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="0"
                        value={formData.purchase_value}
                        onChange={(e) => setFormData({ ...formData, purchase_value: e.target.value })}
                        className="w-full text-xs p-2 border border-slate-300 rounded-lg font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Vida Útil (Años)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        required
                        value={formData.useful_years}
                        onChange={(e) => setFormData({ ...formData, useful_years: Number(e.target.value) || 5 })}
                        className="w-full text-xs p-2 border border-slate-300 rounded-lg text-center font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Valor Residual al descarte ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Opcional (ej: 20%)"
                        value={formData.salvage_value}
                        onChange={(e) => setFormData({ ...formData, salvage_value: e.target.value })}
                        className="w-full text-xs p-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>

                    <div className="flex flex-col justify-end">
                      <div className="text-[11px] text-indigo-700 font-semibold">
                        Cuota mensual calculada:
                      </div>
                      <div className="text-base font-black text-indigo-950">
                        {formData.purchase_value && formData.useful_years ? (
                          formatCurrency(
                            Math.round((Number(formData.purchase_value) - (Number(formData.salvage_value) || 0)) / (Number(formData.useful_years) * 12)),
                            currency
                          ) + ' / mes'
                        ) : '$ 0 / mes'}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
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
                    className="w-full text-base font-black p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones / Notas</label>
                <input
                  type="text"
                  placeholder="Ej: Incluye afilador y recambio de correas..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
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
