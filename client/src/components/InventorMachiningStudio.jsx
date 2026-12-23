import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Box,
  Upload,
  Wrench,
  Ruler,
  BookOpen,
  Printer,
  Download,
  Scissors,
  FolderPlus,
  ShoppingCart,
  RotateCw,
  Loader2,
  Sliders,
  CheckCircle2,
  Sparkles,
  FileCode2,
  Layers,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import InventorViewer3D from './InventorViewer3D';
import MachiningBlueprintSvg, {
  HOLE_STYLE,
  getPieceActiveFaces,
  formatHoleCotas,
  formatGrooveCotas,
} from './MachiningBlueprintSvg';
import PrintMachiningPlansModal from './PrintMachiningPlansModal';
import InventorTutorialTab from './InventorTutorialTab';
import {
  PIECE_ROLES,
  getRoleInfo,
  importStepOrIgesFile,
  importGlbOrGltfFile,
  importInventorJsonFile,
  createDemoAssembly,
  normalizeAndOrientPieces,
} from '../utils/inventorCadEngine';
import {
  DEFAULT_WORKSHOP_RULES,
  JOINT_TYPES,
  calculateHardwareAndMachinings,
} from '../utils/hardwareMachiningEngine';
import {
  generatePieceDxf,
  generateAssemblyDxf,
  downloadTextFile,
} from '../utils/dxfExporter';
import { formatCurrency } from '../utils/formatters';
import { notify, confirmAction } from '../utils/feedback';
import { api } from '../services/api';

const RULES_STORAGE_KEY = 'tk_inventor_workshop_rules_v1';

const UNIT_SCALES = [
  { id: 'mm', label: 'mm', scale: 1 },
  { id: 'cm', label: 'cm → mm', scale: 10 },
  { id: 'm', label: 'm → mm', scale: 1000 },
  { id: 'in', label: 'pulg → mm', scale: 25.4 },
];

export default function InventorMachiningStudio({
  materials = [],
  settings = {},
  darkMode = false,
  onOptimizeCutlist,
  onRefresh,
}) {
  const currency = settings?.currency_symbol || '$';
  const fileInputRef = useRef(null);

  // Sub-pestaña activa
  const [subTab, setSubTab] = useState('3d'); // '3d' | 'hardware' | 'plans' | 'tutorial'

  // Estado del modelo importado
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [rawAssembly, setRawAssembly] = useState(null); // { title, sourceFormat, detectedUnit, defaultUnitScale, rawPieces }
  const [furnitureTitle, setFurnitureTitle] = useState('');

  // Orientación y escala del modelo 3D
  const [upAxis, setUpAxis] = useState('Y'); // 'Y' | 'Z'
  const [rotateY, setRotateY] = useState(0); // 0 | 90 | 180 | 270
  const [unitId, setUnitId] = useState('mm');

  // Overrides manuales del usuario (rol, nombre, material, tipo de codo de bisagra) por piece.id
  const [pieceOverrides, setPieceOverrides] = useState({});
  // Overrides manuales por joint.id
  const [jointOverrides, setJointOverrides] = useState({});

  // Selección actual
  const [selectedPieceId, setSelectedPieceId] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('pieces'); // 'pieces' | 'joints'

  // Planos 2D
  const [blueprintFace, setBlueprintFace] = useState('active'); // 'active' | 'both' | 'cara_a' | 'cara_b'
  const [showDimensions, setShowDimensions] = useState(true);
  const [dimensionMode, setDimensionMode] = useState('chain'); // 'chain' | 'edge'
  const [pieceSearch, setPieceSearch] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Acciones asíncronas de integración con Taller Katmandú
  const [savingCatalog, setSavingCatalog] = useState(false);
  const [sendingPurchases, setSendingPurchases] = useState(false);

  // Reglas del taller persistidas en localStorage
  const [rules, setRules] = useState(() => {
    try {
      const saved = localStorage.getItem(RULES_STORAGE_KEY);
      if (saved) return { ...DEFAULT_WORKSHOP_RULES, ...JSON.parse(saved) };
    } catch {
      // ignorar errores de storage
    }
    return { ...DEFAULT_WORKSHOP_RULES };
  });

  useEffect(() => {
    try {
      localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
    } catch {
      // ignorar
    }
  }, [rules]);

  // Normalizar y orientar piezas + aplicar overrides del usuario
  const pieces = useMemo(() => {
    if (!rawAssembly || !rawAssembly.rawPieces?.length) return [];
    const scaleObj = UNIT_SCALES.find(u => u.id === unitId) || UNIT_SCALES[0];
    const base = normalizeAndOrientPieces(rawAssembly.rawPieces, {
      upAxis,
      rotateY,
      unitScale: scaleObj.scale,
    });
    return base.map(p => {
      const ov = pieceOverrides[p.id];
      if (!ov) return p;
      return {
        ...p,
        ...ov,
        roleLocked: ov.role ? true : p.roleLocked,
      };
    });
  }, [rawAssembly, upAxis, rotateY, unitId, pieceOverrides]);

  // Calcular uniones, herrajes, costos, mecanizados y despiece
  const analysis = useMemo(() => {
    if (!pieces.length) {
      return {
        joints: [],
        hardwareList: [],
        totalHardwareCost: 0,
        machiningsByPiece: {},
        markers3D: [],
        cutlist: [],
        stats: { pieceCount: 0, jointCount: 0, totalHoles: 0, totalGrooves: 0, totalHardwareItems: 0 },
      };
    }
    return calculateHardwareAndMachinings(pieces, rules, jointOverrides, materials);
  }, [pieces, rules, jointOverrides, materials]);

  // Dimensiones globales del mueble
  const assemblyBounds = useMemo(() => {
    if (!pieces.length) return null;
    const maxX = Math.max(...pieces.map(p => p.bounds.max.x));
    const maxY = Math.max(...pieces.map(p => p.bounds.max.y));
    const maxZ = Math.max(...pieces.map(p => p.bounds.max.z));
    return {
      width: Math.round(maxX),
      height: Math.round(maxY),
      depth: Math.round(maxZ),
    };
  }, [pieces]);

  // Mantener una pieza seleccionada válida
  useEffect(() => {
    if (!pieces.length) {
      setSelectedPieceId(null);
      return;
    }
    if (!selectedPieceId || !pieces.some(p => p.id === selectedPieceId)) {
      setSelectedPieceId(pieces[0].id);
    }
  }, [pieces, selectedPieceId]);

  const selectedPiece = useMemo(
    () => pieces.find(p => p.id === selectedPieceId) || pieces[0] || null,
    [pieces, selectedPieceId]
  );

  // Cargar un ensamblaje nuevo
  const applyLoadedAssembly = (loaded) => {
    setRawAssembly(loaded);
    setFurnitureTitle(loaded.title || 'Mueble Inventor');
    setUpAxis('Y');
    setRotateY(0);
    setUnitId(loaded.detectedUnit === 'm' ? 'm' : loaded.detectedUnit === 'cm' ? 'cm' : 'mm');
    setPieceOverrides({});
    setJointOverrides({});
    setImportError('');
    setSubTab('3d');
  };

  // Manejar carga de archivo (.STEP, .STP, .IGES, .IGS, .GLB, .GLTF, .JSON)
  const handleFileSelected = async (file) => {
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    setImporting(true);
    setImportError('');

    try {
      let loaded;
      if (ext === 'step' || ext === 'stp' || ext === 'iges' || ext === 'igs') {
        loaded = await importStepOrIgesFile(file);
      } else if (ext === 'glb' || ext === 'gltf') {
        loaded = await importGlbOrGltfFile(file);
      } else if (ext === 'json') {
        loaded = await importInventorJsonFile(file);
      } else if (ext === 'iam' || ext === 'ipt') {
        throw new Error(
          'Los archivos nativos .iam / .ipt de Inventor son propietarios. Exportalo desde Inventor como .STEP (Archivo → Exportar → Formato CAD → STEP) o usá la regla iLogic de la pestaña Tutorial.'
        );
      } else {
        throw new Error('Formato no soportado. Subí un archivo .STEP / .STP, .IGES / .IGS, .GLB / .GLTF (Fabivo / SketchUp) o .JSON (iLogic).');
      }

      applyLoadedAssembly(loaded);
      notify(`Modelo "${loaded.title}" importado con ${loaded.rawPieces.length} piezas`, 'success');
    } catch (err) {
      const msg = err?.message || 'Error al importar el archivo CAD';
      setImportError(msg);
      notify(msg, 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadDemo = (presetId = 'bajomesada') => {
    const demo = createDemoAssembly(presetId);
    applyLoadedAssembly(demo);
    notify(`Mueble de ejemplo "${demo.title}" cargado`, 'success');
  };

  const updatePieceOverride = (pieceId, patch) => {
    setPieceOverrides(prev => ({
      ...prev,
      [pieceId]: { ...prev[pieceId], ...patch },
    }));
  };

  const updateRule = (key, value) => {
    setRules(prev => ({ ...prev, [key]: value }));
  };

  // Enviar al Optimizador de Corte de Taller Katmandú
  const handleSendToCutOptimizer = () => {
    if (!analysis.cutlist.length) return;
    if (onOptimizeCutlist) {
      onOptimizeCutlist(furnitureTitle || 'Mueble Inventor', analysis.cutlist);
    }
  };

  // Guardar mueble completo (despiece + herrajes) en el Catálogo de Productos
  const handleSaveToCatalog = async () => {
    if (!pieces.length || savingCatalog) return;
    const confirmed = await confirmAction(
      `¿Guardar "${furnitureTitle}" en el Catálogo de Productos con sus ${analysis.cutlist.length} piezas y ${analysis.hardwareList.length} tipos de herrajes?`,
      { title: 'Guardar en Catálogo', confirmLabel: 'Guardar en Catálogo' }
    );
    if (!confirmed) return;

    setSavingCatalog(true);
    try {
      const dimsText = assemblyBounds
        ? `Ancho ${assemblyBounds.width} × Alto ${assemblyBounds.height} × Prof ${assemblyBounds.depth} mm`
        : '';

      const fittings = analysis.hardwareList.map(h => ({
        name: `${h.name} (${h.spec})`,
        qty: h.qty,
        unit_cost: h.unitCost || 0,
      }));

      await api.createProduct({
        name: furnitureTitle || 'Mueble Importado Inventor',
        category: 'A Medida / CAD',
        description: `Importado desde ${rawAssembly?.sourceFormat || 'Autodesk Inventor'} • ${analysis.stats.totalHoles} perforaciones y ${analysis.stats.totalGrooves} ranuras calculadas.`,
        dimensions: dimsText,
        estimated_hours: Math.max(4, Math.round(pieces.length * 0.6)),
        base_cost: Math.round(analysis.totalHardwareCost),
        sale_price: 0,
        cutlist: analysis.cutlist,
        fittings,
      });

      notify('Mueble guardado en el Catálogo con despiece y herrajes', 'success');
      if (onRefresh) await onRefresh();
    } catch (err) {
      notify(err.message || 'Error al guardar en el Catálogo', 'error');
    } finally {
      setSavingCatalog(false);
    }
  };

  // Enviar lista de herrajes al Programador de Compras
  const handleSendHardwareToPurchases = async () => {
    if (!analysis.hardwareList.length || sendingPurchases) return;
    const confirmed = await confirmAction(
      `¿Cargar los ${analysis.hardwareList.length} ítems de herrajes de "${furnitureTitle}" en Programar Compras?`,
      { title: 'Enviar a Programar Compras', confirmLabel: 'Cargar en Compras' }
    );
    if (!confirmed) return;

    setSendingPurchases(true);
    try {
      for (const h of analysis.hardwareList) {
        await api.createPurchase({
          item_name: h.matchedMaterial ? h.matchedMaterial.name : h.name,
          category: h.key === 'tapacanto_est' ? 'tapacantos' : 'herrajes',
          quantity: h.qty,
          unit: h.unit,
          estimated_unit_cost: h.unitCost || 0,
          estimated_total_cost: h.subtotal || 0,
          supplier: '',
          status: 'pendiente',
          priority: 'media',
          notes: `Mueble CAD: ${furnitureTitle} • ${h.spec}`,
        });
      }
      notify('Herrajes agregados a Programar Compras con éxito', 'success');
      if (onRefresh) await onRefresh();
    } catch (err) {
      notify(err.message || 'Error al cargar herrajes en compras', 'error');
    } finally {
      setSendingPurchases(false);
    }
  };

  const handleDownloadPieceDxf = (piece) => {
    if (!piece) return;
    const dxf = generatePieceDxf(piece, analysis.machiningsByPiece[piece.id]);
    const safeName = `${piece.code}_${piece.name}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadTextFile(`${safeName}.dxf`, dxf, 'application/dxf');
    notify(`DXF descargado: ${safeName}.dxf`, 'success');
  };

  const handleDownloadAllDxf = () => {
    if (!pieces.length) return;
    const dxf = generateAssemblyDxf(pieces, analysis.machiningsByPiece);
    const safeName = (furnitureTitle || 'mueble_mecanizados').replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadTextFile(`${safeName}_completo.dxf`, dxf, 'application/dxf');
    notify(`DXF completo descargado (${pieces.length} piezas)`, 'success');
  };

  const filteredPieces = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    if (!q) return pieces;
    return pieces.filter(p =>
      `${p.code} ${p.name} ${getRoleInfo(p.role).label}`.toLowerCase().includes(q)
    );
  }, [pieces, pieceSearch]);

  const sheetMaterials = useMemo(
    () => materials.filter(m => m.category === 'placas' || m.unit === 'placa'),
    [materials]
  );

  return (
    <div className="space-y-5">
      {/* Input oculto de archivos CAD / 3D */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".step,.stp,.iges,.igs,.glb,.gltf,.json,.iam,.ipt"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {/* Cabecera del Módulo */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#8c4416] to-[#6d4023] text-white flex items-center justify-center shadow-md shrink-0">
              <Box className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Inventor 3D, Herrajes & Mecanizados
                </h1>
                {rawAssembly && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                    {rawAssembly.sourceFormat}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Importá muebles 3D desde Autodesk Inventor, Fabivo o SketchUp (<code>.STEP</code> / <code>.GLB</code> / <code>.GLTF</code> / <code>.JSON iLogic</code>), calculá herrajes y generá planos acotados y DXF.
              </p>
            </div>
          </div>

          {/* Botones de acción principales */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="px-3.5 py-2 rounded-xl bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {importing ? 'Procesando 3D...' : 'Importar STEP / GLB / JSON'}
            </button>

            {pieces.length > 0 && (
              <>
                <button
                  onClick={() => setIsPrintModalOpen(true)}
                  className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  Planos PDF
                </button>
                <button
                  onClick={handleSendToCutOptimizer}
                  className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title="Abrir optimizador 2D de cortes con estas placas"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Optimizar Cortes
                </button>
                <button
                  onClick={handleSaveToCatalog}
                  disabled={savingCatalog}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#8c4416]" />
                  {savingCatalog ? 'Guardando...' : 'Guardar en Catálogo'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-pestañas del módulo */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: '3d', label: '1. Visor 3D & Piezas', icon: Box, badge: pieces.length || null },
              { id: 'hardware', label: '2. Herrajes & Reglas', icon: Wrench, badge: analysis.hardwareList.length || null },
              { id: 'plans', label: '3. Planos de Mecanizado', icon: Ruler, badge: analysis.stats.totalHoles || null },
              { id: 'tutorial', label: 'Tutorial & Guía', icon: BookOpen, badge: null },
            ].map(tab => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSubTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#3a4537] text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#f2b578]' : ''}`} />
                  <span>{tab.label}</span>
                  {tab.badge !== null && (
                    <span className={`text-[10px] font-mono font-black px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Resumen rápido cuando hay mueble cargado */}
          {assemblyBounds && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                <b>{assemblyBounds.width}</b> × <b>{assemblyBounds.height}</b> × <b>{assemblyBounds.depth}</b> mm
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span><b>{analysis.stats.jointCount}</b> uniones</span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span><b>{analysis.stats.totalHoles}</b> perf. / <b>{analysis.stats.totalGrooves}</b> ranuras</span>
            </div>
          )}
        </div>
      </div>

      {/* Mensaje de error si falló una importación */}
      {importError && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <b>No se pudo importar el archivo:</b> {importError}
          </div>
          <button
            onClick={() => setSubTab('tutorial')}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            Ver cómo exportar
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: TUTORIAL & GUÍA                                          */}
      {/* =================================================================== */}
      {subTab === 'tutorial' && (
        <InventorTutorialTab onLoadDemo={handleLoadDemo} />
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 1: VISOR 3D & PIEZAS                                        */}
      {/* =================================================================== */}
      {subTab === '3d' && (
        <>
          {pieces.length === 0 ? (
            /* Estado inicial / Dropzone */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-8 sm:p-12 text-center space-y-6"
              onDragOver={(e) => { e.preventDefault(); }}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer?.files?.[0];
                if (dropped) handleFileSelected(dropped);
              }}
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-[#8c4416] dark:text-amber-400 flex items-center justify-center">
                {importing ? <Loader2 className="w-8 h-8 animate-spin" /> : <Upload className="w-8 h-8" />}
              </div>
              <div className="max-w-xl mx-auto space-y-2">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Arrastrá acá tu mueble 3D (Inventor, Fabivo, SketchUp)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Acepta archivos <b>.STEP / .STP</b>, <b>.IGES / .IGS</b>, <b>.GLB / .GLTF</b> o <b>.JSON</b> generados con la regla iLogic. La app analiza el 3D localmente, clasifica puertas, cajones, estantes y casco, calcula los herrajes y dibuja los planos acotados de mecanizado.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="px-5 py-2.5 rounded-xl bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Seleccionar Archivo STEP / GLB / JSON
                </button>
                <button
                  onClick={() => handleLoadDemo('bajomesada')}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Probar Ejemplo: Bajo Mesada (Puertas + Cajones)
                </button>
                <button
                  onClick={() => handleLoadDemo('placard')}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  <Layers className="w-4 h-4 text-sky-600" />
                  Probar Ejemplo: Placard 2 Puertas
                </button>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setSubTab('tutorial')}
                  className="text-xs font-bold text-[#8c4416] dark:text-amber-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  ¿Primera vez? Abrí el Tutorial paso a paso (incluye regla iLogic para Inventor)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Barra de Nombre, Orientación y Unidades del Modelo */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <span className="text-[11px] font-bold uppercase text-slate-400">Proyecto:</span>
                  <input
                    type="text"
                    value={furnitureTitle}
                    onChange={(e) => setFurnitureTitle(e.target.value)}
                    className="flex-1 max-w-sm px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {/* Eje vertical */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                    <span className="text-[10px] font-bold text-slate-500 px-1.5">Arriba:</span>
                    {['Y', 'Z'].map(ax => (
                      <button
                        key={ax}
                        onClick={() => setUpAxis(ax)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                          upAxis === ax ? 'bg-[#3a4537] text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Eje {ax}
                      </button>
                    ))}
                  </div>

                  {/* Rotar frente */}
                  <button
                    onClick={() => setRotateY(prev => (prev + 90) % 360)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Rotar el mueble 90° para alinear el frente"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotar Frente ({rotateY}°)
                  </button>

                  {/* Unidades */}
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
                    title="Escala de unidades del archivo importado"
                  >
                    {UNIT_SCALES.map(u => (
                      <option key={u.id} value={u.id}>Unidades: {u.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Layout 2 columnas: Visor 3D + Inspector de Piezas y Uniones */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 xl:col-span-8">
                  <InventorViewer3D
                    pieces={pieces}
                    markers3D={analysis.markers3D}
                    selectedPieceId={selectedPiece?.id}
                    onSelectPiece={(id) => {
                      setSelectedPieceId(id);
                      setInspectorTab('pieces');
                    }}
                    darkMode={darkMode}
                  />
                </div>

                {/* Panel Inspector derecho */}
                <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3">
                  {/* Editor rápido de la pieza seleccionada */}
                  {selectedPiece && (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-[#8c4416]/40 p-4 space-y-3 shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: getRoleInfo(selectedPiece.role).color }}
                          />
                          <span className="font-mono text-xs font-black text-[#8c4416] dark:text-amber-400">
                            {selectedPiece.code}
                          </span>
                          <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {selectedPiece.name}
                          </span>
                        </div>
                        <button
                          onClick={() => setSubTab('plans')}
                          className="text-[11px] font-bold text-[#8c4416] dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Ver plano →
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-950/60 p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                        <div>
                          <div className="text-slate-400 text-[10px]">Largo</div>
                          <div className="font-mono font-black text-slate-800 dark:text-slate-100">{selectedPiece.length} mm</div>
                        </div>
                        <div>
                          <div className="text-slate-400 text-[10px]">Ancho</div>
                          <div className="font-mono font-black text-slate-800 dark:text-slate-100">{selectedPiece.width} mm</div>
                        </div>
                        <div>
                          <div className="text-slate-400 text-[10px]">Espesor</div>
                          <div className="font-mono font-black text-slate-800 dark:text-slate-100">{selectedPiece.thickness} mm</div>
                        </div>
                      </div>

                      {/* Selector de Rol de Pieza (Puerta / Cajón / Estante / Lateral / etc.) */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Rol de esta pieza (define herrajes y mecanizados)
                        </label>
                        <select
                          value={selectedPiece.role}
                          onChange={(e) => updatePieceOverride(selectedPiece.id, { role: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                        >
                          {PIECE_ROLES.map(r => (
                            <option key={r.id} value={r.id}>{r.label}</option>
                          ))}
                        </select>
                      </div>

                      {/* Si es puerta batiente, permitir ajustar tipo de codo de bisagra */}
                      {(selectedPiece.role === 'puerta_izq' || selectedPiece.role === 'puerta_der') && (
                        <div className="space-y-1">
                          <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Tipo de Bisagra (Codo)
                          </label>
                          <select
                            value={selectedPiece.hingeOverlayOverride || ''}
                            onChange={(e) => updatePieceOverride(selectedPiece.id, { hingeOverlayOverride: e.target.value || null })}
                            className="w-full px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer"
                          >
                            <option value="">Automático (según apoyo 3D)</option>
                            <option value="recta">Recta / Total (cubre lateral)</option>
                            <option value="acodada">Acodada / Codo 9 (comparte divisor)</option>
                            <option value="interior">Súper Acodada / Interior (embutida)</option>
                          </select>
                        </div>
                      )}

                      {/* Material de la placa */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Material / Placa
                        </label>
                        <input
                          type="text"
                          list="tk-sheet-materials"
                          value={selectedPiece.material || ''}
                          onChange={(e) => updatePieceOverride(selectedPiece.id, { material: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                        />
                        <datalist id="tk-sheet-materials">
                          {sheetMaterials.map(m => (
                            <option key={m.id} value={m.name} />
                          ))}
                        </datalist>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span>
                          Detectado por: <b>{selectedPiece.roleLocked ? 'manual' : selectedPiece.detectedBy}</b>
                        </span>
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {(analysis.machiningsByPiece[selectedPiece.id]?.holes.length || 0)} perf. / {(analysis.machiningsByPiece[selectedPiece.id]?.grooves.length || 0)} ran.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Listado con pestañas: Piezas / Uniones */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex-1 flex flex-col overflow-hidden shadow-xs">
                    <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <button
                        onClick={() => setInspectorTab('pieces')}
                        className={`py-2.5 text-xs font-bold cursor-pointer border-b-2 transition-colors ${
                          inspectorTab === 'pieces'
                            ? 'border-[#8c4416] text-[#8c4416] dark:text-amber-400 bg-white dark:bg-slate-900'
                            : 'border-transparent text-slate-500'
                        }`}
                      >
                        Piezas ({pieces.length})
                      </button>
                      <button
                        onClick={() => setInspectorTab('joints')}
                        className={`py-2.5 text-xs font-bold cursor-pointer border-b-2 transition-colors ${
                          inspectorTab === 'joints'
                            ? 'border-[#8c4416] text-[#8c4416] dark:text-amber-400 bg-white dark:bg-slate-900'
                            : 'border-transparent text-slate-500'
                        }`}
                      >
                        Uniones ({analysis.joints.length})
                      </button>
                    </div>

                    <div className="overflow-y-auto max-h-[290px] divide-y divide-slate-100 dark:divide-slate-800">
                      {inspectorTab === 'pieces' ? (
                        pieces.map(p => {
                          const role = getRoleInfo(p.role);
                          const isSel = p.id === selectedPiece?.id;
                          return (
                            <button
                              key={p.id}
                              onClick={() => setSelectedPieceId(p.id)}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-amber-50 dark:bg-amber-950/40'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: role.color }} />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                    <span className="font-mono text-[10px] text-slate-400 mr-1">{p.code}</span>
                                    {p.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                    {role.short} • {p.length}×{p.width}×{p.thickness} mm
                                  </div>
                                </div>
                              </div>
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                {(analysis.machiningsByPiece[p.id]?.holes.length || 0)} op
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        analysis.joints.length === 0 ? (
                          <div className="p-4 text-xs text-slate-500 text-center">
                            No se detectaron uniones estructurales. Probá aumentar la tolerancia de contacto en <b>Herrajes & Reglas</b>.
                          </div>
                        ) : (
                          analysis.joints.map(j => (
                            <div key={j.id} className="p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {j.edgePieceName} → {j.facePieceName}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500 shrink-0">{j.length} mm</span>
                              </div>
                              <select
                                value={j.jointType}
                                onChange={(e) => setJointOverrides(prev => ({ ...prev, [j.id]: e.target.value }))}
                                className="w-full px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {JOINT_TYPES.map(jt => (
                                  <option key={jt.id} value={jt.id}>{jt.label}</option>
                                ))}
                              </select>
                            </div>
                          ))
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: HERRAJES CALCULADOS & REGLAS DEL TALLER                  */}
      {/* =================================================================== */}
      {subTab === 'hardware' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Lista de Herrajes Calculados */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
                <div>
                  <h2 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#8c4416]" />
                    Cómputo Automático de Herrajes ({analysis.hardwareList.length} rubros)
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Cruzado automáticamente con los precios cargados en <b>Insumos & Config</b>.
                  </p>
                </div>

                {analysis.hardwareList.length > 0 && (
                  <button
                    onClick={handleSendHardwareToPurchases}
                    disabled={sendingPurchases}
                    className="px-3.5 py-2 rounded-xl bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    {sendingPurchases ? 'Cargando...' : 'Cargar en Compras'}
                  </button>
                )}
              </div>

              {pieces.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 space-y-3">
                  <p>Todavía no cargaste ningún mueble 3D.</p>
                  <button
                    onClick={() => handleLoadDemo('bajomesada')}
                    className="px-4 py-2 rounded-xl bg-[#8c4416] text-white font-bold cursor-pointer"
                  >
                    Cargar mueble de ejemplo
                  </button>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase text-[10px]">
                        <tr>
                          <th className="py-2.5 px-4">Herraje / Insumo</th>
                          <th className="py-2.5 px-3">Detalle Técnico</th>
                          <th className="py-2.5 px-3 text-center">Cant.</th>
                          <th className="py-2.5 px-3 text-right">Precio Unit.</th>
                          <th className="py-2.5 px-4 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {analysis.hardwareList.map(h => (
                          <tr key={h.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-4">
                              <div className="font-bold text-slate-900 dark:text-white">{h.name}</div>
                              {h.matchedMaterial ? (
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                                  <CheckCircle2 className="w-3 h-3" /> Vinculado: {h.matchedMaterial.name}
                                </div>
                              ) : (
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  Sin precio en Insumos (cargalo para valorizar)
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{h.spec}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className="font-mono font-black text-sm text-[#8c4416] dark:text-amber-400">
                                {h.qty}
                              </span>
                              <span className="text-[10px] text-slate-500 ml-1">{h.unit}</span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                              {h.unitCost > 0 ? formatCurrency(h.unitCost, currency) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                              {h.subtotal > 0 ? formatCurrency(h.subtotal, currency) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      Costo estimado en Herrajes y Tapacanto:
                    </span>
                    <span className="text-lg font-black text-[#8c4416] dark:text-amber-400 font-mono">
                      {formatCurrency(analysis.totalHardwareCost, currency)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Panel de Reglas Configurables del Taller */}
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#8c4416]" />
                  Reglas del Taller
                </h3>
                <button
                  onClick={() => {
                    setRules({ ...DEFAULT_WORKSHOP_RULES });
                    notify('Reglas restablecidas a valores estándar', 'info');
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-[#8c4416] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Estándar
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Unión estructural predeterminada
                  </label>
                  <select
                    value={rules.structuralJoint}
                    onChange={(e) => updateRule('structuralJoint', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    {JOINT_TYPES.filter(j => j.id !== 'ninguno').map(jt => (
                      <option key={jt.id} value={jt.id}>{jt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Retiro borde (mm)
                    </label>
                    <input
                      type="number"
                      min={25}
                      max={100}
                      value={rules.edgeInset}
                      onChange={(e) => updateRule('edgeInset', Number(e.target.value) || 50)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Paso máx. (mm)
                    </label>
                    <input
                      type="number"
                      min={120}
                      max={500}
                      value={rules.maxSpanBetweenFasteners}
                      onChange={(e) => updateRule('maxSpanBetweenFasteners', Number(e.target.value) || 280)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Correderas cajón
                    </label>
                    <select
                      value={rules.drawerSlideType}
                      onChange={(e) => updateRule('drawerSlideType', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      <option value="telescopica">Telescópica H45</option>
                      <option value="oculta">Oculta Extr. Total</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Fijación de Fondo
                    </label>
                    <select
                      value={rules.backPanelMethod}
                      onChange={(e) => updateRule('backPanelMethod', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      <option value="ranurado">Ranurado (canal)</option>
                      <option value="clavado">Clavado / Atornillado</option>
                    </select>
                  </div>
                </div>

                {rules.backPanelMethod === 'ranurado' && (
                  <div className="grid grid-cols-2 gap-2.5 bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-200/60 dark:border-indigo-900/60">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-800 dark:text-indigo-300 mb-1">
                        Ancho ranura (mm)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={10}
                        step={0.5}
                        value={rules.backGrooveWidth}
                        onChange={(e) => updateRule('backGrooveWidth', Number(e.target.value) || 4)}
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-800 dark:text-indigo-300 mb-1">
                        Prof. ranura (mm)
                      </label>
                      <input
                        type="number"
                        min={4}
                        max={12}
                        value={rules.backGrooveDepth}
                        onChange={(e) => updateRule('backGrooveDepth', Number(e.target.value) || 8)}
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-mono font-bold"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Agujeros Sist. 32
                    </label>
                    <select
                      value={rules.shelfPinHolesPerPos}
                      onChange={(e) => updateRule('shelfPinHolesPerPos', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      <option value={1}>1 (solo altura exacta)</option>
                      <option value={3}>3 (±32 mm regulable)</option>
                      <option value={5}>5 (±64 mm regulable)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Tolerancia 3D (mm)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.5}
                      value={rules.contactTolerance}
                      onChange={(e) => updateRule('contactTolerance', Number(e.target.value) || 3)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Checkboxes */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rules.hingeSoftClose)}
                      onChange={(e) => updateRule('hingeSoftClose', e.target.checked)}
                      className="accent-[#8c4416]"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Bisagras con cierre suave</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rules.drawerSlideSoftClose)}
                      onChange={(e) => updateRule('drawerSlideSoftClose', e.target.checked)}
                      className="accent-[#8c4416]"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Correderas con cierre suave</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rules.includeHandles)}
                      onChange={(e) => updateRule('includeHandles', e.target.checked)}
                      className="accent-[#8c4416]"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Incluir tiradores/manijas en puertas y cajones</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rules.includeLegs)}
                      onChange={(e) => updateRule('includeLegs', e.target.checked)}
                      className="accent-[#8c4416]"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Incluir patas / regatones niveladores</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: PLANOS DE MECANIZADO 2D & EXPORTACIÓN DXF                */}
      {/* =================================================================== */}
      {subTab === 'plans' && (
        pieces.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500 space-y-3">
            <p>Importá un archivo <code>.STEP</code> / <code>.GLB</code> / <code>.JSON</code> o cargá un mueble de ejemplo para generar los planos de mecanizado.</p>
            <button
              onClick={() => handleLoadDemo('bajomesada')}
              className="px-4 py-2 rounded-xl bg-[#8c4416] text-white font-bold cursor-pointer"
            >
              Cargar mueble de ejemplo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Sidebar selector de piezas */}
            <div className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col shadow-xs">
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
                <div className="text-xs font-black text-slate-800 dark:text-white">
                  Piezas del Mueble ({pieces.length})
                </div>
                <input
                  type="text"
                  placeholder="Buscar pieza..."
                  value={pieceSearch}
                  onChange={(e) => setPieceSearch(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="overflow-y-auto max-h-[620px] divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPieces.map(p => {
                  const m = analysis.machiningsByPiece[p.id];
                  const ops = (m?.holes.length || 0) + (m?.grooves.length || 0);
                  const isSel = p.id === selectedPiece?.id;
                  const role = getRoleInfo(p.role);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPieceId(p.id)}
                      className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSel ? 'bg-amber-50 dark:bg-amber-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: role.color }} />
                          <span className="font-mono text-[10px] font-black text-[#8c4416] dark:text-amber-400">{p.code}</span>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{p.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                          {p.length} × {p.width} × {p.thickness} mm
                        </div>
                      </div>
                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        ops > 0
                          ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}>
                        {ops}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Plano técnico 2D + Tabla de Coordenadas */}
            {selectedPiece && (
              <div className="lg:col-span-8 xl:col-span-9 space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs">
                  {/* Controles del plano */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'active', label: 'Caras activas' },
                        { id: 'both', label: 'Cara A + B' },
                        { id: 'cara_a', label: 'Solo Cara A' },
                        { id: 'cara_b', label: 'Solo Cara B' },
                      ].map(opt => (
                        <button
                          key={opt.id}
                          onClick={() => setBlueprintFace(opt.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            blueprintFace === opt.id
                              ? 'bg-[#3a4537] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}

                      <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 ml-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showDimensions}
                          onChange={(e) => setShowDimensions(e.target.checked)}
                          className="accent-[#8c4416]"
                        />
                        Mostrar cotas
                      </label>

                      {showDimensions && (
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg ml-1">
                          {[
                            { id: 'chain', label: 'En cadena' },
                            { id: 'edge', label: 'Desde borde' },
                          ].map(m => (
                            <button
                              key={m.id}
                              onClick={() => setDimensionMode(m.id)}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                                dimensionMode === m.id
                                  ? 'bg-[#8c4416] text-white'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                              title={m.id === 'chain' ? 'Cotas parciales entre borde y centros' : 'Cotas acumuladas desde el borde de referencia'}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleDownloadPieceDxf(selectedPiece)}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        DXF Pieza
                      </button>
                      <button
                        onClick={handleDownloadAllDxf}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        DXF Completo
                      </button>
                      <button
                        onClick={() => setIsPrintModalOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Imprimir Legajo PDF
                      </button>
                    </div>
                  </div>

                  {/* Planos SVG (siempre a ancho completo para máxima legibilidad de cotas) */}
                  {(() => {
                    const m = analysis.machiningsByPiece[selectedPiece.id];
                    const { activeFaces } = getPieceActiveFaces(m);
                    const facesToRender =
                      blueprintFace === 'active'
                        ? activeFaces
                        : blueprintFace === 'both'
                          ? ['cara_a', 'cara_b']
                          : [blueprintFace];

                    return (
                      <div className="grid grid-cols-1 gap-4">
                        {facesToRender.map(faceKey => (
                          <MachiningBlueprintSvg
                            key={`${selectedPiece.id}-${faceKey}`}
                            piece={selectedPiece}
                            machining={m}
                            face={faceKey}
                            showDimensions={showDimensions}
                            dimensionMode={dimensionMode}
                          />
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Tabla exacta de cotas de la pieza seleccionada */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Tabla de Cotas de Mecanizado — {selectedPiece.code} ({selectedPiece.name})
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Distancias en mm a centros desde bordes
                    </span>
                  </div>

                  {(() => {
                    const m = analysis.machiningsByPiece[selectedPiece.id] || { holes: [], grooves: [] };
                    if (m.holes.length === 0 && m.grooves.length === 0) {
                      return (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Esta pieza no lleva perforaciones ni ranuras con las reglas actuales (corte recto estándar).
                        </div>
                      );
                    }
                    return (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase text-[10px]">
                            <tr>
                              <th className="py-2 px-3">Cara / Canto</th>
                              <th className="py-2 px-3">Operación</th>
                              <th className="py-2 px-3">Cota Largo</th>
                              <th className="py-2 px-3">Cota Ancho</th>
                              <th className="py-2 px-3 text-right">Ø / Ancho</th>
                              <th className="py-2 px-3 text-right">Prof. (mm)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                            {m.holes.map(h => {
                              const cotas = formatHoleCotas(h, selectedPiece);
                              const st = HOLE_STYLE[h.type] || { stroke: '#334155', fill: '#e2e8f0' };
                              return (
                                <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                  <td className="py-2 px-3 font-sans font-bold uppercase text-[11px] text-[#8c4416] dark:text-amber-400 whitespace-nowrap">
                                    {h.face.replace('_', ' ')}
                                  </td>
                                  <td className="py-2 px-3 font-sans text-slate-800 dark:text-slate-100">
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0 inline-block"
                                        style={{ backgroundColor: st.fill, border: `1.5px solid ${st.stroke}` }}
                                      />
                                      {h.label}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-200 font-semibold">{cotas.cotaLargo}</td>
                                  <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-200 font-semibold">{cotas.cotaAncho}</td>
                                  <td className="py-2 px-3 text-right">Ø{h.diameter}</td>
                                  <td className="py-2 px-3 text-right">{h.depth}</td>
                                </tr>
                              );
                            })}
                            {m.grooves.map(g => {
                              const cotas = formatGrooveCotas(g, selectedPiece);
                              return (
                                <tr key={g.id} className="bg-indigo-50/50 dark:bg-indigo-950/30">
                                  <td className="py-2 px-3 font-sans font-bold uppercase text-[11px] text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                                    {g.face.replace('_', ' ')}
                                  </td>
                                  <td className="py-2 px-3 font-sans text-slate-800 dark:text-slate-100">
                                    <span className="inline-flex items-center gap-2">
                                      <span className="w-2.5 h-2 rounded-[2px] shrink-0 inline-block bg-indigo-100 border border-indigo-600" />
                                      {g.label}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-200 font-semibold">{cotas.cotaLargo}</td>
                                  <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-200 font-semibold">{cotas.cotaAncho}</td>
                                  <td className="py-2 px-3 text-right">{g.width} mm</td>
                                  <td className="py-2 px-3 text-right">{g.depth}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Modal Imprimible A4 de Planos de Mecanizado */}
      {isPrintModalOpen && (
        <PrintMachiningPlansModal
          title={furnitureTitle}
          pieces={pieces}
          hardwareList={analysis.hardwareList}
          machiningsByPiece={analysis.machiningsByPiece}
          settings={settings}
          initialDimensionMode={dimensionMode}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}
    </div>
  );
}
