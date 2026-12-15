import React, { useState } from 'react';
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
  Sparkles
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { api } from '../services/api';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  
  // Modals
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [uploadingBlueprint, setUploadingBlueprint] = useState(false);

  // Formulario de edición/creación
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    category: 'Cocinas',
    description: '',
    dimensions: '',
    estimated_hours: 10,
    base_cost: 0,
    sale_price: 0,
    cutlist: [],
    fittings: []
  });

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

  // Abrir modal de creación
  const handleOpenCreate = () => {
    setEditingProduct(null);
    setFormData({
      code: `PRD-${Date.now().toString().slice(-4)}`,
      name: '',
      category: 'Cocinas',
      description: '',
      dimensions: 'Alto 850 x Ancho 1200 x Prof 600 mm',
      estimated_hours: 12,
      base_cost: 85000,
      sale_price: 180000,
      cutlist: [
        { piece_name: 'Lateral Izquierdo', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: '' },
        { piece_name: 'Lateral Derecho', qty: 1, length: 730, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: '0.45mm', edge_W2: 'No', notes: '' },
        { piece_name: 'Piso', qty: 1, length: 1164, width: 580, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: '' },
        { piece_name: 'Frente Puerta', qty: 2, length: 710, width: 590, thickness: 18, material: 'Melamina 18mm', grain: 'Veta a lo largo', edge_L1: '2mm', edge_L2: '2mm', edge_W1: '2mm', edge_W2: '2mm', notes: '' }
      ],
      fittings: [
        { name: 'Bisagras Cazoleta 35mm Cierre Suave', qty: 4, unit_cost: 2800 },
        { name: 'Tiradores Barral Aluminio 160mm', qty: 2, unit_cost: 3200 }
      ]
    });
    setIsEditorOpen(true);
  };

  // Abrir modal de edición
  const handleOpenEdit = (p) => {
    setEditingProduct(p);
    setFormData({
      code: p.code || '',
      name: p.name || '',
      category: p.category || 'Cocinas',
      description: p.description || '',
      dimensions: p.dimensions || '',
      estimated_hours: p.estimated_hours || 0,
      base_cost: p.base_cost || 0,
      sale_price: p.sale_price || 0,
      cutlist: p.cutlist || [],
      fittings: p.fittings || []
    });
    setIsEditorOpen(true);
  };

  // Guardar producto
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        await api.updateProduct(editingProduct.id, formData);
        alert('Producto actualizado con éxito');
      } else {
        await api.createProduct(formData);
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
  const handleAddPiece = () => {
    setFormData(prev => ({
      ...prev,
      cutlist: [
        ...prev.cutlist,
        { piece_name: 'Nueva Pieza', qty: 1, length: 600, width: 400, thickness: 18, material: 'Melamina 18mm', grain: 'A lo largo', edge_L1: 'No', edge_L2: 'No', edge_W1: 'No', edge_W2: 'No', notes: '' }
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
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Costo Base</span>
                    <span className="text-xs font-semibold text-slate-600">{formatCurrency(product.base_cost, currency)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Precio Sugerido ({marginPercent}% mg)</span>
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
                    onClick={() => onOptimizeCutlist(selectedProduct.name, selectedProduct.cutlist)}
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
              
              {/* Información y Dimensiones */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Dimensiones Generales</span>
                  <span className="font-bold text-slate-800 text-xs">{selectedProduct.dimensions || 'No especificadas'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Tiempo Estimado Taller</span>
                  <span className="font-bold text-slate-800 text-xs">{selectedProduct.estimated_hours} Horas Hombre</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Precio Sugerido</span>
                  <span className="font-bold text-amber-700 text-sm">{formatCurrency(selectedProduct.sale_price, currency)}</span>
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
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECCIÓN DE DESPIECE / CUT LIST */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-amber-700" />
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Lista de Despiece & Medidas de Corte ({selectedProduct.cutlist?.length || 0} piezas)
                    </h3>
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
                        onClick={() => onOptimizeCutlist(selectedProduct.name, selectedProduct.cutlist)}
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
                        {selectedProduct.cutlist.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-bold text-slate-800">{item.piece_name}</td>
                            <td className="py-2 px-3 text-center font-bold text-amber-700">{item.qty}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold">{item.length}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold">{item.width}</td>
                            <td className="py-2 px-3 text-right font-mono">{item.thickness} mm</td>
                            <td className="py-2 px-3 text-slate-600">{item.material || '-'}</td>
                            <td className="py-2 px-3 text-slate-500 text-[11px]">
                              {item.edge_L1 && item.edge_L1 !== 'No' ? `L1: ${item.edge_L1} ` : ''}
                              {item.edge_L2 && item.edge_L2 !== 'No' ? `L2: ${item.edge_L2} ` : ''}
                              {item.edge_W1 && item.edge_W1 !== 'No' ? `A1: ${item.edge_W1} ` : ''}
                              {item.edge_W2 && item.edge_W2 !== 'No' ? `A2: ${item.edge_W2}` : ''}
                              {(!item.edge_L1 && !item.edge_L2 && !item.edge_W1 && !item.edge_W2) && '-'}
                            </td>
                          </tr>
                        ))}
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
              <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
                <button
                  onClick={() => handleDeleteProduct(selectedProduct.id)}
                  className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar del Catálogo
                </button>
                <div className="flex items-center gap-2">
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto border border-slate-200">
            
            <div className="bg-slate-900 text-white p-5 rounded-t-2xl flex items-center justify-between sticky top-0 z-10">
              <h2 className="text-base font-bold text-white">
                {editingProduct ? 'Editar Mueble del Catálogo' : 'Nuevo Mueble / Diseño'}
              </h2>
              <button
                onClick={() => setIsEditorOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-6">
              
              {/* Datos Básicos */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Código</label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Mueble</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Bajo Mesada 1.40m 2 Cajones + 1 Puerta"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Cocinas, Comedores, Livings..."
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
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

              {/* Horas y Costos */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-amber-50/50 p-4 rounded-xl border border-amber-200">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Horas Hombre Taller</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={formData.estimated_hours}
                    onChange={(e) => setFormData({ ...formData, estimated_hours: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Costo Estimado Producción ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.base_cost}
                    onChange={(e) => setFormData({ ...formData, base_cost: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Precio de Venta Sugerido ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.sale_price}
                    onChange={(e) => setFormData({ ...formData, sale_price: e.target.value })}
                    className="w-full text-xs p-2 border border-amber-400 font-bold text-amber-900 rounded-lg bg-white"
                  />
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
                  </div>
                  <div className="flex items-center gap-2">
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
                      onClick={handleAddPiece}
                      className="bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar Pieza
                    </button>
                  </div>
                </div>

                {formData.cutlist.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300 space-y-2.5">
                    <p className="text-xs text-slate-500 font-medium">
                      No hay piezas en el despiece de este mueble todavía.
                    </p>
                    <div className="flex items-center justify-center gap-2">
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
                        onClick={handleAddPiece}
                        className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        + Cargar a mano
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0">
                        <tr>
                          <th className="py-2 px-2">Pieza</th>
                          <th className="py-2 px-2 text-center w-16">Cant.</th>
                          <th className="py-2 px-2 text-right w-20">Largo</th>
                          <th className="py-2 px-2 text-right w-20">Ancho</th>
                          <th className="py-2 px-2 text-right w-16">Esp.</th>
                          <th className="py-2 px-2">Material</th>
                          <th className="py-2 px-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {formData.cutlist.map((piece, idx) => (
                          <tr key={idx}>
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
                                list="catalog-sheet-materials-list"
                                value={piece.material}
                                onChange={(e) => handleUpdatePiece(idx, 'material', e.target.value)}
                                placeholder="Ej: Melamina Blanca 18mm"
                                className="w-full p-1 border border-slate-200 rounded text-xs font-medium"
                              />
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
                        ))}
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
