import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Package, 
  Plus, 
  Trash2, 
  Edit, 
  Download, 
  Upload, 
  Save, 
  Building2, 
  Hammer, 
  ShieldCheck, 
  DollarSign,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Database,
  Cloud,
  RefreshCw,
  HardDrive,
  Sparkles,
  HelpCircle,
  AlertCircle
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { api } from '../services/api';
import { generateMaterialCode, normalizeSku, SKU_GUIDE_MATERIALS } from '../utils/skuGenerator';

export default function MaterialsSettings({ 
  materials, 
  settings, 
  onRefresh 
}) {
  const currency = settings?.currency_symbol || '$';
  const [activeTab, setActiveTab] = useState('materials'); // 'materials' | 'workshop' | 'backup'
  const [searchMaterial, setSearchMaterial] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Modal / Edición de Material
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [showSkuGuide, setShowSkuGuide] = useState(false);
  const [materialForm, setMaterialForm] = useState({
    code: '',
    name: '',
    category: 'placas',
    unit: 'placa',
    unit_cost: 0,
    supplier: '',
    dimensions: '',
    stock_quantity: 0,
    min_stock: 0,
    notes: ''
  });

  // Configuración de Taller
  const [workshopForm, setWorkshopForm] = useState({
    business_name: settings?.business_name || 'Taller Katmandú',
    tagline: settings?.tagline || 'Carpintería Artesanal & Muebles a Medida',
    phone: settings?.phone || '',
    email: settings?.email || '',
    address: settings?.address || '',
    currency_symbol: settings?.currency_symbol || '$',
    hourly_workshop_rate: settings?.hourly_workshop_rate !== undefined ? String(settings.hourly_workshop_rate) : '8500',
    hourly_install_rate: settings?.hourly_install_rate !== undefined ? String(settings.hourly_install_rate) : '11000',
    fixed_monthly_costs: settings?.fixed_monthly_costs !== undefined ? String(settings.fixed_monthly_costs) : '480000',
    default_markup_percent: settings?.default_markup_percent !== undefined ? String(settings.default_markup_percent) : '45',
    waste_percent_sheets: settings?.waste_percent_sheets !== undefined ? String(settings.waste_percent_sheets) : '12',
    quote_terms: settings?.quote_terms || ''
  });

  // Sincronizar workshopForm cuando cambian las configuraciones del taller
  useEffect(() => {
    if (settings && Object.keys(settings).length > 0) {
      setWorkshopForm(prev => ({
        ...prev,
        business_name: settings.business_name || prev.business_name,
        tagline: settings.tagline || prev.tagline,
        phone: settings.phone !== undefined ? settings.phone : prev.phone,
        email: settings.email !== undefined ? settings.email : prev.email,
        address: settings.address !== undefined ? settings.address : prev.address,
        currency_symbol: settings.currency_symbol || prev.currency_symbol,
        hourly_workshop_rate: settings.hourly_workshop_rate !== undefined && settings.hourly_workshop_rate !== '' 
          ? String(settings.hourly_workshop_rate) 
          : prev.hourly_workshop_rate,
        hourly_install_rate: settings.hourly_install_rate !== undefined && settings.hourly_install_rate !== '' 
          ? String(settings.hourly_install_rate) 
          : prev.hourly_install_rate,
        fixed_monthly_costs: settings.fixed_monthly_costs !== undefined ? String(settings.fixed_monthly_costs) : prev.fixed_monthly_costs,
        default_markup_percent: settings.default_markup_percent !== undefined ? String(settings.default_markup_percent) : prev.default_markup_percent,
        waste_percent_sheets: settings.waste_percent_sheets !== undefined ? String(settings.waste_percent_sheets) : prev.waste_percent_sheets,
        quote_terms: settings.quote_terms !== undefined ? settings.quote_terms : prev.quote_terms
      }));
    }
  }, [settings]);

  const [savingSettings, setSavingSettings] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [dbInfo, setDbInfo] = useState(null);
  const [loadingDbInfo, setLoadingDbInfo] = useState(false);
  const [backupsState, setBackupsState] = useState({ enabled: true, schedule: 'Todos los días a las 00:00 hs', retentionDays: 30, backups: [] });
  const [runningSnapshot, setRunningSnapshot] = useState(false);

  const loadDbInfo = async () => {
    try {
      setLoadingDbInfo(true);
      const [info, bkList] = await Promise.all([
        api.getDbInfo(),
        api.listBackups()
      ]);
      setDbInfo(info);
      setBackupsState(bkList);
    } catch (err) {
      console.error('Error al cargar info de DB:', err);
    } finally {
      setLoadingDbInfo(false);
    }
  };

  const handleRunBackupNow = async () => {
    try {
      setRunningSnapshot(true);
      await api.runBackupNow();
      await loadDbInfo();
    } catch (err) {
      alert('Error al crear snapshot: ' + err.message);
    } finally {
      setRunningSnapshot(false);
    }
  };

  const handleRestoreSavedBackup = async (filename) => {
    if (!window.confirm(`¿Deseas restaurar la base de datos desde "${filename}"? Esta acción sobrescribirá los datos actuales.`)) {
      return;
    }
    try {
      await api.restoreSavedBackup(filename);
      alert('¡Base de datos restaurada con éxito!');
      window.location.reload();
    } catch (err) {
      alert('Error al restaurar backup: ' + err.message);
    }
  };

  const handleDeleteSavedBackup = async (filename) => {
    if (!window.confirm(`¿Eliminar el backup guardado "${filename}"?`)) return;
    try {
      await api.deleteSavedBackup(filename);
      await loadDbInfo();
    } catch (err) {
      alert('Error al eliminar backup: ' + err.message);
    }
  };

  useEffect(() => {
    if (activeTab === 'backup') {
      loadDbInfo();
    }
  }, [activeTab]);

  // Filtrar materiales
  const filteredMaterials = materials.filter(m => {
    const matchesCat = selectedCategory === 'all' || m.category === selectedCategory;
    const matchesSearch = 
      (m.name || '').toLowerCase().includes(searchMaterial.toLowerCase()) ||
      (m.code || '').toLowerCase().includes(searchMaterial.toLowerCase()) ||
      (m.supplier || '').toLowerCase().includes(searchMaterial.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const getOtherMaterialCodes = (excludeId = null) =>
    (materials || [])
      .filter(m => !excludeId || m.id !== excludeId)
      .map(m => m.code)
      .filter(Boolean);

  const normalizedCurrentCode = normalizeSku(materialForm.code || '');
  const duplicateMaterial = normalizedCurrentCode
    ? (materials || []).find(
        m => (!editingMaterial || m.id !== editingMaterial.id) && normalizeSku(m.code || '') === normalizedCurrentCode
      )
    : null;

  const updateMaterialFieldWithAutoSku = (patch) => {
    setMaterialForm(prev => {
      const next = { ...prev, ...patch };
      if (!editingMaterial && !codeManuallyEdited) {
        next.code = generateMaterialCode(
          { category: next.category, name: next.name, dimensions: next.dimensions },
          getOtherMaterialCodes(null)
        );
      }
      return next;
    });
  };

  const handleAutoGenerateMaterialCode = () => {
    const suggested = generateMaterialCode(
      { category: materialForm.category, name: materialForm.name, dimensions: materialForm.dimensions },
      getOtherMaterialCodes(editingMaterial?.id || null)
    );
    setMaterialForm(prev => ({ ...prev, code: suggested }));
    setCodeManuallyEdited(false);
  };

  // Abrir modal crear material
  const handleOpenCreateMaterial = () => {
    setEditingMaterial(null);
    setCodeManuallyEdited(false);
    setShowSkuGuide(false);
    const defaultDims = '2750 x 1830 x 18 mm';
    setMaterialForm({
      code: generateMaterialCode({ category: 'placas', name: '', dimensions: defaultDims }, getOtherMaterialCodes(null)),
      name: '',
      category: 'placas',
      unit: 'placa',
      unit_cost: 0,
      supplier: '',
      dimensions: defaultDims,
      stock_quantity: 0,
      min_stock: 0,
      notes: ''
    });
    setIsMaterialModalOpen(true);
  };

  // Abrir modal editar material
  const handleOpenEditMaterial = (m) => {
    setEditingMaterial(m);
    setCodeManuallyEdited(true);
    setShowSkuGuide(false);
    setMaterialForm({
      code: m.code || '',
      name: m.name || '',
      category: m.category || 'placas',
      unit: m.unit || 'placa',
      unit_cost: m.unit_cost || 0,
      supplier: m.supplier || '',
      dimensions: m.dimensions || '',
      stock_quantity: m.stock_quantity || 0,
      min_stock: m.min_stock || 0,
      notes: m.notes || ''
    });
    setIsMaterialModalOpen(true);
  };

  // Guardar material
  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    if (duplicateMaterial) {
      alert(`El código "${normalizedCurrentCode}" ya está usado por "${duplicateMaterial.name}". Elegí otro código o tocá Autogenerar.`);
      return;
    }
    try {
      const payload = {
        ...materialForm,
        code: normalizeSku(materialForm.code || '')
      };
      if (editingMaterial) {
        await api.updateMaterial(editingMaterial.id, payload);
        alert('Material actualizado correctamente');
      } else {
        await api.createMaterial(payload);
        alert('Material agregado correctamente');
      }
      setIsMaterialModalOpen(false);
      onRefresh();
    } catch (err) {
      alert('Error al guardar material: ' + err.message);
    }
  };

  // Eliminar material
  const handleDeleteMaterial = async (id) => {
    if (window.confirm('¿Seguro que deseas eliminar este insumo?')) {
      try {
        await api.deleteMaterial(id);
        onRefresh();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  // Guardar configuración del taller
  const handleSaveWorkshopSettings = async (e) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      await api.updateSettings(workshopForm);
      if (onRefresh) await onRefresh();
      setSaveSuccessMsg('✓ Configuración del taller guardada con éxito. Las tarifas de mano de obra se actualizaron automáticamente en el Cotizador.');
      setTimeout(() => setSaveSuccessMsg(''), 6000);
    } catch (err) {
      alert('Error al guardar configuración: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // Descargar Backup JSON
  const handleDownloadBackup = () => {
    window.location.href = api.getBackupUrl();
  };

  // Descargar archivo SQLite directo (.db)
  const handleDownloadSqlite = () => {
    window.location.href = api.getSqliteDownloadUrl();
  };

  // Restaurar Backup
  const handleRestoreBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target.result);
        if (!json.data) throw new Error('El archivo no parece ser un respaldo válido de Taller Katmandú');
        if (window.confirm('¿Deseas restaurar este respaldo? Esta acción sobrescribirá los datos actuales.')) {
          await api.restoreBackup(json.data);
          alert('¡Respaldo restaurado con éxito!');
          window.location.reload();
        }
      } catch (err) {
        alert('Error al restaurar: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      
      {/* Selector de Sub-Pestaña */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto whitespace-nowrap -mx-1 px-1">
        <button
          onClick={() => setActiveTab('materials')}
          className={`pb-3 px-4 text-xs font-bold transition-all cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeTab === 'materials'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-4 h-4" />
          Precios de Insumos & Placas ({materials.length})
        </button>
        <button
          onClick={() => setActiveTab('workshop')}
          className={`pb-3 px-4 text-xs font-bold transition-all cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeTab === 'workshop'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Settings className="w-4 h-4" />
          Configuración del Taller & Costos Fijos
        </button>
        <button
          onClick={() => setActiveTab('backup')}
          className={`pb-3 px-4 text-xs font-bold transition-all cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeTab === 'backup'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          Base de Datos Online & Backup
        </button>
      </div>

      {/* PESTAÑA 1: MATERIALES E INSUMOS */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          
          {/* Tarjeta informativa de tarifas de mano de obra */}
          <div className="bg-amber-50 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200 dark:border-amber-850 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold text-amber-900 dark:text-amber-300">
                  Tarifas Base de Mano de Obra para Presupuestos:
                </span>
                <span className="text-amber-800/90 dark:text-amber-400 ml-1.5 font-medium">
                  Taller: <b>{formatCurrency(Number(settings?.hourly_workshop_rate) || 8500, currency)}/h</b> | Colocación: <b>{formatCurrency(Number(settings?.hourly_install_rate) || 11000, currency)}/h</b>
                </span>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('workshop')}
              className="text-amber-700 dark:text-amber-400 hover:underline font-bold flex items-center gap-1 self-start sm:self-auto cursor-pointer"
            >
              <span>Editar tarifas en Configuración</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar placa, madera, herraje o proveedor..."
                  value={searchMaterial}
                  onChange={(e) => setSearchMaterial(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
              >
                <option value="all">Todas las Categorías</option>
                <option value="placas">Placas / Melaminas / MDF</option>
                <option value="maderas">Maderas Macizas</option>
                <option value="tapacantos">Tapacantos PVC</option>
                <option value="herrajes">Herrajes & Correderas</option>
                <option value="acabados">Acabados & Pinturas</option>
                <option value="consumibles">Consumibles (Colas, lijas)</option>
              </select>
            </div>

            <button
              onClick={handleOpenCreateMaterial}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo Insumo
            </button>
          </div>

          {/* Tabla de Materiales */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Nombre del Material</th>
                    <th className="py-3 px-4">Categoría</th>
                    <th className="py-3 px-4">Unidad</th>
                    <th className="py-3 px-4 text-center">Stock</th>
                    <th className="py-3 px-4 text-right">Costo de Compra</th>
                    <th className="py-3 px-4">Proveedor Habitual</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMaterials.map(m => {
                    const qty = Number(m.stock_quantity) || 0;
                    const minQty = Number(m.min_stock) || 0;
                    const isLowStock = minQty > 0 && qty <= minQty;
                    return (
                    <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">{m.code}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{m.name}</div>
                        {m.dimensions && <div className="text-[11px] text-slate-400">{m.dimensions}</div>}
                      </td>
                      <td className="py-3 px-4 capitalize">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-700">
                          {m.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">{m.unit}</td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isLowStock
                            ? 'bg-rose-50 text-rose-700 border border-rose-300'
                            : qty > 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500'
                        }`} title={minQty > 0 ? `Stock mínimo: ${minQty}` : 'Sin stock mínimo configurado'}>
                          {qty} {isLowStock ? '⚠️' : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-sm text-slate-900">
                        {formatCurrency(m.unit_cost, currency)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{m.supplier || '-'}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleOpenEditMaterial(m)}
                            className="p-1 text-slate-500 hover:text-amber-700 rounded cursor-pointer"
                            title="Editar"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteMaterial(m.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: CONFIGURACIÓN DEL TALLER Y COSTOS FIJOS */}
      {activeTab === 'workshop' && (
        <form onSubmit={handleSaveWorkshopSettings} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6 max-w-3xl">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900">Parámetros del Taller & Cotización</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Estos valores alimentan automáticamente la calculadora de cotizaciones y el cálculo del punto de equilibrio.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Taller / Emprendimiento</label>
              <input
                type="text"
                required
                value={workshopForm.business_name}
                onChange={(e) => setWorkshopForm({ ...workshopForm, business_name: e.target.value })}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg font-bold text-amber-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lema / Subtítulo</label>
              <input
                type="text"
                value={workshopForm.tagline}
                onChange={(e) => setWorkshopForm({ ...workshopForm, tagline: e.target.value })}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono / WhatsApp de Contacto</label>
              <input
                type="text"
                value={workshopForm.phone}
                onChange={(e) => setWorkshopForm({ ...workshopForm, phone: e.target.value })}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Dirección del Taller</label>
              <input
                type="text"
                value={workshopForm.address}
                onChange={(e) => setWorkshopForm({ ...workshopForm, address: e.target.value })}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Parámetros Económicos */}
          <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                Tarifas Horarias de Mano de Obra & Costos Fijos
              </h4>
              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                Alimentan el Cotizador de Presupuestos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Mano de Obra Taller ($/h)
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={workshopForm.hourly_workshop_rate}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, hourly_workshop_rate: e.target.value })}
                  className="w-full text-sm p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold text-amber-800 dark:text-amber-300"
                />
                <span className="text-[10px] text-slate-500 block mt-1">
                  Corte, mecanizado, tapacanto y armado en taller
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Mano de Obra Colocación ($/h)
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={workshopForm.hourly_install_rate}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, hourly_install_rate: e.target.value })}
                  className="w-full text-sm p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold text-amber-800 dark:text-amber-300"
                />
                <span className="text-[10px] text-slate-500 block mt-1">
                  Montaje, nivelación y ajuste en obra de cliente
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Costos Fijos Mensuales ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={workshopForm.fixed_monthly_costs}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, fixed_monthly_costs: e.target.value })}
                  className="w-full text-sm p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold text-rose-700 dark:text-rose-400"
                />
                <span className="text-[10px] text-slate-500 block mt-1">
                  Alquiler, luz trifásica, internet, amortizaciones
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Margen Comercial Sugerido (%)</label>
                <input
                  type="number"
                  min="0"
                  max="150"
                  value={workshopForm.default_markup_percent}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, default_markup_percent: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Desperdicio Estimado Placas (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={workshopForm.waste_percent_sheets}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, waste_percent_sheets: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Email del Taller (en Presupuestos)</label>
                <input
                  type="email"
                  placeholder="taller@correo.com"
                  value={workshopForm.email}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, email: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Símbolo de Moneda</label>
                <input
                  type="text"
                  maxLength="6"
                  value={workshopForm.currency_symbol}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, currency_symbol: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Condiciones Comerciales / Pie de Presupuestos</label>
                <textarea
                  rows="2"
                  placeholder="Ej: 50% de seña para congelar precio y reservar materiales. Saldo contra entrega..."
                  value={workshopForm.quote_terms}
                  onChange={(e) => setWorkshopForm({ ...workshopForm, quote_terms: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          {saveSuccessMsg && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Guardando...' : 'Guardar Configuración'}
            </button>
          </div>
        </form>
      )}

      {/* PESTAÑA 3: BASE DE DATOS ONLINE & BACKUP */}
      {activeTab === 'backup' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-6 max-w-3xl">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Database className="w-5 h-5 text-amber-600" />
                Administración de Base de Datos Online & Backups
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Todos tus pedidos, catálogo, despieces, planos, presupuestos y finanzas se administran centralizadamente desde esta base de datos.
              </p>
            </div>
            <button
              type="button"
              onClick={loadDbInfo}
              disabled={loadingDbInfo}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 self-start cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDbInfo ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>

          {/* Estado de la Base de Datos */}
          {dbInfo && (
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {dbInfo.isCloudVolume ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[11px] font-black">
                      <Cloud className="w-3.5 h-3.5" />
                      Online en Railway (Volumen Persistente)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[11px] font-black">
                      <HardDrive className="w-3.5 h-3.5" />
                      Almacenamiento Local ({dbInfo.environment})
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {dbInfo.storageDir} • {(dbInfo.dbSizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                  Archivos adjuntos: <b>{dbInfo.totalUploads || 0}</b> ({dbInfo.uploads?.blueprints || 0} planos)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                {[
                  { label: 'Pedidos', value: dbInfo.counts?.orders ?? 0 },
                  { label: 'Catálogo', value: dbInfo.counts?.products ?? 0 },
                  { label: 'Materiales', value: dbInfo.counts?.materials ?? 0 },
                  { label: 'Mov. de Caja', value: dbInfo.counts?.transactions ?? 0 },
                  { label: 'Presupuestos', value: dbInfo.counts?.quotes ?? 0 },
                  { label: 'Compras', value: dbInfo.counts?.purchases ?? 0 },
                  { label: 'Costos Indirectos', value: dbInfo.counts?.overhead_items ?? 0 },
                  { label: 'Ajustes', value: dbInfo.counts?.settings ?? 0 }
                ].map((item) => (
                  <div key={item.label} className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">{item.label}</div>
                    <div className="text-lg font-black text-slate-800 dark:text-slate-100">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Descargar Backup JSON Completo */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">Exportar Backup (.json)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Descarga las 8 tablas completas en formato JSON portable para resguardo o migración.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-400" />
                Descargar JSON
              </button>
            </div>

            {/* Restaurar Backup JSON */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">Restaurar Backup (.json)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Importá un respaldo JSON para actualizar o recuperar toda la base de datos online.
                </p>
              </div>
              <label className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer text-center">
                <Upload className="w-4 h-4" />
                Importar Respaldo
                <input
                  type="file"
                  accept=".json"
                  onChange={handleRestoreBackup}
                  className="hidden"
                />
              </label>
            </div>

            {/* Descargar SQLite directo */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">Base SQLite Directa (.db)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Descarga una copia exacta del archivo <code>taller_katmandu.db</code> alojado en la nube.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSqlite}
                className="w-full bg-emerald-700 hover:bg-emerald-600 text-white font-bold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Descargar .db
              </button>
            </div>
          </div>

          {/* BACKUP AUTOMÁTICO DIARIO A LAS 00:00 HS */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                    <Clock className="w-3 h-3" />
                    Programación Activa
                  </span>
                  <span className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                    Backup Automático Diario • 00:00 hs (Argentina)
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-1">
                  Cada noche a medianoche el servidor guarda una copia completa en el volumen persistente (<code>/data/backups</code>) y conserva automáticamente los últimos <b>{backupsState.retentionDays || 30} días</b>.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRunBackupNow}
                disabled={runningSnapshot}
                className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-xs cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {runningSnapshot ? 'Guardando...' : 'Guardar Snapshot Ahora'}
              </button>
            </div>

            {/* Historial de Backups Guardados */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Historial de Copias en la Nube ({backupsState.backups?.length || 0})
                </span>
                {backupsState.currentServerLocalTime && (
                  <span className="text-[10px] text-slate-500 font-mono">
                    Hora servidor: {backupsState.currentServerLocalTime} hs
                  </span>
                )}
              </div>

              {!backupsState.backups || backupsState.backups.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400 italic">
                  Todavía no hay snapshots guardados. El primero automático se generará hoy a las 00:00 hs (o podés tocar &quot;Guardar Snapshot Ahora&quot;).
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2.5 px-3">Archivo</th>
                        <th className="py-2.5 px-3 text-center">Tipo</th>
                        <th className="py-2.5 px-3 text-right">Tamaño</th>
                        <th className="py-2.5 px-3 text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {backupsState.backups.map((bk) => (
                        <tr key={bk.filename} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {bk.filename}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              bk.type === 'auto'
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                            }`}>
                              {bk.type === 'auto' ? 'Automático 00:00' : 'Manual'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500 whitespace-nowrap">
                            {(bk.sizeBytes / 1024).toFixed(1)} KB
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <a
                                href={api.getSavedBackupDownloadUrl(bk.filename)}
                                className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                                title="Descargar este backup"
                              >
                                <Download className="w-3 h-3" />
                                Bajar
                              </a>
                              <button
                                type="button"
                                onClick={() => handleRestoreSavedBackup(bk.filename)}
                                className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950 hover:bg-amber-200 text-amber-800 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Restaurar base de datos desde este backup"
                              >
                                <Upload className="w-3 h-3" />
                                Restaurar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedBackup(bk.filename)}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Eliminar backup"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR MATERIAL */}
      {isMaterialModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-100">
              {editingMaterial ? 'Editar Insumo de Carpintería' : 'Nuevo Insumo de Carpintería'}
            </h3>

            <form onSubmit={handleSaveMaterial} className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-bold text-slate-700">Código / SKU de Taller</label>
                  <button
                    type="button"
                    onClick={() => setShowSkuGuide(prev => !prev)}
                    className="text-[11px] font-semibold text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    {showSkuGuide ? 'Ocultar guía' : 'Guía de códigos'}
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Ej: PLA-MDF-FAP-JAD-18"
                    value={materialForm.code}
                    onChange={(e) => {
                      setCodeManuallyEdited(true);
                      setMaterialForm({ ...materialForm, code: e.target.value.toUpperCase() });
                    }}
                    className={`flex-1 min-w-0 text-xs p-2 border rounded-lg font-mono font-bold uppercase ${
                      duplicateMaterial
                        ? 'border-rose-400 bg-rose-50/60 text-rose-800'
                        : 'border-slate-300 bg-slate-50/70 text-slate-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleAutoGenerateMaterialCode}
                    className="px-2.5 py-2 text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    title="Generar código sugerido según categoría, nombre y dimensiones"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Autogenerar
                  </button>
                </div>
                {duplicateMaterial && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Código repetido con "{duplicateMaterial.name}".
                  </p>
                )}
                {showSkuGuide && (
                  <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
                    <div className="font-bold text-slate-800">Nomenclatura KMND por familia:</div>
                    <div className="space-y-1">
                      {SKU_GUIDE_MATERIALS.map(item => (
                        <div key={item.family} className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-bold text-slate-700 shrink-0">{item.family}:</span>
                          <span className="font-mono text-slate-600 truncate" title={item.format}>{item.example}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                      Tip: placas y tapacantos comparten las 3 letras de color (ej. <span className="font-mono font-bold">JAD</span>) para encontrarlos juntos.
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Insumo / Tablero</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Melamina MDF Faplac Jade 18mm"
                  value={materialForm.name}
                  onChange={(e) => updateMaterialFieldWithAutoSku({ name: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={materialForm.category}
                    onChange={(e) => updateMaterialFieldWithAutoSku({ category: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="placas">Placa / Melamina</option>
                    <option value="maderas">Madera Maciza</option>
                    <option value="tapacantos">Tapacanto PVC</option>
                    <option value="herrajes">Herrajes</option>
                    <option value="acabados">Acabados / Laca</option>
                    <option value="consumibles">Consumibles / Cola</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unidad de Medida</label>
                  <select
                    value={materialForm.unit}
                    onChange={(e) => setMaterialForm({ ...materialForm, unit: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="placa">Placa completa</option>
                    <option value="m2">Metro cuadrado (m2)</option>
                    <option value="metro">Metro lineal (m)</option>
                    <option value="par">Par</option>
                    <option value="unidad">Unidad (un)</option>
                    <option value="litro">Litro</option>
                    <option value="kg">Kilogramo (kg)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Costo de Compra ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={materialForm.unit_cost}
                    onChange={(e) => setMaterialForm({ ...materialForm, unit_cost: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Proveedor Habitual</label>
                  <input
                    type="text"
                    placeholder="Maderera o Distribuidora"
                    value={materialForm.supplier}
                    onChange={(e) => setMaterialForm({ ...materialForm, supplier: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dimensiones / Presentación</label>
                <input
                  type="text"
                  placeholder="Ej: 2750 x 1830 x 18 mm o Rollo de 50m"
                  value={materialForm.dimensions}
                  onChange={(e) => updateMaterialFieldWithAutoSku({ dimensions: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stock Actual en Taller</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={materialForm.stock_quantity}
                    onChange={(e) => setMaterialForm({ ...materialForm, stock_quantity: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stock Mínimo (Alerta)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={materialForm.min_stock}
                    onChange={(e) => setMaterialForm({ ...materialForm, min_stock: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  Guardar Insumo
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
