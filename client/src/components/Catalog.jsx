import React, { useState, useEffect } from 'react';
import { 
  Layers, 
  Plus, 
  Search, 
  FileText, 
  Upload, 
  Eye, 
  Download, 
  Trash2, 
  Edit, 
  Copy, 
  Hammer, 
  Ruler, 
  DollarSign, 
  Clock, 
  Check, 
  AlertCircle,
  FileSpreadsheet,
  Scissors,
  Sparkles,
  Factory,
  Calculator,
  Percent,
  TrendingUp,
  HelpCircle
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { api } from '../services/api';
import { generateProductCode, normalizeSku, SKU_GUIDE_PRODUCTS } from '../utils/skuGenerator';
import {
  isPieceExcludedFromCutPlan,
  getPieceMaterialType,
  getPieceExclusionLabel
} from '../utils/cutOptimizer';
import ImportCutlistModal from './ImportCutlistModal';

export default function Catalog({ 
  products, 
  onRefresh, 
  onCloneToOrder, 
  settings, 
  materials,
  onOptimizeCutlist
}) {
  const currency = settings?.currency_symbol || '$';
  const defaultMarkup = Number(settings?.default_markup_percent) || 45;
  const hourlyWorkshopRate = settings?.hourly_workshop_rate !== undefined && settings?.hourly_workshop_rate !== ''
    ? Number(settings.hourly_workshop_rate)
    : 8500;

  const [liveOverheadRate, setLiveOverheadRate] = useState(null);
  const hourlyOverheadRate = liveOverheadRate !== null
    ? liveOverheadRate
    : (Number(settings?.hourly_overhead_rate) || 0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  
  // Modals
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [uploadingBlueprint, setUploadingBlueprint] = useState(false);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [showSkuGuide, setShowSkuGuide] = useState(false);

  // Formulario de edición/creación
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    category: 'Cocinas',
    description: '',
    dimensions: '',
    estimated_hours: 10,
    materials_cost: 0,
    include_labor: false,
    markup_percent: defaultMarkup,
    base_cost: 0,
    sale_price: 0,
    images: [],
    blueprints: [],
    cutlist: [],
    fittings: []
  });

  // Mantener la tasa horaria de Carga Fabril siempre sincronizada con el módulo de Carga Fabril
  const refreshOverheadRate = async (syncOpenEditor = false) => {
    try {
      const ov = await api.getOverhead();
      if (ov?.summary && ov.summary.hourlyOverheadRate !== undefined) {
        const freshRate = Number(ov.summary.hourlyOverheadRate) || 0;
        setLiveOverheadRate(prev => {
          if (syncOpenEditor && prev !== null && prev !== freshRate) {
            setFormData(curr => {
              const h = Math.max(0, Number(curr.estimated_hours) || 0);
              const mat = Math.max(0, Number(curr.materials_cost) || 0);
              const oh = Math.round(h * freshRate);
              const lab = curr.include_labor ? Math.round(h * hourlyWorkshopRate) : 0;
              const total = mat + oh + lab;
              const mk = Math.max(0, Number(curr.markup_percent) || 0);
              return {
                ...curr,
                base_cost: total,
                sale_price: Math.round(total * (1 + mk / 100))
              };
            });
          }
          return freshRate;
        });
      }
    } catch {
      // Si falla, queda usando settings.hourly_overhead_rate
    }
  };

  useEffect(() => {
    refreshOverheadRate(false);
  }, [settings?.hourly_overhead_rate]);

  // Mantener sincronizado el producto abierto en el modal de detalle cuando se guarda un croquis o cambio
  useEffect(() => {
    if (!selectedProduct) return;
    const fresh = products.find(p => p.id === selectedProduct.id);
    if (fresh && fresh !== selectedProduct) {
      setSelectedProduct(fresh);
    }
  }, [products, selectedProduct]);

  const computeCostSnapshot = (hoursVal, matCostVal, includeLaborVal, markupVal, overheadRate = hourlyOverheadRate) => {
    const h = Math.max(0, Number(hoursVal) || 0);
    const mat = Math.max(0, Number(matCostVal) || 0);
    const oh = Math.round(h * overheadRate);
    const lab = includeLaborVal ? Math.round(h * hourlyWorkshopRate) : 0;
    const total = mat + oh + lab;
    const mk = Math.max(0, Number(markupVal) || 0);
    const suggested = Math.round(total * (1 + mk / 100));
    return { overhead: oh, labor: lab, totalCost: total, salePrice: suggested };
  };

  // Categorías únicas
  const categories = ['all', ...new Set(products.map(p => p.category).filter(Boolean))];

  const filteredProducts = products.filter(p => {
    const matchesSearch = 
      (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.code || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const getOtherProductCodes = (excludeId = null) =>
    (products || [])
      .filter(p => !excludeId || p.id !== excludeId)
      .map(p => p.code)
      .filter(Boolean);

  const normalizedProductCode = normalizeSku(formData.code || '');
  const duplicateProduct = normalizedProductCode
    ? (products || []).find(
        p => (!editingProduct || p.id !== editingProduct.id) && normalizeSku(p.code || '') === normalizedProductCode
      )
    : null;

  const updateProductFieldWithAutoSku = (patch) => {
    setFormData(prev => {
      const next = { ...prev, ...patch };
      if (!editingProduct && !codeManuallyEdited) {
        next.code = generateProductCode(
          { category: next.category, name: next.name },
          getOtherProductCodes(null)
        );
      }
      return next;
    });
  };

  const handleAutoGenerateProductCode = () => {
    const suggested = generateProductCode(
      { category: formData.category, name: formData.name },
      getOtherProductCodes(editingProduct?.id || null)
    );
    setFormData(prev => ({ ...prev, code: suggested }));
    setCodeManuallyEdited(false);
  };

  // Abrir modal de creación
  const handleOpenCreate = () => {
    refreshOverheadRate(true);
    setEditingProduct(null);
    setCodeManuallyEdited(false);
    setShowSkuGuide(false);
    const initialHours = 12;
    const initialMatCost = 0;
    const snap = computeCostSnapshot(initialHours, initialMatCost, false, defaultMarkup);
    setFormData({
      code: generateProductCode({ category: 'Cocinas', name: '' }, getOtherProductCodes(null)),
      name: '',
      category: 'Cocinas',
      description: '',
      dimensions: 'Alto 850 x Ancho 1200 x Prof 600 mm',
      estimated_hours: initialHours,
      materials_cost: initialMatCost,
      include_labor: false,
      markup_percent: defaultMarkup,
      base_cost: snap.totalCost,
      sale_price: snap.salePrice,
      images: [],
      blueprints: [],
      cutlist: [
        { piece_name: 'Lateral Izquierdo', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: '' },
        { piece_name: 'Lateral Derecho', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: '' },
        { piece_name: 'Piso', qty: 1, length: 1164, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: '' },
        { piece_name: 'Frente Puerta', qty: 2, length: 710, width: 590, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: '' }
      ],
      fittings: []
    });
    setIsEditorOpen(true);
  };

  // Abrir modal de edición
  const handleOpenEdit = (p) => {
    refreshOverheadRate(true);
    setEditingProduct(p);
    setCodeManuallyEdited(true);
    setShowSkuGuide(false);
    const hours = Number(p.estimated_hours) || 0;
    const savedOverhead = Math.round(hours * hourlyOverheadRate);
    const hasSavedMaterials = Number(p.materials_cost) > 0 || Number(p.overhead_cost) > 0;
    const matCost = hasSavedMaterials
      ? (Number(p.materials_cost) || 0)
      : Math.max(0, (Number(p.base_cost) || 0) - savedOverhead);
    const includeLabor = Number(p.labor_cost) > 0;
    const laborCost = includeLabor ? Math.round(hours * hourlyWorkshopRate) : 0;
    const totalCost = matCost + savedOverhead + laborCost;

    let markup = defaultMarkup;
    if (p.markup_percent !== undefined && p.markup_percent !== null && Number(p.markup_percent) >= 0 && hasSavedMaterials) {
      markup = Number(p.markup_percent);
    } else if (totalCost > 0 && Number(p.sale_price) > 0) {
      markup = Math.max(0, Math.round(((Number(p.sale_price) - totalCost) / totalCost) * 10000) / 100);
    }

    const overheadChanged = hasSavedMaterials && savedOverhead !== (Number(p.overhead_cost) || 0);
    const suggestedPrice = Number(p.sale_price) > 0 && !overheadChanged
      ? Number(p.sale_price)
      : Math.round(totalCost * (1 + markup / 100));

    setFormData({
      code: p.code || '',
      name: p.name || '',
      category: p.category || 'Cocinas',
      description: p.description || '',
      dimensions: p.dimensions || '',
      estimated_hours: hours,
      materials_cost: matCost,
      include_labor: includeLabor,
      markup_percent: markup,
      base_cost: totalCost,
      sale_price: suggestedPrice,
      images: p.images || [],
      blueprints: p.blueprints || [],
      cutlist: p.cutlist || [],
      fittings: p.fittings || []
    });
    setIsEditorOpen(true);
  };

  // Actualizar campos de costos manteniendo sincronizados Costo Total, Margen y Precio de Venta Sugerido
  const handleCostFieldChange = (patch) => {
    setFormData(prev => {
      const next = { ...prev, ...patch };
      const snap = computeCostSnapshot(
        next.estimated_hours,
        next.materials_cost,
        next.include_labor,
        next.markup_percent
      );
      return {
        ...next,
        base_cost: snap.totalCost,
        sale_price: snap.salePrice
      };
    });
  };

  // Si el usuario escribe un precio de venta manualmente, recalcular el margen equivalente (con 2 decimales)
  const handleManualSalePriceChange = (val) => {
    setFormData(prev => {
      const snap = computeCostSnapshot(
        prev.estimated_hours,
        prev.materials_cost,
        prev.include_labor,
        prev.markup_percent
      );
      const priceNum = Math.max(0, Number(val) || 0);
      const newMarkup = snap.totalCost > 0
        ? Math.max(0, Math.round(((priceNum - snap.totalCost) / snap.totalCost) * 10000) / 100)
        : prev.markup_percent;
      return {
        ...prev,
        base_cost: snap.totalCost,
        sale_price: val,
        markup_percent: newMarkup
      };
    });
  };

  // Redondear precio de venta sugerido al múltiplo elegido ($1.000, $5.000, etc.)
  const handleRoundSalePrice = (step = 1000) => {
    const current = Number(formData.sale_price) || 0;
    if (current <= 0) return;
    const rounded = Math.round(current / step) * step;
    handleManualSalePriceChange(rounded);
  };

  // Valores en vivo del editor
  const editorHours = Math.max(0, Number(formData.estimated_hours) || 0);
  const editorMaterialsCost = Math.max(0, Number(formData.materials_cost) || 0);
  const editorOverheadCost = Math.round(editorHours * hourlyOverheadRate);
  const editorPotentialLaborCost = Math.round(editorHours * hourlyWorkshopRate);
  const editorLaborCost = formData.include_labor ? editorPotentialLaborCost : 0;
  const editorTotalCost = editorMaterialsCost + editorOverheadCost + editorLaborCost;
  const editorSalePrice = Math.max(0, Number(formData.sale_price) || 0);
  const editorProfitAmount = editorSalePrice - editorTotalCost;
  const editorMarginOnSale = editorSalePrice > 0 ? Math.round((editorProfitAmount / editorSalePrice) * 1000) / 10 : 0;

  // Guardar producto
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (duplicateProduct) {
      alert(`El código "${normalizedProductCode}" ya está usado por "${duplicateProduct.name}". Elegí otro SKU o tocá Auto.`);
      return;
    }
    const payload = {
      ...formData,
      code: normalizeSku(formData.code || ''),
      estimated_hours: editorHours,
      materials_cost: editorMaterialsCost,
      overhead_cost: editorOverheadCost,
      labor_cost: editorLaborCost,
      markup_percent: Number(formData.markup_percent) || 0,
      base_cost: editorTotalCost,
      sale_price: editorSalePrice
    };
    try {
      if (editingProduct) {
        const updated = await api.updateProduct(editingProduct.id, payload);
        if (selectedProduct && selectedProduct.id === editingProduct.id) {
          setSelectedProduct(updated);
        }
        alert('Producto actualizado con éxito');
      } else {
        await api.createProduct(payload);
        alert('Producto creado con éxito');
      }
      setIsEditorOpen(false);
      onRefresh();
    } catch (err) {
      alert('Error al guardar: ' + err.message);
    }
  };

  // Eliminar producto
  const handleDeleteProduct = async (id) => {
    if (window.confirm('¿Seguro que deseas eliminar este producto del catálogo?')) {
      try {
        await api.deleteProduct(id);
        setSelectedProduct(null);
        onRefresh();
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
      }
    }
  };

  // Subir plano
  const handleUploadBlueprint = async (e, productId) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingBlueprint(true);
      const res = await api.uploadProductBlueprint(productId, file);
      alert('Plano subido con éxito al catálogo');
      onRefresh();
      if (selectedProduct && selectedProduct.id === productId) {
        setSelectedProduct(prev => ({
          ...prev,
          blueprints: res.blueprints
        }));
      }
    } catch (err) {
      alert('Error al subir plano: ' + err.message);
    } finally {
      setUploadingBlueprint(false);
    }
  };

  // Manejo de piezas en formulario
  const handleAddPiece = (asSolidWood = false) => {
    setFormData(prev => ({
      ...prev,
      cutlist: [
        ...prev.cutlist,
        asSolidWood
          ? {
              piece_name: 'Pieza Madera Maciza',
              qty: 1,
              length: 800,
              width: 300,
              thickness: 25,
              material: 'Madera maciza',
              material_type: 'madera_maciza',
              exclude_from_cutplan: true,
              grain: 'A lo largo',
              edge_L1: 'No',
              edge_L2: 'No',
              edge_W1: 'No',
              edge_W2: 'No',
              notes: ''
            }
          : {
              piece_name: 'Nueva Pieza',
              qty: 1,
              length: 600,
              width: 400,
              thickness: 18,
              material: 'Melamina 18mm',
              material_type: 'placa',
              exclude_from_cutplan: false,
              grain: 'A lo largo',
              edge_L1: 'No',
              edge_L2: 'No',
              edge_W1: 'No',
              edge_W2: 'No',
              notes: ''
            }
      ]
    }));
  };

  const handleRemovePiece = (index) => {
    setFormData(prev => ({
      ...prev,
      cutlist: prev.cutlist.filter((_, i) => i !== index)
    }));
  };

  const handleUpdatePiece = (index, field, val) => {
    setFormData(prev => {
      const updated = [...prev.cutlist];
      updated[index] = { ...updated[index], [field]: val };
      return { ...prev, cutlist: updated };
    });
  };

  const handleUpdatePieceMaterialType = (index, nextType) => {
    setFormData(prev => {
      const updated = [...prev.cutlist];
      const current = updated[index] || {};
      const exclude = nextType !== 'placa';
      let nextMaterial = current.material || '';

      if (nextType === 'madera_maciza' && (!nextMaterial || /^melamina\b/i.test(nextMaterial.trim()) || nextMaterial === 'Otro material')) {
        nextMaterial = 'Madera maciza';
      } else if (nextType === 'no_placa' && (!nextMaterial || /^melamina\b/i.test(nextMaterial.trim()) || nextMaterial === 'Madera maciza')) {
        nextMaterial = 'Otro material';
      } else if (nextType === 'placa' && (!nextMaterial || nextMaterial === 'Madera maciza' || nextMaterial === 'Otro material')) {
        nextMaterial = 'Melamina 18mm';
      }

      updated[index] = {
        ...current,
        material_type: nextType,
        exclude_from_cutplan: exclude,
        material: nextMaterial
      };
      return { ...prev, cutlist: updated };
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Barra Superior con Búsqueda, Filtros y Nuevo Producto */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por mueble, código o material..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-amber-600 text-white font-bold shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat === 'all' ? 'Todas las Categorías' : cat}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleOpenCreate}
          className="bg-amber-600 hover:bg-amber-500 text-white font-semibold px-4 py-2 rounded-lg text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nuevo Mueble al Catálogo
        </button>

      </div>

      {/* Grid de Tarjetas de Productos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map(product => {
          const cutlistCount = product.cutlist?.length || 0;
          const blueprintsCount = product.blueprints?.length || 0;
          const margin = product.sale_price - product.base_cost;
          const marginPercent = product.sale_price > 0 ? Math.round((margin / product.sale_price) * 100) : 0;

          return (
            <div
              key={product.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-amber-400 transition-all flex flex-col justify-between overflow-hidden group"
            >
              {/* Header de la Tarjeta */}
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                    {product.code}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    {product.category}
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-base group-hover:text-amber-700 transition-colors">
                    {product.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                    {product.description || 'Sin descripción cargada.'}
                  </p>
                </div>

                {/* Dimensiones y Horas */}
                <div className="space-y-1 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Ruler className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="font-medium truncate">{product.dimensions || 'A definir'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Tiempo de Taller: <b>{product.estimated_hours} hs</b></span>
                  </div>
                </div>

                {/* Badges de Planos y Despiece */}
                <div className="flex items-center gap-2 pt-1">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded flex items-center gap-1 ${
                    blueprintsCount > 0 ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <FileText className="w-3 h-3" />
                    {blueprintsCount > 0 ? `${blueprintsCount} planos` : 'Sin plano'}
                  </span>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded flex items-center gap-1 ${
                    cutlistCount > 0 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <Hammer className="w-3 h-3" />
                    {cutlistCount} piezas despiece
                  </span>
                </div>
              </div>

              {/* Footer con Costo, Precio y Botones de Acción */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Costo Total</span>
                    <span className="text-xs font-semibold text-slate-700">{formatCurrency(product.base_cost, currency)}</span>
                    {(Number(product.materials_cost) > 0 || Number(product.overhead_cost) > 0) && (
                      <span className="text-[10px] text-slate-400 block">
                        Mat: {formatCurrency(product.materials_cost || 0, currency)} · CF: {formatCurrency(product.overhead_cost || 0, currency)}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">
                      Precio Sugerido ({product.base_cost > 0 ? `+${Math.round(((product.sale_price - product.base_cost) / product.base_cost) * 100)}%` : `${marginPercent}%`})
                    </span>
                    <span className="text-base font-extrabold text-amber-800">{formatCurrency(product.sale_price, currency)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => setSelectedProduct(product)}
                    className="flex-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-amber-700" />
                    Ver Planos & Despiece
                  </button>

                  <button
                    onClick={() => onCloneToOrder(product)}
                    className="bg-amber-700 hover:bg-amber-800 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                    title="Crear un nuevo pedido con las especificaciones y despiece de este mueble"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Crear Pedido
                  </button>

                  <button
                    onClick={() => handleOpenEdit(product)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
                    title="Editar producto"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL DETALLE DE PLANOS Y DESPIECE DEL PRODUCTO */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            
            {/* Header del Modal */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-10">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-400">{selectedProduct.code}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                      {selectedProduct.category}
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-1 break-words">{selectedProduct.name}</h2>
                </div>
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="sm:hidden text-slate-300 hover:text-white text-lg font-bold px-2 py-1 shrink-0 cursor-pointer"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOptimizeCutlist && selectedProduct.cutlist?.length > 0 && (
                  <button
                    onClick={() => onOptimizeCutlist(selectedProduct.name, selectedProduct.cutlist, {
                      entityType: 'product',
                      entityId: selectedProduct.id,
                      initialLayout: selectedProduct.cut_layout || null
                    })}
                    className="bg-amber-700 hover:bg-amber-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-all"
                  >
                    <Scissors className="w-3.5 h-3.5" /> Optimizar Corte 2D
                  </button>
                )}
                <button
                  onClick={() => onCloneToOrder(selectedProduct)}
                  className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Convertir en Pedido
                </button>
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="hidden sm:inline-block text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
              
              {/* Información, Costos y Dimensiones */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Dimensiones</span>
                  <span className="font-bold text-slate-800 text-xs">{selectedProduct.dimensions || 'No especificadas'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Tiempo & Carga Fabril</span>
                  <span className="font-bold text-slate-800 text-xs block">{selectedProduct.estimated_hours} hs taller</span>
                  <span className="text-[11px] text-slate-500">
                    CF: {formatCurrency(selectedProduct.overhead_cost || Math.round((Number(selectedProduct.estimated_hours) || 0) * hourlyOverheadRate), currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Costo Total</span>
                  <span className="font-bold text-slate-800 text-xs block">{formatCurrency(selectedProduct.base_cost, currency)}</span>
                  {Number(selectedProduct.materials_cost) > 0 && (
                    <span className="text-[11px] text-slate-500">
                      Materiales: {formatCurrency(selectedProduct.materials_cost, currency)}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Precio Sugerido</span>
                  <span className="font-black text-amber-700 text-sm block">{formatCurrency(selectedProduct.sale_price, currency)}</span>
                  {Number(selectedProduct.base_cost) > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Ganancia: {formatCurrency((Number(selectedProduct.sale_price) || 0) - (Number(selectedProduct.base_cost) || 0), currency)}
                    </span>
                  )}
                </div>
              </div>

              {/* SECCIÓN DE PLANOS TÉCNICOS */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-700" />
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Planos Técnicos del Producto ({selectedProduct.blueprints?.length || 0})
                    </h3>
                  </div>

                  <label className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingBlueprint ? 'Subiendo...' : 'Subir Plano (PDF / Imagen)'}
                    <input
                      type="file"
                      onChange={(e) => handleUploadBlueprint(e, selectedProduct.id)}
                      className="hidden"
                      accept=".pdf,image/*,.dwg,.dxf"
                    />
                  </label>
                </div>

                {(!selectedProduct.blueprints || selectedProduct.blueprints.length === 0) ? (
                  <div className="text-xs text-slate-400 italic py-4 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    Aún no se han adjuntado planos técnicos a este producto. Hacé clic en "Subir Plano" para agregar el PDF o diagrama.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedProduct.blueprints.map((bp, i) => (
                      <div key={i} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 truncate pr-2">
                          <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                          <div className="truncate">
                            <span className="font-bold text-slate-800 block truncate" title={bp.name}>{bp.name}</span>
                            <span className="text-[10px] text-slate-400">{bp.size} • {bp.upload_date}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {bp.path && (
                            <a
                              href={bp.path}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-white hover:bg-slate-100 text-amber-800 font-bold px-2.5 py-1.5 rounded-lg border border-slate-300 flex items-center gap-1 shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" /> Ver Plano
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm(`¿Eliminar el plano "${bp.name}"?`)) return;
                              try {
                                const res = await api.deleteProductBlueprint(selectedProduct.id, i);
                                setSelectedProduct(prev => prev ? { ...prev, blueprints: res.blueprints } : null);
                                if (onRefresh) onRefresh();
                              } catch (err) {
                                alert('Error al eliminar plano: ' + err.message);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 cursor-pointer"
                            title="Eliminar plano"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECCIÓN DE DESPIECE / CUT LIST */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Hammer className="w-4 h-4 text-amber-700" />
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Lista de Despiece & Medidas de Corte ({selectedProduct.cutlist?.length || 0} piezas)
                    </h3>
                    {selectedProduct.cutlist?.some(isPieceExcludedFromCutPlan) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        {selectedProduct.cutlist.filter(isPieceExcludedFromCutPlan).length} fuera de corte 2D
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        handleOpenEdit(selectedProduct);
                        setIsImportModalOpen(true);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      title="Cargar o actualizar la lista de corte desde Polyboard o Excel"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Cargar Lista de Corte
                    </button>
                    {onOptimizeCutlist && selectedProduct.cutlist && selectedProduct.cutlist.length > 0 && (
                      <button
                        onClick={() => onOptimizeCutlist(selectedProduct.name, selectedProduct.cutlist, {
                      entityType: 'product',
                      entityId: selectedProduct.id,
                      initialLayout: selectedProduct.cut_layout || null
                    })}
                        className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      >
                        <Scissors className="w-3.5 h-3.5" /> Optimizar Corte 2D
                      </button>
                    )}
                  </div>
                </div>

                {(!selectedProduct.cutlist || selectedProduct.cutlist.length === 0) ? (
                  <div className="text-xs text-slate-400 italic py-4 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    No hay lista de corte cargada para este mueble. Podés editar el producto para cargar las piezas.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3">Pieza</th>
                          <th className="py-2.5 px-3 text-center">Cantidad</th>
                          <th className="py-2.5 px-3 text-right">Largo (mm)</th>
                          <th className="py-2.5 px-3 text-right">Ancho (mm)</th>
                          <th className="py-2.5 px-3 text-right">Espesor</th>
                          <th className="py-2.5 px-3">Material</th>
                          <th className="py-2.5 px-3">Tapacantos / Filos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedProduct.cutlist.map((item, idx) => {
                          const excluded = isPieceExcludedFromCutPlan(item);
                          return (
                            <tr key={idx} className={excluded ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'}>
                              <td className="py-2 px-3 font-bold text-slate-800">{item.piece_name}</td>
                              <td className="py-2 px-3 text-center font-bold text-amber-700">{item.qty}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold">{item.length}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold">{item.width}</td>
                              <td className="py-2 px-3 text-right font-mono">{item.thickness} mm</td>
                              <td className="py-2 px-3 text-slate-600">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{item.material || '-'}</span>
                                  {excluded && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                                      {getPieceExclusionLabel(item)} · Sin corte 2D
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-slate-500 text-[11px]">
                                {excluded ? (
                                  <span className="text-slate-400 italic">No aplica (no placa)</span>
                                ) : (
                                  <>
                                    {item.edge_L1 && item.edge_L1 !== 'No' ? `L1: ${item.edge_L1} ` : ''}
                                    {item.edge_L2 && item.edge_L2 !== 'No' ? `L2: ${item.edge_L2} ` : ''}
                                    {item.edge_W1 && item.edge_W1 !== 'No' ? `A1: ${item.edge_W1} ` : ''}
                                    {item.edge_W2 && item.edge_W2 !== 'No' ? `A2: ${item.edge_W2}` : ''}
                                    {(!item.edge_L1 && !item.edge_L2 && !item.edge_W1 && !item.edge_W2) && '-'}
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {/* Datalist con los materiales de placas cargados en el taller */}
                <datalist id="catalog-sheet-materials-list">
                  {materials && materials.filter(m => m.category === 'placas' || m.unit === 'placa').map(m => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>

              {/* HERRAJES REQUERIDOS */}
              {selectedProduct.fittings && selectedProduct.fittings.length > 0 && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Herrajes y Accesorios Requeridos
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {selectedProduct.fittings.map((f, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="font-semibold text-slate-800">{f.name}</span>
                        <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          {f.qty} un.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Botones de Cierre y Acciones */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2">
                <button
                  onClick={() => handleDeleteProduct(selectedProduct.id)}
                  className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar del Catálogo
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleOpenEdit(selectedProduct)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
                  >
                    Editar Mueble
                  </button>
                  <button
                    onClick={() => setSelectedProduct(null)}
                    className="bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR PRODUCTO */}
      {isEditorOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex items-center justify-between gap-2 sticky top-0 z-10">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {editingProduct ? 'Editar Mueble del Catálogo' : 'Nuevo Mueble / Diseño'}
              </h2>
              <button
                onClick={() => setIsEditorOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-4 sm:p-6 space-y-5 sm:space-y-6">
              
              {/* Datos Básicos */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-xs font-bold text-slate-700">Código / SKU</label>
                    <button
                      type="button"
                      onClick={() => setShowSkuGuide(prev => !prev)}
                      className="text-[11px] font-semibold text-amber-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <HelpCircle className="w-3 h-3" />
                      Guía
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      placeholder="KM-TOC-001"
                      value={formData.code}
                      onChange={(e) => {
                        setCodeManuallyEdited(true);
                        setFormData({ ...formData, code: e.target.value.toUpperCase() });
                      }}
                      className={`flex-1 min-w-0 text-xs p-2 border rounded-lg focus:ring-2 focus:ring-amber-500 font-mono font-bold uppercase ${
                        duplicateProduct
                          ? 'border-rose-400 bg-rose-50/60 text-rose-800'
                          : 'border-slate-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleAutoGenerateProductCode}
                      className="px-2 py-2 text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                      title="Autogenerar SKU de catálogo KM-[TIPO]-[NNN]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      Auto
                    </button>
                  </div>
                  {duplicateProduct && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      Repetido con "{duplicateProduct.name}".
                    </p>
                  )}
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Mueble</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Mueble Tocadiscos 120cm o Bajo Mesada 1.40m"
                    value={formData.name}
                    onChange={(e) => updateProductFieldWithAutoSku({ name: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 font-semibold"
                  />
                </div>
              </div>

              {showSkuGuide && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">Estructura Catálogo KMND: <span className="font-mono text-amber-800">KM-[TIPO]-[NNN]</span></span>
                    <span className="text-[10px] text-slate-500">Con variante comercial: <span className="font-mono font-bold">KM-TOC-001-120-JAD</span></span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                    {SKU_GUIDE_PRODUCTS.map(item => (
                      <div key={item.type} className="bg-white border border-slate-200 rounded-lg px-2 py-1">
                        <span className="font-mono font-bold text-slate-900">{item.type}</span>
                        <span className="text-slate-500 block truncate">{item.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Cocinas, Comedores, Livings..."
                    value={formData.category}
                    onChange={(e) => updateProductFieldWithAutoSku({ category: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Dimensiones (Alto x Ancho x Prof mm)</label>
                  <input
                    type="text"
                    placeholder="Ej: Alto 850 x Ancho 1400 x Prof 600 mm"
                    value={formData.dimensions}
                    onChange={(e) => setFormData({ ...formData, dimensions: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Descripción / Especificaciones</label>
                <textarea
                  rows="2"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Detalles constructivos, materiales recomendados, tipos de guías..."
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                ></textarea>
              </div>

              {/* ESTRUCTURA DE COSTOS, CARGA FABRIL Y SIMULADOR DE MARGEN */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-[#6d4023] dark:text-amber-400" />
                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                      Costos, Carga Fabril & Margen de Ganancia
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                    <Factory className="w-3 h-3" />
                    Tasa Carga Fabril: <b>{formatCurrency(hourlyOverheadRate, currency)}/h</b>
                  </span>
                </div>

                {/* Fila 1: Horas, Materiales (manual) y Carga Fabril (automática) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Horas Hombre Taller
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={formData.estimated_hours}
                        onChange={(e) => handleCostFieldChange({ estimated_hours: e.target.value })}
                        className="w-full text-sm font-black p-2.5 pr-9 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 focus:ring-2 focus:ring-amber-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">hs</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Costo Total de Materiales ({currency})
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">{currency}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={formData.materials_cost}
                        onChange={(e) => handleCostFieldChange({ materials_cost: e.target.value })}
                        className="w-full text-sm font-black pl-8 pr-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-mono focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Carga Fabril del Mueble (Auto)
                    </label>
                    <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col justify-center min-h-[42px]">
                      <span className="text-sm font-black font-mono text-[#3a4537] dark:text-emerald-300">
                        {formatCurrency(editorOverheadCost, currency)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {editorHours} hs × {formatCurrency(hourlyOverheadRate, currency)}/h
                      </span>
                    </div>
                  </div>
                </div>

                {/* Checkbox opcional para sumar Mano de Obra */}
                <label className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
                  <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.include_labor)}
                      onChange={(e) => handleCostFieldChange({ include_labor: e.target.checked })}
                      className="w-4 h-4 rounded accent-[#6d4023] cursor-pointer"
                    />
                    <span>Sumar también Mano de Obra de Taller ({editorHours} hs × {formatCurrency(hourlyWorkshopRate, currency)}/h)</span>
                  </span>
                  <span className={`font-mono font-bold ${formData.include_labor ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`}>
                    {formData.include_labor ? `+ ${formatCurrency(editorPotentialLaborCost, currency)}` : formatCurrency(editorPotentialLaborCost, currency)}
                  </span>
                </label>

                {hourlyOverheadRate === 0 && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Tu tasa horaria de Carga Fabril es {formatCurrency(0, currency)}/h. Cuando cargues tus gastos fijos o activos en <b>Carga Fabril</b>, este valor se calculará automáticamente.</span>
                  </div>
                )}

                {/* Fila 2: Costo Total + Simulador de Margen + Precio de Venta Sugerido */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-200 dark:border-slate-700">
                  
                  {/* Simulador interactivo de Margen (7 cols) */}
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5 text-[#6d4023] dark:text-amber-400" />
                        Margen de Ganancia sobre Costo
                      </label>
                      <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formData.markup_percent}
                          onChange={(e) => handleCostFieldChange({ markup_percent: e.target.value })}
                          className="w-20 text-sm font-black font-mono text-right bg-transparent text-amber-900 dark:text-amber-300 focus:outline-none"
                        />
                        <span className="text-xs font-black text-amber-700 dark:text-amber-400">%</span>
                      </div>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="200"
                      step="0.01"
                      value={Math.min(200, Math.max(0, Number(formData.markup_percent) || 0))}
                      onChange={(e) => handleCostFieldChange({ markup_percent: Math.round(Number(e.target.value) * 10) / 10 })}
                      className="w-full accent-[#6d4023] cursor-pointer h-2 rounded-lg"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">Atajos rápidos:</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[30, 40, 50, 60, 80, 100].map(pct => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => handleCostFieldChange({ markup_percent: pct })}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                              Number(formData.markup_percent) === pct
                                ? 'bg-[#6d4023] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Tarjeta Resumen Costo Total & Precio de Venta Sugerido (5 cols) */}
                  <div className="lg:col-span-5 bg-gradient-to-br from-[#463a2c] via-[#3a4537] to-[#496566] text-white p-4 rounded-xl shadow-md space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-1 text-xs border-b border-white/15 pb-2.5">
                      <div className="flex items-center justify-between text-[#dcdbd8]">
                        <span>Materiales:</span>
                        <span className="font-mono font-semibold">{formatCurrency(editorMaterialsCost, currency)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[#dcdbd8]">
                        <span>Carga Fabril ({editorHours} hs):</span>
                        <span className="font-mono font-semibold">{formatCurrency(editorOverheadCost, currency)}</span>
                      </div>
                      {formData.include_labor && (
                        <div className="flex items-center justify-between text-[#dcdbd8]">
                          <span>Mano de Obra ({editorHours} hs):</span>
                          <span className="font-mono font-semibold">{formatCurrency(editorLaborCost, currency)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1 text-white font-bold">
                        <span>Costo Total:</span>
                        <span className="font-mono text-sm font-black">{formatCurrency(editorTotalCost, currency)}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-[#ede3da] uppercase tracking-wider">
                          Precio de Venta Sugerido
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleRoundSalePrice(1000)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                            title="Redondear al múltiplo de $1.000 más cercano"
                          >
                            Red. {currency}1k
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoundSalePrice(5000)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                            title="Redondear al múltiplo de $5.000 más cercano"
                          >
                            {currency}5k
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#c49e83]">{currency}</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formData.sale_price}
                          onChange={(e) => handleManualSalePriceChange(e.target.value)}
                          className="w-full pl-8 pr-3 py-2 text-lg font-black font-mono rounded-lg bg-white/10 border border-white/25 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-[#c49e83]"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-emerald-200 pt-0.5">
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" /> Ganancia neta:
                        </span>
                        <span className="font-mono font-bold">
                          +{formatCurrency(editorProfitAmount, currency)} ({editorMarginOnSale}% s/ venta)
                        </span>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {/* EDITOR DE DESPIECE / CUT LIST */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-amber-600" />
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Piezas de Despiece / Lista de Corte
                    </h3>
                    {formData.cutlist.length > 0 && (
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                        {formData.cutlist.length} piezas ({formData.cutlist.reduce((sum, p) => sum + (p.qty || 1), 0)} un.)
                      </span>
                    )}
                    {formData.cutlist.some(isPieceExcludedFromCutPlan) && (
                      <span className="text-[10px] font-bold text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-2 py-0.5 rounded-full">
                        {formData.cutlist.filter(isPieceExcludedFromCutPlan).length} fuera de corte 2D
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsImportModalOpen(true)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
                      title="Cargar automáticamente pegando tabla de Polyboard o subiendo archivo Excel/CSV"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Cargar Lista Automática</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddPiece(false)}
                      className="bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar Placa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddPiece(true)}
                      className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                      title="Agrega una pieza de madera maciza u otro material excluida de los planos de corte 2D"
                    >
                      <Plus className="w-3.5 h-3.5" /> Madera Maciza
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Las piezas marcadas como <b>Madera maciza</b> u <b>Otro / No placa</b> quedan registradas en el despiece del mueble pero <b>no se incluyen en los planos de corte 2D</b> de melamina.
                </p>

                {formData.cutlist.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300 space-y-2.5">
                    <p className="text-xs text-slate-500 font-medium">
                      No hay piezas en el despiece de este mueble todavía.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsImportModalOpen(true)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Pegar Lista de Polyboard / Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPiece(false)}
                        className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        + Cargar placa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPiece(true)}
                        className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        + Madera maciza
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0 z-10">
                        <tr>
                          <th className="py-2 px-2">Pieza</th>
                          <th className="py-2 px-2 text-center w-14">Cant.</th>
                          <th className="py-2 px-2 text-right w-20">Largo</th>
                          <th className="py-2 px-2 text-right w-20">Ancho</th>
                          <th className="py-2 px-2 text-right w-14">Esp.</th>
                          <th className="py-2 px-2 min-w-[140px]">Material</th>
                          <th className="py-2 px-2 min-w-[155px]">Tipo / Plano Corte</th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {formData.cutlist.map((piece, idx) => {
                          const matType = getPieceMaterialType(piece);
                          const excluded = isPieceExcludedFromCutPlan(piece);
                          return (
                            <tr key={idx} className={excluded ? 'bg-amber-50/45 dark:bg-amber-950/20' : ''}>
                              <td className="p-1">
                                <input
                                  type="text"
                                  value={piece.piece_name}
                                  onChange={(e) => handleUpdatePiece(idx, 'piece_name', e.target.value)}
                                  className="w-full p-1 border border-slate-200 rounded text-xs font-semibold"
                                />
                              </td>
                              <td className="p-1 text-center">
                                <input
                                  type="number"
                                  min="1"
                                  value={piece.qty}
                                  onChange={(e) => handleUpdatePiece(idx, 'qty', parseInt(e.target.value, 10) || 1)}
                                  className="w-full p-1 border border-slate-200 rounded text-xs text-center font-bold text-amber-700"
                                />
                              </td>
                              <td className="p-1">
                                <input
                                  type="number"
                                  min="1"
                                  value={piece.length}
                                  onChange={(e) => handleUpdatePiece(idx, 'length', parseInt(e.target.value, 10) || 0)}
                                  className="w-full p-1 border border-slate-200 rounded text-xs text-right font-mono"
                                />
                              </td>
                              <td className="p-1">
                                <input
                                  type="number"
                                  min="1"
                                  value={piece.width}
                                  onChange={(e) => handleUpdatePiece(idx, 'width', parseInt(e.target.value, 10) || 0)}
                                  className="w-full p-1 border border-slate-200 rounded text-xs text-right font-mono"
                                />
                              </td>
                              <td className="p-1">
                                <input
                                  type="number"
                                  min="1"
                                  value={piece.thickness}
                                  onChange={(e) => handleUpdatePiece(idx, 'thickness', parseInt(e.target.value, 10) || 18)}
                                  className="w-full p-1 border border-slate-200 rounded text-xs text-right font-mono"
                                />
                              </td>
                              <td className="p-1">
                                <input
                                  type="text"
                                  list={excluded ? 'catalog-solid-materials-list' : 'catalog-sheet-materials-list'}
                                  value={piece.material}
                                  onChange={(e) => handleUpdatePiece(idx, 'material', e.target.value)}
                                  placeholder={excluded ? 'Ej: Petiribí macizo' : 'Ej: Melamina Blanca 18mm'}
                                  className="w-full p-1 border border-slate-200 rounded text-xs font-medium"
                                />
                              </td>
                              <td className="p-1">
                                <select
                                  value={matType}
                                  onChange={(e) => handleUpdatePieceMaterialType(idx, e.target.value)}
                                  className={`w-full p-1 border rounded text-[11px] font-bold cursor-pointer ${
                                    excluded
                                      ? 'border-amber-400 bg-amber-100/70 text-amber-950'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                  title="Elegí si esta pieza entra en el optimizador de placas 2D o queda fuera (madera maciza u otro material)"
                                >
                                  <option value="placa">Placa (Corte 2D)</option>
                                  <option value="madera_maciza">Madera maciza (Sin corte)</option>
                                  <option value="no_placa">Otro / No placa (Sin corte)</option>
                                </select>
                              </td>
                              <td className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemovePiece(idx)}
                                  className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {/* Datalist con los materiales de placas cargados en el taller */}
                <datalist id="catalog-sheet-materials-list">
                  {materials && materials.filter(m => m.category === 'placas' || m.unit === 'placa').map(m => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
                {/* Datalist para piezas de madera maciza u otros materiales fuera de corte 2D */}
                <datalist id="catalog-solid-materials-list">
                  <option value="Madera maciza" />
                  <option value="Petiribí macizo" />
                  <option value="Paraíso macizo" />
                  <option value="Guayubira maciza" />
                  <option value="Roble macizo" />
                  <option value="Eucalipto alistonado" />
                  <option value="Pino macizo" />
                  <option value="Hierro / Caño estructural" />
                  <option value="Vidrio / Espejo" />
                  <option value="Mármol / Granito" />
                  {materials && materials.filter(m => m.category !== 'placas' && m.unit !== 'placa').map(m => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>

              {/* Botones de Envío */}
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  Guardar en Catálogo
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* MODAL DE IMPORTACIÓN AUTOMÁTICA DE LISTA DE CORTE */}
      {isImportModalOpen && (
        <ImportCutlistModal
          materials={materials}
          onClose={() => setIsImportModalOpen(false)}
          onImport={(newPieces, mode) => {
            setFormData(prev => ({
              ...prev,
              cutlist: mode === 'replace' ? newPieces : [...prev.cutlist, ...newPieces]
            }));
          }}
        />
      )}

    </div>
  );
}
