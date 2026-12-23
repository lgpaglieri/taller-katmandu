import React, { useState, useEffect, useMemo } from 'react';
import { 
  FileSpreadsheet, 
  Upload, 
  X, 
  Check, 
  AlertCircle, 
  FileText, 
  Sparkles, 
  Layers, 
  Scissors,
  Clipboard,
  CheckCircle2,
  Trash2
} from 'lucide-react';
import { parseExcelBufferToTsv, parseCutlistFromText } from '../utils/cutlistParser';

const POLYBOARD_EXAMPLE = `Lista de Corte (Dimensiones Totales) MELA_BL, 18.00
Num	Referencia	Altura	Anchura	Cantidad	Fibra	Canto Izqu...	Canto Dere...
1	Techo	764.00	400.00	1	No	No	No
2	Suelo	764.00	400.00	1	No	No	No
3	Lateral Derecho	2000.00	400.00	2	No	2mm	No
4	Trasera	1964.00	764.00	1	No	No	No
5	Estante Fijo	764.00	364.00	2	No	0.45mm	No
6	División Librería	764.00	382.00	1	No	No	No
7	División Librería	764.00	382.00	1	No	No	No
8	Puerta 1 (doble)	600.00	381.50	2	No	2mm	2mm
9	Puerta 1 (inferior)	528.00	381.50	2	No	2mm	2mm`;

const POLYBOARD_CSV_EXAMPLE = `764.00;400.00;1;MELA_BL;0;Techo;0;0;0.00;0;0;0.00;;;;
764.00;400.00;1;MELA_BL;0;Suelo;0;0;0.00;0;0;0.00;;;;
2000.00;400.00;2;MELA_BL;0;Lateral Derecho, Lateral Izquierdo;0;0;0.00;0;0;0.00;;;;
1964.00;764.00;1;MELA_BL;0;Trasera;0;0;0.00;0;0;0.00;;;;
764.00;364.00;2;MELA_BL;0;Estante Fijo [1], Estante Fijo [2];0;0;0.00;0;0;0.00;;;;
764.00;382.00;1;MELA_BL;0;División Libre 1 [1];1;0;1.00;0;0;0.00;;;;0.7
764.00;382.00;1;MELA_BL;0;División Libre 1 [2];0;0;0.00;0;0;0.00;;;;
600.00;381.50;2;MELA_BL;0;Puerta 1 (doble) [1]_1, Puerta 1 (doble) [1]_2;0;0;0.00;0;0;0.00;;;;
528.00;381.50;2;MELA_BL;0;Puerta 1 (doble) [2]_1, Puerta 1 (doble) [2]_2;0;0;0.00;0;0;0.00;;;;`;

export default function ImportCutlistModal({ 
  materials = [], 
  onClose, 
  onImport 
}) {
  const [activeTab, setActiveTab] = useState('paste'); // 'paste' | 'file'
  const [inputText, setInputText] = useState('');
  const [fileName, setFileName] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedThickness, setSelectedThickness] = useState(18);
  const [importMode, setImportMode] = useState('replace'); // 'replace' | 'append'
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [excelError, setExcelError] = useState('');
  const [materialMappings, setMaterialMappings] = useState({});
  const [applySingleMaterial, setApplySingleMaterial] = useState(false);

  // Materiales de tipo placa disponibles en el taller
  const sheetMaterials = useMemo(() => {
    return materials.filter(m => m.category === 'placas' || m.unit === 'placa');
  }, [materials]);

  // Ejecutar el parseo cuando cambia el texto, material o espesor
  const parseResult = useMemo(() => {
    if (excelError) {
      return { success: false, error: excelError, pieces: [], detectedMaterial: '', detectedThickness: 18 };
    }

    if (inputText.trim()) {
      return parseCutlistFromText(
        inputText,
        selectedMaterial || 'Melamina 18mm',
        Number(selectedThickness) || 18
      );
    }

    return { success: false, pieces: [], detectedMaterial: '', detectedThickness: 18 };
  }, [inputText, excelError, selectedMaterial, selectedThickness]);

  // Lista de materiales únicos detectados en las piezas del despiece
  const detectedMaterials = useMemo(() => {
    if (!parseResult.pieces) return [];
    const set = new Set();
    parseResult.pieces.forEach(p => {
      if (p.material && p.material.trim()) set.add(p.material.trim());
    });
    return Array.from(set);
  }, [parseResult.pieces]);

  // Función para buscar la mejor coincidencia en sheetMaterials del taller
  const findBestMaterialMatch = (rawMat) => {
    if (!rawMat) return '';
    const rawLower = rawMat.toLowerCase();
    const matched = sheetMaterials.find(m => {
      const nameLower = m.name.toLowerCase();
      return nameLower.includes(rawLower) || 
             (rawLower.includes('mela_bl') && nameLower.includes('blan')) ||
             (rawLower.includes('blan') && nameLower.includes('blan')) ||
             (rawLower.includes('roble') && nameLower.includes('roble')) ||
             (rawLower.includes('dakar') && nameLower.includes('dakar')) ||
             (rawLower.includes('paraiso') && nameLower.includes('paraiso')) ||
             (rawLower.includes('mdf') && nameLower.includes('mdf'));
    });
    return matched ? matched.name : rawMat;
  };

  // Mapear automáticamente materiales detectados a los del taller
  useEffect(() => {
    if (detectedMaterials.length > 0) {
      const map = {};
      detectedMaterials.forEach(dm => {
        map[dm] = findBestMaterialMatch(dm);
      });
      setMaterialMappings(map);
    }
  }, [detectedMaterials, sheetMaterials]);

  // Actualizar material y espesor cuando el parser detecte uno del encabezado o datos
  useEffect(() => {
    if (parseResult.detectedMaterial && !selectedMaterial) {
      const best = findBestMaterialMatch(parseResult.detectedMaterial);
      setSelectedMaterial(best || parseResult.detectedMaterial);
    }
    if (parseResult.detectedThickness && parseResult.detectedThickness !== 18) {
      setSelectedThickness(parseResult.detectedThickness);
    }
  }, [parseResult.detectedMaterial, parseResult.detectedThickness, sheetMaterials, selectedMaterial]);

  // Seleccionar todas las piezas por defecto cuando se parsean nuevas piezas
  useEffect(() => {
    if (parseResult.pieces && parseResult.pieces.length > 0) {
      setSelectedIndices(new Set(parseResult.pieces.map((_, idx) => idx)));
    } else {
      setSelectedIndices(new Set());
    }
  }, [parseResult.pieces]);

  // Manejo de carga de archivos (Excel o CSV/TXT)
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setExcelError('');
    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const buffer = event.target?.result;
          const tsvText = await parseExcelBufferToTsv(buffer);
          setInputText(tsvText);
        } catch (err) {
          setExcelError('No se pudo leer el archivo Excel: ' + (err?.message || 'formato inválido'));
          setInputText('');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      // CSV o TXT
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result;
        setInputText(String(text || ''));
      };
      reader.readAsText(file);
    }
  };

  // Pegar del portapapeles
  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const clipText = await navigator.clipboard.readText();
        if (clipText) {
          setExcelError('');
          setInputText(clipText);
          setFileName('');
        }
      } else {
        alert('Podés pegar directamente con Ctrl + V dentro del cuadro de texto.');
      }
    } catch {
      alert('Por favor presioná Ctrl + V dentro del cuadro de texto para pegar.');
    }
  };

  // Cargar ejemplo del usuario (Tabla o CSV)
  const handleLoadExample = () => {
    setExcelError('');
    setInputText(POLYBOARD_EXAMPLE);
    setFileName('');
  };

  const handleLoadCsvExample = () => {
    setExcelError('');
    setInputText(POLYBOARD_CSV_EXAMPLE);
    setFileName('');
  };

  // Toggle selección de una pieza
  const toggleSelectPiece = (idx) => {
    setSelectedIndices(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // Toggle seleccionar todas
  const toggleSelectAll = () => {
    if (selectedIndices.size === parseResult.pieces.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(parseResult.pieces.map((_, idx) => idx)));
    }
  };

  // Confirmar e importar al mueble respetando materiales de cada pieza
  const handleConfirmImport = () => {
    const piecesToImport = parseResult.pieces
      .filter((_, idx) => selectedIndices.has(idx))
      .map(p => {
        const mapped = materialMappings[p.material] || p.material;
        const finalMat = applySingleMaterial
          ? (selectedMaterial || 'Melamina 18mm')
          : (mapped || selectedMaterial || 'Melamina 18mm');
        const matNorm = String(finalMat || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const isMelamina = /melamina|mdf|aglomerado|fibrofacil|placa|terciado|multilaminado/.test(matNorm);
        const looksSolidWood = !isMelamina && /maciz|petirib|guayubira|viraro|lapacho|alistonad|liston|madera/.test(matNorm);
        const looksOtherNonSheet = !isMelamina && !looksSolidWood && /vidrio|espejo|marmol|granito|hierro|acero|aluminio|cano/.test(matNorm);

        return {
          ...p,
          material: finalMat,
          thickness: Number(selectedThickness) || p.thickness || 18,
          material_type: looksSolidWood ? 'madera_maciza' : looksOtherNonSheet ? 'no_placa' : 'placa',
          exclude_from_cutplan: looksSolidWood || looksOtherNonSheet
        };
      });

    if (piecesToImport.length === 0) {
      alert('Por favor seleccioná al menos una pieza para importar.');
      return;
    }

    onImport(piecesToImport, importMode);
    onClose();
  };

  const totalUnits = parseResult.pieces
    .filter((_, idx) => selectedIndices.has(idx))
    .reduce((sum, p) => sum + (p.qty || 1), 0);

  return (
    <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center z-60 p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        
        {/* Header del Modal */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400 shadow-sm">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white">
                  Cargar Lista de Corte Automática
                </h2>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/50 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-emerald-400" /> Auto-Completado
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Copiá y pegá la tabla de Polyboard, Lepton, OptiCut o Excel para llenar el despiece en segundos.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg text-lg font-bold cursor-pointer transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          
          {/* Selector de Pestañas: Pegar Texto o Subir Archivo */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 flex-wrap">
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('paste')}
                className={`text-xs px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'paste'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clipboard className="w-3.5 h-3.5 text-amber-600" />
                <span>Pegar Texto / Tabla</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('file')}
                className={`text-xs px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'file'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Subir Archivo (.xlsx / .csv / .txt)</span>
              </button>
            </div>

            {activeTab === 'paste' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                  title="Pegar lo copiado en el portapapeles"
                >
                  <Clipboard className="w-3.5 h-3.5" /> Pegar
                </button>
                <button
                  type="button"
                  onClick={handleLoadExample}
                  className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold px-2 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  title="Cargar ejemplo en formato tabla de Polyboard"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Tabla
                </button>
                <button
                  type="button"
                  onClick={handleLoadCsvExample}
                  className="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-semibold px-2 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  title="Cargar ejemplo en formato CSV Polyboard (con punto y coma)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> CSV (;)
                </button>
                {inputText && (
                  <button
                    type="button"
                    onClick={() => { setInputText(''); setExcelError(''); setFileName(''); }}
                    className="text-xs text-rose-600 hover:bg-rose-50 px-2 py-1.5 rounded-lg transition-colors cursor-pointer"
                    title="Limpiar texto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Área de Entrada: Textarea o Subida de Archivo */}
          {activeTab === 'paste' ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Pegá aquí el texto o tabla de corte:
              </label>
              <textarea
                rows={6}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  setExcelError('');
                  setFileName('');
                }}
                placeholder={`Lista de Corte (Dimensiones Totales) MELA_BL, 18.00\nNum\tReferencia\tAltura\tAnchura\tCantidad\tFibra\n1\tTecho\t764.00\t400.00\t1\tNo\n2\tSuelo\t764.00\t400.00\t1\tNo\n3\tLateral Derecho\t2000.00\t400.00\t2\tNo...`}
                className="w-full text-xs font-mono p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none bg-slate-50/50 leading-relaxed placeholder:text-slate-400 resize-y"
              />
              <span className="text-[11px] text-slate-500 block">
                💡 Podés copiar directamente desde <b>Polyboard</b>, una planilla de <b>Excel</b>, un PDF o bloc de notas y pegarlo acá con <b>Ctrl + V</b>.
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Seleccioná el archivo de lista de corte:
              </label>
              <label className="border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-slate-50 hover:bg-amber-50/30 group">
                <FileSpreadsheet className="w-10 h-10 text-slate-400 group-hover:text-amber-600 mb-2 transition-colors" />
                <span className="text-xs font-bold text-slate-700 group-hover:text-amber-900">
                  {fileName ? `Archivo cargado: ${fileName}` : 'Hacé clic acá o arrastrá tu archivo de corte'}
                </span>
                <span className="text-[11px] text-slate-400 mt-1">
                  Formatos soportados: Excel (.xlsx, .xls), CSV (.csv), texto tabulado (.tsv, .txt)
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* Ajustes de Material, Espesor y Modo de Importación */}
          <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200/80 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Material Predeterminado:
                </label>
                <input
                  type="text"
                  value={selectedMaterial}
                  onChange={(e) => setSelectedMaterial(e.target.value)}
                  placeholder="Ej: MELA_BL o Melamina Blanca"
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-bold text-amber-900"
                />
                {sheetMaterials.length > 0 && (
                  <div className="mt-1">
                    <select
                      onChange={(e) => {
                        if (e.target.value) setSelectedMaterial(e.target.value);
                      }}
                      className="w-full text-[11px] p-1 border border-slate-200 rounded bg-white text-slate-600 cursor-pointer"
                      defaultValue=""
                    >
                      <option value="" disabled>Seleccionar de materiales cargados...</option>
                      {sheetMaterials.map(m => (
                        <option key={m.id} value={m.name}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Espesor de Placa (mm):
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={selectedThickness}
                  onChange={(e) => setSelectedThickness(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  {parseResult.detectedThickness ? `Detectado en encabezado: ${parseResult.detectedThickness} mm` : 'Espesor estándar: 18 mm'}
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Destino en el Mueble:
                </label>
                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-amber-600"
                    />
                    <span>Reemplazar despiece actual</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="importMode"
                      value="append"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="accent-amber-600"
                    />
                    <span>Agregar al despiece existente</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Mapeo inteligente cuando se detectan múltiples melaminas/materiales */}
            {detectedMaterials.length > 1 && (
              <div className="bg-white p-3 rounded-xl border border-amber-300 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-100 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-amber-950 text-xs">
                      Se detectaron {detectedMaterials.length} tipos de melamina en el despiece:
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-600 select-none">
                    <input
                      type="checkbox"
                      checked={applySingleMaterial}
                      onChange={(e) => setApplySingleMaterial(e.target.checked)}
                      className="accent-amber-600 rounded"
                    />
                    <span>Forzar mismo material para todas las piezas</span>
                  </label>
                </div>

                {!applySingleMaterial && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                    {detectedMaterials.map(dm => {
                      const count = parseResult.pieces.filter(p => p.material === dm).length;
                      return (
                        <div key={dm} className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-xs">
                          <span className="font-bold text-slate-800 block text-[11px]">
                            Código lista: <span className="font-mono text-amber-800 font-bold bg-amber-50 px-1 rounded">{dm}</span> ({count} piezas)
                          </span>
                          <span className="text-[10px] text-slate-500 block my-0.5">Asignar a melamina del taller:</span>
                          <select
                            value={materialMappings[dm] || dm}
                            onChange={(e) => setMaterialMappings(prev => ({ ...prev, [dm]: e.target.value }))}
                            className="w-full text-xs p-1.5 border border-slate-300 rounded bg-white text-slate-800 font-semibold cursor-pointer"
                          >
                            <option value={dm}>{dm} (Mantener código original)</option>
                            {sheetMaterials.map(m => (
                              <option key={m.id} value={m.name}>{m.name}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Previsualización en Tiempo Real de Piezas Detectadas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Vista Previa de Piezas Detectadas
                </h3>
                {parseResult.pieces.length > 0 && (
                  <span className="text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                    ✓ {parseResult.pieces.length} piezas ({totalUnits} unidades a cortar)
                  </span>
                )}
              </div>

              {parseResult.pieces.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs text-amber-700 hover:text-amber-800 font-bold underline cursor-pointer"
                >
                  {selectedIndices.size === parseResult.pieces.length ? 'Desmarcar todas' : 'Seleccionar todas'}
                </button>
              )}
            </div>

            {parseResult.pieces.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-400 text-xs">
                {inputText.trim() || fileName ? (
                  <span className="text-rose-600 font-semibold flex items-center justify-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    No se detectaron piezas válidas con medidas. Revisá el formato ingresado.
                  </span>
                ) : (
                  <span>
                    Pegá una lista arriba o hacé clic en <b>"Cargar Ejemplo Polyboard"</b> para ver la vista previa.
                  </span>
                )}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64 overflow-y-auto shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-center w-8">
                        <input
                          type="checkbox"
                          checked={selectedIndices.size === parseResult.pieces.length && parseResult.pieces.length > 0}
                          onChange={toggleSelectAll}
                          className="accent-amber-600 rounded cursor-pointer"
                        />
                      </th>
                      <th className="py-2 px-3 w-10 text-center text-slate-400">#</th>
                      <th className="py-2 px-3">Pieza a Cortar</th>
                      <th className="py-2 px-3">Melamina / Material</th>
                      <th className="py-2 px-3 text-right">Largo</th>
                      <th className="py-2 px-3 text-right">Ancho</th>
                      <th className="py-2 px-3 text-center">Cant.</th>
                      <th className="py-2 px-3">Veta</th>
                      <th className="py-2 px-3">Tapacantos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parseResult.pieces.map((piece, idx) => {
                      const isSelected = selectedIndices.has(idx);
                      const finalMaterial = applySingleMaterial 
                        ? (selectedMaterial || 'Melamina 18mm') 
                        : (materialMappings[piece.material] || piece.material || selectedMaterial || 'Melamina 18mm');

                      return (
                        <tr
                          key={idx}
                          onClick={() => toggleSelectPiece(idx)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-amber-50/40 hover:bg-amber-100/40' : 'bg-slate-50/50 opacity-50 hover:opacity-80'
                          }`}
                        >
                          <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectPiece(idx)}
                              className="accent-amber-600 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-400 font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900">
                            {piece.piece_name}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[11px] whitespace-nowrap">
                              {finalMaterial}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-amber-800">
                            {piece.length} mm
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-amber-800">
                            {piece.width} mm
                          </td>
                          <td className="py-2 px-3 text-center font-black text-slate-800">
                            <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {piece.qty}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {piece.grain === 'A lo largo' ? (
                              <span className="text-[10px] text-amber-800 font-bold bg-amber-100/70 px-1.5 py-0.2 rounded">
                                ↑ Con Veta
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500">Sin veta (Giro libre)</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-600 font-mono">
                            {piece.edge_L1 !== 'No' || piece.edge_L2 !== 'No' || piece.edge_W1 !== 'No' || piece.edge_W2 !== 'No' ? (
                              <div className="flex flex-wrap gap-1">
                                {piece.edge_L1 !== 'No' && (
                                  <span className="bg-amber-100/90 text-amber-900 border border-amber-300 px-1 py-0.2 rounded text-[10px]" title="Canto Largo Superior">
                                    L1: {piece.edge_L1}
                                  </span>
                                )}
                                {piece.edge_L2 !== 'No' && (
                                  <span className="bg-amber-100/90 text-amber-900 border border-amber-300 px-1 py-0.2 rounded text-[10px]" title="Canto Largo Inferior">
                                    L2: {piece.edge_L2}
                                  </span>
                                )}
                                {piece.edge_W1 !== 'No' && (
                                  <span className="bg-blue-100/90 text-blue-900 border border-blue-300 px-1 py-0.2 rounded text-[10px]" title="Canto Ancho Izquierdo">
                                    A1: {piece.edge_W1}
                                  </span>
                                )}
                                {piece.edge_W2 !== 'No' && (
                                  <span className="bg-blue-100/90 text-blue-900 border border-blue-300 px-1 py-0.2 rounded text-[10px]" title="Canto Ancho Derecho">
                                    A2: {piece.edge_W2}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>

        {/* Footer del Modal con Acciones */}
        <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between shrink-0 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={selectedIndices.size === 0}
            onClick={handleConfirmImport}
            className={`px-5 py-2.5 rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all cursor-pointer ${
              selectedIndices.size > 0
                ? 'bg-amber-600 hover:bg-amber-500 text-white hover:shadow-lg active:scale-95'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>
              Importar {selectedIndices.size} Piezas ({totalUnits} unid.) al Despiece
            </span>
          </button>
        </div>

      </div>
    </div>
  );
}
