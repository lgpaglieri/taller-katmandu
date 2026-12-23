import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Maximize2, 
  RotateCw, 
  Layers, 
  Scissors, 
  Printer, 
  X, 
  Sparkles, 
  CheckCircle, 
  AlertTriangle,
  Info,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Move,
  Magnet,
  RotateCcw,
  Save
} from 'lucide-react';
import {
  optimizeCutlist,
  isPieceExcludedFromCutPlan,
  getPieceExclusionLabel
} from '../utils/cutOptimizer';
import { escapeHtml } from '../utils/formatters';

const PIECE_COLORS = [
  '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', 
  '#06b6d4', '#f97316', '#6366f1', '#14b8a6', '#eab308'
];

export default function CutOptimizerModal({ 
  furnitureTitle, 
  cutlist = [], 
  materials = [],
  initialLayout = null,
  onSaveLayout = null,
  onClose 
}) {
  const [sheetWidth, setSheetWidth] = useState(() => initialLayout?.sheetWidth ?? 2750);
  const [sheetHeight, setSheetHeight] = useState(() => initialLayout?.sheetHeight ?? 1830);
  const [kerf, setKerf] = useState(() => initialLayout?.kerf ?? 4);
  const [trimMargin, setTrimMargin] = useState(() => initialLayout?.trimMargin ?? 10);
  const [allowRotation, setAllowRotation] = useState(() => (
    initialLayout?.allowRotation !== undefined ? Boolean(initialLayout.allowRotation) : true
  ));
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [showStrategies, setShowStrategies] = useState(false);
  const [rotationOverrides, setRotationOverrides] = useState(() => (
    initialLayout?.rotationOverrides && typeof initialLayout.rotationOverrides === 'object'
      ? initialLayout.rotationOverrides
      : {}
  ));
  const [tableTab, setTableTab] = useState('all'); // 'all' | 'sheet'
  const [selectedMaterialFilter, setSelectedMaterialFilter] = useState('all'); // 'all' o nombre de melamina

  // Estado de edición interactiva 2D (arrastrar / rotar / acomodar piezas en el croquis)
  const svgRef = useRef(null);
  const [manualPlacements, setManualPlacements] = useState(() => (
    initialLayout?.manualPlacements && typeof initialLayout.manualPlacements === 'object'
      ? initialLayout.manualPlacements
      : {}
  ));
  const [selectedPieceId, setSelectedPieceId] = useState(null);
  const [dragState, setDragState] = useState(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [saveStatus, setSaveStatus] = useState(initialLayout ? 'saved' : 'idle'); // 'idle' | 'saving' | 'saved' | 'error'

  const numericSheetW = Number(sheetWidth) || 2750;
  const numericSheetH = Number(sheetHeight) || 1830;
  const numericKerf = Number(kerf) || 4;
  const numericTrim = Number(trimMargin) || 10;

  // Ejecutar optimización multi-estrategia y multi-material
  const result = useMemo(() => {
    return optimizeCutlist({
      sheetWidth: numericSheetW,
      sheetHeight: numericSheetH,
      kerf: numericKerf,
      trimMargin: numericTrim,
      allowRotation,
      rotationOverrides,
      pieces: cutlist
    });
  }, [numericSheetW, numericSheetH, numericKerf, numericTrim, allowRotation, rotationOverrides, cutlist]);

  // Si cambian los parámetros base o el despiece DESPUÉS de cargar el croquis guardado, reiniciar acomodos manuales
  const isFirstResultRef = useRef(true);
  useEffect(() => {
    if (isFirstResultRef.current) {
      isFirstResultRef.current = false;
      return;
    }
    setManualPlacements({});
    setSelectedPieceId(null);
    setDragState(null);
  }, [result]);

  // Payload persistible del croquis 2D
  const layoutPayload = useMemo(() => ({
    sheetWidth: numericSheetW,
    sheetHeight: numericSheetH,
    kerf: numericKerf,
    trimMargin: numericTrim,
    allowRotation,
    rotationOverrides,
    manualPlacements
  }), [numericSheetW, numericSheetH, numericKerf, numericTrim, allowRotation, rotationOverrides, manualPlacements]);

  const lastSavedJsonRef = useRef(JSON.stringify({
    sheetWidth: Number(initialLayout?.sheetWidth ?? 2750) || 2750,
    sheetHeight: Number(initialLayout?.sheetHeight ?? 1830) || 1830,
    kerf: Number(initialLayout?.kerf ?? 4) || 4,
    trimMargin: Number(initialLayout?.trimMargin ?? 10) || 10,
    allowRotation: initialLayout?.allowRotation !== undefined ? Boolean(initialLayout.allowRotation) : true,
    rotationOverrides: initialLayout?.rotationOverrides && typeof initialLayout.rotationOverrides === 'object' ? initialLayout.rotationOverrides : {},
    manualPlacements: initialLayout?.manualPlacements && typeof initialLayout.manualPlacements === 'object' ? initialLayout.manualPlacements : {}
  }));
  const saveTimerRef = useRef(null);

  const persistLayoutNow = async (payloadToSave = layoutPayload) => {
    if (!onSaveLayout) return;
    const serialized = JSON.stringify(payloadToSave);
    if (serialized === lastSavedJsonRef.current) return;
    setSaveStatus('saving');
    try {
      await onSaveLayout(payloadToSave);
      lastSavedJsonRef.current = serialized;
      setSaveStatus('saved');
    } catch (err) {
      console.error('Error guardando croquis 2D:', err);
      setSaveStatus('error');
    }
  };

  // Guardado automático con pequeño debounce al soltar piezas o modificar ajustes
  useEffect(() => {
    if (!onSaveLayout || dragState) return;
    const serialized = JSON.stringify(layoutPayload);
    if (serialized === lastSavedJsonRef.current) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistLayoutNow(layoutPayload);
    }, 350);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [layoutPayload, dragState, onSaveLayout]);

  // Al cerrar el modal, asegurar que cualquier cambio pendiente quede guardado en la base de datos
  const handleSafeClose = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (onSaveLayout) {
      await persistLayoutNow(layoutPayload);
    }
    onClose();
  };

  // Aplicar posiciones/rotaciones manuales sobre las placas optimizadas
  const effectiveSheets = useMemo(() => {
    if (!result.sheets || result.sheets.length === 0) return [];
    const hasManual = Object.keys(manualPlacements).length > 0;
    if (!hasManual) {
      return result.sheets.map(s => ({ ...s, hasManualChanges: false }));
    }

    const cloned = result.sheets.map(s => ({
      ...s,
      placedPieces: [],
      freeRects: s.freeRects || [],
      hasManualChanges: false
    }));
    const byIndex = new Map(cloned.map(s => [s.index, s]));

    result.sheets.forEach(origSheet => {
      origSheet.placedPieces.forEach(p => {
        const ov = manualPlacements[p.id];
        const targetIdx = ov?.sheetIndex ?? origSheet.index;
        const targetSheet = byIndex.get(targetIdx) || byIndex.get(origSheet.index);
        if (!targetSheet) return;

        if (ov) {
          targetSheet.hasManualChanges = true;
          const sourceSheet = byIndex.get(origSheet.index);
          if (sourceSheet && sourceSheet.index !== targetSheet.index) {
            sourceSheet.hasManualChanges = true;
          }
        }

        targetSheet.placedPieces.push(
          ov
            ? {
                ...p,
                x: ov.x,
                y: ov.y,
                placedWidth: ov.placedWidth,
                placedHeight: ov.placedHeight,
                isRotated: ov.isRotated,
                isManual: true
              }
            : { ...p, isManual: false }
        );
      });
    });

    const sheetArea = Math.max(1, numericSheetW * numericSheetH);
    cloned.forEach(s => {
      if (s.hasManualChanges) {
        s.freeRects = [];
        const usedArea = s.placedPieces.reduce((sum, p) => sum + (p.placedWidth * p.placedHeight), 0);
        s.usedPercentage = Math.round((usedArea / sheetArea) * 1000) / 10;
      }
    });

    return cloned;
  }, [result.sheets, manualPlacements, numericSheetW, numericSheetH]);

  // Placas visibles según el filtro de melamina seleccionado
  const visibleSheets = useMemo(() => {
    if (!effectiveSheets || effectiveSheets.length === 0) return [];
    if (selectedMaterialFilter === 'all') return effectiveSheets;
    return effectiveSheets.filter(s => s.material === selectedMaterialFilter);
  }, [effectiveSheets, selectedMaterialFilter]);

  // Asegurar que el índice de placa seleccionada sea válido si cambia el filtro o la cantidad de placas
  useEffect(() => {
    if (visibleSheets.length > 0 && selectedSheetIndex >= visibleSheets.length) {
      setSelectedSheetIndex(0);
    }
  }, [visibleSheets.length, selectedSheetIndex]);

  // Métricas del material seleccionado actualmente (si está filtrado)
  const currentMaterialGroup = useMemo(() => {
    if (!result.materialGroups) return null;
    if (selectedMaterialFilter === 'all') return null;
    return result.materialGroups.find(g => g.material === selectedMaterialFilter);
  }, [result.materialGroups, selectedMaterialFilter]);

  const currentSheet = visibleSheets[selectedSheetIndex] || visibleSheets[0] || effectiveSheets[0];
  const hasManualLayout = Object.keys(manualPlacements).length > 0;

  // Pieza seleccionada actualmente en la placa visible
  const selectedPiece = useMemo(() => {
    if (!currentSheet || !selectedPieceId) return null;
    return currentSheet.placedPieces.find(p => p.id === selectedPieceId) || null;
  }, [currentSheet, selectedPieceId]);

  // Detectar piezas superpuestas en la placa actual
  const overlappingPieceIds = useMemo(() => {
    const ids = new Set();
    if (!currentSheet?.placedPieces) return ids;
    const list = currentSheet.placedPieces;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const overlaps =
          a.x < b.x + b.placedWidth &&
          a.x + a.placedWidth > b.x &&
          a.y < b.y + b.placedHeight &&
          a.y + a.placedHeight > b.y;
        if (overlaps) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [currentSheet]);

  // Placas del mismo material que la placa actual (para mover piezas entre placas)
  const sameMaterialSheets = useMemo(() => {
    if (!currentSheet) return [];
    return effectiveSheets.filter(s => s.material === currentSheet.material);
  }, [effectiveSheets, currentSheet]);

  // Conversión precisa de coordenadas de pantalla (mouse/touch) a milímetros del SVG
  const clientToSvgCoords = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  };

  // Limita y aplica imán (bordes de refilado + piezas vecinas + espesor de sierra)
  const computeSnappedPosition = (rawX, rawY, piece, otherPieces) => {
    const minX = numericTrim;
    const maxX = Math.max(minX, numericSheetW - numericTrim - piece.placedWidth);
    const minY = numericTrim;
    const maxY = Math.max(minY, numericSheetH - numericTrim - piece.placedHeight);

    let x = Math.min(maxX, Math.max(minX, rawX));
    let y = Math.min(maxY, Math.max(minY, rawY));
    let guideX = null;
    let guideY = null;

    if (snapEnabled) {
      const SNAP_THRESHOLD = 32; // mm
      const xCandidates = [
        { pos: minX, guide: minX },
        { pos: maxX, guide: numericSheetW - numericTrim }
      ];
      const yCandidates = [
        { pos: minY, guide: minY },
        { pos: maxY, guide: numericSheetH - numericTrim }
      ];

      otherPieces.forEach(o => {
        xCandidates.push(
          { pos: o.x + o.placedWidth + numericKerf, guide: o.x + o.placedWidth + numericKerf },
          { pos: o.x - numericKerf - piece.placedWidth, guide: o.x - numericKerf },
          { pos: o.x, guide: o.x },
          { pos: o.x + o.placedWidth - piece.placedWidth, guide: o.x + o.placedWidth }
        );
        yCandidates.push(
          { pos: o.y + o.placedHeight + numericKerf, guide: o.y + o.placedHeight + numericKerf },
          { pos: o.y - numericKerf - piece.placedHeight, guide: o.y - numericKerf },
          { pos: o.y, guide: o.y },
          { pos: o.y + o.placedHeight - piece.placedHeight, guide: o.y + o.placedHeight }
        );
      });

      let bestDx = SNAP_THRESHOLD + 1;
      xCandidates.forEach(c => {
        if (c.pos < minX - 0.5 || c.pos > maxX + 0.5) return;
        const d = Math.abs(x - c.pos);
        if (d < bestDx) {
          bestDx = d;
          x = Math.min(maxX, Math.max(minX, c.pos));
          guideX = c.guide;
        }
      });

      let bestDy = SNAP_THRESHOLD + 1;
      yCandidates.forEach(c => {
        if (c.pos < minY - 0.5 || c.pos > maxY + 0.5) return;
        const d = Math.abs(y - c.pos);
        if (d < bestDy) {
          bestDy = d;
          y = Math.min(maxY, Math.max(minY, c.pos));
          guideY = c.guide;
        }
      });
    }

    return { x: Math.round(x), y: Math.round(y), guideX, guideY };
  };

  const lastTouchTapRef = useRef({ pieceId: null, time: 0 });

  // Inicio de arrastre de una pieza (mouse o touch) + doble toque en pantallas táctiles para girar 90°
  const handlePiecePointerDown = (e, piece) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    if (e.pointerType === 'touch') {
      const now = Date.now();
      if (lastTouchTapRef.current.pieceId === piece.id && now - lastTouchTapRef.current.time < 320) {
        lastTouchTapRef.current = { pieceId: null, time: 0 };
        setSelectedPieceId(piece.id);
        setDragState(null);
        handleRotateSelectedPiece(piece);
        return;
      }
      lastTouchTapRef.current = { pieceId: piece.id, time: now };
    }

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
    const pt = clientToSvgCoords(e.clientX, e.clientY);
    setSelectedPieceId(piece.id);
    setDragState({
      pieceId: piece.id,
      sheetIndex: currentSheet.index,
      offsetX: pt.x - piece.x,
      offsetY: pt.y - piece.y,
      guideX: null,
      guideY: null
    });
  };

  // Doble clic con mouse para girar 90° en el lugar
  const handlePieceDoubleClick = (e, piece) => {
    e.stopPropagation();
    setDragState(null);
    setSelectedPieceId(piece.id);
    handleRotateSelectedPiece(piece);
  };

  // Movimiento continuo en el SVG
  const handleSvgPointerMove = (e) => {
    if (!dragState || !currentSheet) return;
    const piece = currentSheet.placedPieces.find(p => p.id === dragState.pieceId);
    if (!piece) return;

    const pt = clientToSvgCoords(e.clientX, e.clientY);
    const rawX = pt.x - dragState.offsetX;
    const rawY = pt.y - dragState.offsetY;
    const others = currentSheet.placedPieces.filter(p => p.id !== piece.id);
    const snapped = computeSnappedPosition(rawX, rawY, piece, others);

    setManualPlacements(prev => ({
      ...prev,
      [piece.id]: {
        x: snapped.x,
        y: snapped.y,
        placedWidth: piece.placedWidth,
        placedHeight: piece.placedHeight,
        isRotated: piece.isRotated,
        sheetIndex: currentSheet.index
      }
    }));

    if (dragState.guideX !== snapped.guideX || dragState.guideY !== snapped.guideY) {
      setDragState(prev => prev ? { ...prev, guideX: snapped.guideX, guideY: snapped.guideY } : null);
    }
  };

  const handleSvgPointerUp = () => {
    if (dragState) {
      setDragState(null);
    }
  };

  // Actualizar posición exacta por coordenadas o flechas
  const updatePieceManualPosition = (piece, newX, newY) => {
    if (!currentSheet || !piece) return;
    const minX = numericTrim;
    const maxX = Math.max(minX, numericSheetW - numericTrim - piece.placedWidth);
    const minY = numericTrim;
    const maxY = Math.max(minY, numericSheetH - numericTrim - piece.placedHeight);
    const clampedX = Math.round(Math.min(maxX, Math.max(minX, Number(newX) || 0)));
    const clampedY = Math.round(Math.min(maxY, Math.max(minY, Number(newY) || 0)));

    setManualPlacements(prev => ({
      ...prev,
      [piece.id]: {
        x: clampedX,
        y: clampedY,
        placedWidth: piece.placedWidth,
        placedHeight: piece.placedHeight,
        isRotated: piece.isRotated,
        sheetIndex: currentSheet.index
      }
    }));
  };

  // Rotar 90° la pieza seleccionada directamente en el croquis 2D
  const handleRotateSelectedPiece = (piece = selectedPiece) => {
    if (!piece || !currentSheet) return;
    const newW = piece.placedHeight;
    const newH = piece.placedWidth;
    const usableW = numericSheetW - numericTrim * 2;
    const usableH = numericSheetH - numericTrim * 2;
    if (newW > usableW || newH > usableH) {
      alert(`La pieza rotada (${newW} × ${newH} mm) supera el área útil de la placa (${usableW} × ${usableH} mm).`);
      return;
    }
    const maxX = Math.max(numericTrim, numericSheetW - numericTrim - newW);
    const maxY = Math.max(numericTrim, numericSheetH - numericTrim - newH);
    const clampedX = Math.round(Math.min(maxX, Math.max(numericTrim, piece.x)));
    const clampedY = Math.round(Math.min(maxY, Math.max(numericTrim, piece.y)));

    setManualPlacements(prev => ({
      ...prev,
      [piece.id]: {
        x: clampedX,
        y: clampedY,
        placedWidth: newW,
        placedHeight: newH,
        isRotated: !piece.isRotated,
        sheetIndex: currentSheet.index
      }
    }));
  };

  // Mover pieza seleccionada a otra placa del mismo material
  const handleMovePieceToSheet = (piece, targetSheetIndex) => {
    if (!piece || !targetSheetIndex) return;
    const targetNum = Number(targetSheetIndex);
    setManualPlacements(prev => ({
      ...prev,
      [piece.id]: {
        x: numericTrim,
        y: numericTrim,
        placedWidth: piece.placedWidth,
        placedHeight: piece.placedHeight,
        isRotated: piece.isRotated,
        sheetIndex: targetNum
      }
    }));
    const visIdx = visibleSheets.findIndex(s => s.index === targetNum);
    if (visIdx >= 0) setSelectedSheetIndex(visIdx);
  };

  const handleResetManualLayout = () => {
    setManualPlacements({});
    setDragState(null);
  };

  // Atajos de teclado cuando hay una pieza seleccionada (flechas para mover, R para rotar, Esc para deseleccionar)
  const keyActionRef = useRef(null);
  keyActionRef.current = (e) => {
    if (!selectedPiece) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const step = e.shiftKey ? 1 : 10;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updatePieceManualPosition(selectedPiece, selectedPiece.x - step, selectedPiece.y);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updatePieceManualPosition(selectedPiece, selectedPiece.x + step, selectedPiece.y);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updatePieceManualPosition(selectedPiece, selectedPiece.x, selectedPiece.y - step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      updatePieceManualPosition(selectedPiece, selectedPiece.x, selectedPiece.y + step);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      handleRotateSelectedPiece(selectedPiece);
    } else if (e.key === 'Escape') {
      setSelectedPieceId(null);
    }
  };

  useEffect(() => {
    if (!selectedPieceId) return;
    const onKeyDown = (e) => keyActionRef.current?.(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPieceId]);

  // Verifica si una pieza particular tiene permitido el giro por veta
  const isPieceRotationAllowed = (origIdx) => {
    if (rotationOverrides && rotationOverrides[origIdx] !== undefined) {
      return Boolean(rotationOverrides[origIdx]);
    }
    const piece = cutlist[origIdx];
    const hasGrain = piece?.grain && /veta|largo/i.test(piece.grain);
    return allowRotation && !hasGrain;
  };

  // Alterna el permiso de giro de una pieza individual
  const togglePieceRotation = (origIdx) => {
    setRotationOverrides(prev => {
      const current = isPieceRotationAllowed(origIdx);
      return {
        ...prev,
        [origIdx]: !current
      };
    });
  };

  // Acciones rápidas para todas las piezas
  const handleAllowAllRotations = () => {
    const next = {};
    cutlist.forEach((_, idx) => {
      next[idx] = true;
    });
    setRotationOverrides(next);
  };

  const handleLockAllRotations = () => {
    const next = {};
    cutlist.forEach((_, idx) => {
      next[idx] = false;
    });
    setRotationOverrides(next);
  };

  const handleResetRotations = () => {
    setRotationOverrides({});
  };

  const hasCustomOverrides = Object.keys(rotationOverrides).length > 0;

  const handlePrintA4 = (printAll = false) => {
    const sheetsToPrint = (printAll ? visibleSheets : [currentSheet]).filter(Boolean);
    if (!sheetsToPrint || sheetsToPrint.length === 0) return;

    const existingFrame = document.getElementById('print-cutting-map-iframe');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'print-cutting-map-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow.document;

    const generateSheetHtml = (sheet, sheetIdx, totalSheets) => {
      const piecesSvg = sheet.placedPieces.map((p, idx) => {
        const isSmall = p.placedWidth < 220 || p.placedHeight < 120;
        return `
          <g>
            <rect
              x="${p.x}"
              y="${p.y}"
              width="${p.placedWidth}"
              height="${p.placedHeight}"
              fill="#ffffff"
              stroke="#000000"
              stroke-width="3"
            />
            ${!isSmall ? `
              <text
                x="${p.x + p.placedWidth / 2}"
                y="${p.y + p.placedHeight / 2 - 14}"
                fill="#000000"
                font-size="30"
                font-weight="900"
                text-anchor="middle"
                dominant-baseline="middle"
                font-family="sans-serif"
              >
                #${idx + 1} - ${escapeHtml(p.name)}
              </text>
              <text
                x="${p.x + p.placedWidth / 2}"
                y="${p.y + p.placedHeight / 2 + 20}"
                fill="#000000"
                font-size="24"
                font-weight="bold"
                text-anchor="middle"
                dominant-baseline="middle"
                font-family="monospace"
              >
                ${p.length} x ${p.width} mm ${p.isRotated ? '[ROTADA 90°]' : ''}
              </text>
            ` : `
              <text
                x="${p.x + p.placedWidth / 2}"
                y="${p.y + p.placedHeight / 2}"
                fill="#000000"
                font-size="22"
                font-weight="bold"
                text-anchor="middle"
                dominant-baseline="middle"
                font-family="monospace"
              >
                #${idx + 1}: ${p.length}x${p.width}
              </text>
            `}
          </g>
        `;
      }).join('');

      const freeSvg = sheet.freeRects.map((free) => {
        return `
          <g>
            <rect
              x="${free.x}"
              y="${free.y}"
              width="${free.width}"
              height="${free.height}"
              fill="#fafafa"
              stroke="#777777"
              stroke-width="1.5"
              stroke-dasharray="6 6"
            />
            ${free.width > 280 && free.height > 160 ? `
              <text
                x="${free.x + free.width / 2}"
                y="${free.y + free.height / 2}"
                fill="#555555"
                font-size="24"
                font-weight="bold"
                text-anchor="middle"
                dominant-baseline="middle"
                font-family="sans-serif"
              >
                SOBRANTE (${Math.round(free.width)} x ${Math.round(free.height)})
              </text>
            ` : ''}
          </g>
        `;
      }).join('');

      const tableRows = sheet.placedPieces.map((p, idx) => `
        <tr style="border-bottom: 1px solid #000000;">
          <td style="padding: 2px 4px; text-align: center; font-weight: bold; border-right: 1px solid #000000; width: 28px;">#${idx + 1}</td>
          <td style="padding: 2px 6px; font-weight: bold; border-right: 1px solid #000000;">${escapeHtml(p.name)}</td>
          <td style="padding: 2px 6px; text-align: right; font-family: monospace; font-weight: bold; border-right: 1px solid #000000; width: 60px;">${Number(p.length) || 0} mm</td>
          <td style="padding: 2px 6px; text-align: right; font-family: monospace; font-weight: bold; border-right: 1px solid #000000; width: 60px;">${Number(p.width) || 0} mm</td>
          <td style="padding: 2px 4px; text-align: center; border-right: 1px solid #000000; width: 70px;">${p.isRotated ? 'Rotada 90°' : 'Directa'}</td>
          <td style="padding: 2px 6px; font-size: 8.5px; border-right: 1px solid #000000;">
            ${p.edge_L1 && p.edge_L1 !== 'No' ? `L1:${escapeHtml(p.edge_L1)} ` : ''}
            ${p.edge_L2 && p.edge_L2 !== 'No' ? `L2:${escapeHtml(p.edge_L2)} ` : ''}
            ${p.edge_W1 && p.edge_W1 !== 'No' ? `A1:${escapeHtml(p.edge_W1)} ` : ''}
            ${p.edge_W2 && p.edge_W2 !== 'No' ? `A2:${escapeHtml(p.edge_W2)}` : ''}
            ${(!p.edge_L1 || p.edge_L1 === 'No') && (!p.edge_L2 || p.edge_L2 === 'No') && (!p.edge_W1 || p.edge_W1 === 'No') && (!p.edge_W2 || p.edge_W2 === 'No') ? '-' : ''}
          </td>
          <td style="padding: 2px 4px; text-align: center; width: 36px;">
            <div style="width: 11px; height: 11px; border: 1.5px solid #000000; margin: 0 auto;"></div>
          </td>
        </tr>
      `).join('');

      return `
        <div style="width: 100%; box-sizing: border-box; page-break-after: always; padding: 4mm 6mm; background: #ffffff; color: #000000; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
          
          <!-- Encabezado compacto -->
          <div style="border-bottom: 2px solid #000000; padding-bottom: 3px; margin-bottom: 5px; display: flex; justify-content: space-between; align-items: flex-end;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <img src="${escapeHtml(window.location.origin)}/logo-kmnd-mark.png" alt="KMND" style="width: 30px; height: 30px; object-fit: contain;" />
              <div>
                <span style="font-size: 13px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; display: block;">
                  TALLER KATMANDÚ (KMND) • MAPA DE CORTE EN BANCO / SIERRA
                </span>
                <span style="font-size: 11px; font-weight: 800; text-transform: uppercase;">
                  Mueble / Trabajo: ${escapeHtml(furnitureTitle || 'Producción de Taller')}
                </span>
              </div>
            </div>
            <div style="text-align: right;">
              <span style="font-size: 12px; font-weight: 900; border: 2px solid #000000; padding: 1px 6px; display: inline-block;">
                PLACA ${sheet.index} DE ${result.sheetCount} • ${escapeHtml((sheet.material || 'Melamina').toUpperCase())}
              </span>
              <div style="font-size: 9px; font-weight: bold; margin-top: 2px;">
                Medidas: ${sheetWidth} x ${sheetHeight} mm • Refilado: ${trimMargin} mm • Disco: ${kerf} mm • Aprovechamiento: ${sheet.usedPercentage}%
              </div>
            </div>
          </div>

          <!-- Diagrama SVG Monocromático -->
          <div style="border: 2px solid #000000; width: 100%; box-sizing: border-box; background: #ffffff; margin-bottom: 6px; padding: 2px;">
            <svg viewBox="0 0 ${sheetWidth} ${sheetHeight}" style="width: 100%; height: auto; max-height: 400px; display: block; background: #ffffff;">
              <rect x="0" y="0" width="${sheetWidth}" height="${sheetHeight}" fill="#ffffff" stroke="#000000" stroke-width="4" />
              <rect x="${trimMargin}" y="${trimMargin}" width="${sheet.usableWidth}" height="${sheet.usableHeight}" fill="#ffffff" stroke="#000000" stroke-width="2" stroke-dasharray="16 16" />
              ${freeSvg}
              ${piecesSvg}
            </svg>
          </div>

          <!-- Tabla de despiece de esta placa -->
          <div style="border: 1px solid #000000; margin-top: 4px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 9px; text-align: left;">
              <thead style="background: #f1f5f9; border-bottom: 2px solid #000000; font-weight: 900; text-transform: uppercase; font-size: 8.5px;">
                <tr>
                  <th style="padding: 2px 4px; text-align: center; border-right: 1px solid #000000;">#</th>
                  <th style="padding: 2px 6px; border-right: 1px solid #000000;">Pieza a Cortar</th>
                  <th style="padding: 2px 6px; text-align: right; border-right: 1px solid #000000;">Largo</th>
                  <th style="padding: 2px 6px; text-align: right; border-right: 1px solid #000000;">Ancho</th>
                  <th style="padding: 2px 4px; text-align: center; border-right: 1px solid #000000;">Giro</th>
                  <th style="padding: 2px 6px; border-right: 1px solid #000000;">Tapacantos (L1 L2 A1 A2)</th>
                  <th style="padding: 2px 4px; text-align: center;">[✓] Cortada</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
          </div>

          <div style="font-size: 8px; color: #555555; display: flex; justify-content: space-between; margin-top: 4px; border-top: 1px solid #000000; padding-top: 2px;">
            <span>Taller Katmandú • Optimización 2D Guillotina para Escuadradora</span>
            <span>Placa ${sheetIdx + 1} de ${totalSheets} • ${sheet.placedPieces.length} piezas en esta placa</span>
          </div>

        </div>
      `;
    };

    const sheetsContent = sheetsToPrint.map((s) => generateSheetHtml(s, s.index - 1, result.sheetCount)).join('');

    iframeDoc.open();
    iframeDoc.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Mapa de Corte 2D - ${escapeHtml(furnitureTitle || 'Taller Katmandú')}</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 0 !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              background-color: #ffffff !important;
              color: #000000 !important;
              width: 100% !important;
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            * {
              box-sizing: border-box !important;
            }
          </style>
        </head>
        <body style="background-color: #ffffff; color: #000000; margin: 0; padding: 0;">
          ${sheetsContent}
        </body>
      </html>
    `);
    iframeDoc.close();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    setTimeout(() => {
      try {
        iframe.contentWindow.onafterprint = cleanup;
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.warn('Iframe print falló:', err);
        cleanup();
      } finally {
        setTimeout(cleanup, 60000);
      }
    }, 300);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[94dvh] overflow-y-auto overflow-x-hidden border border-slate-200 dark:border-slate-800 flex flex-col">
        
        {/* Cabecera del Modal */}
        <div className="bg-slate-900 text-white p-3.5 sm:p-5 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print sticky top-0 z-10 border-b border-amber-900/40">
          <div className="flex items-start justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-600 flex items-center justify-center shadow-md shrink-0">
                <Scissors className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
                    Optimizador 2D
                  </span>
                  <span className="text-[10px] sm:text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full border border-slate-700 whitespace-nowrap">
                    {cutlist.length - (result.excludedPieces?.length || 0)} en placas
                  </span>
                  {(result.excludedPieces?.length || 0) > 0 && (
                    <span className="text-[10px] sm:text-[11px] bg-amber-900/60 text-amber-200 px-2 py-0.5 rounded-full border border-amber-700/60 whitespace-nowrap">
                      {result.excludedPieces.length} fuera de corte
                    </span>
                  )}
                </div>
                <h2 className="text-sm sm:text-lg font-extrabold text-white leading-tight truncate">
                  {furnitureTitle || 'Corte de Mueble'}
                </h2>
              </div>
            </div>
            <button
              onClick={handleSafeClose}
              className="sm:hidden text-slate-300 hover:text-white bg-slate-800/80 rounded-lg w-8 h-8 flex items-center justify-center text-base font-bold cursor-pointer shrink-0"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Botón Imprimir Placa Actual */}
            {currentSheet && (
              <button
                onClick={() => handlePrintA4(false)}
                className="bg-[#bcbcba] hover:bg-[#d6d6d4] text-[#26211a] font-black text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md hover:shadow-lg transition-all active:scale-95 border-2 border-[#6d4023]"
                title="Imprimir plano de la placa actual en hoja A4 horizontal"
              >
                <Printer className="w-4 h-4 text-[#26211a] shrink-0" />
                <span>Imprimir Placa {currentSheet.index} (A4)</span>
              </button>
            )}

            {/* Botón Imprimir Todas las Placas si hay más de 1 */}
            {result.sheets.length > 1 && (
              <button
                onClick={() => handlePrintA4(true)}
                className="bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/60 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                title="Imprimir todas las placas (1 hoja por placa)"
              >
                <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {selectedMaterialFilter === 'all'
                    ? `Todas (${result.sheets.length})`
                    : `Placas ${selectedMaterialFilter} (${visibleSheets.length})`}
                </span>
              </button>
            )}

            <button
              onClick={handleSafeClose}
              className="hidden sm:inline-block text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 flex-1">
          
          {/* Barra de Ajustes del Optimizador */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs no-print">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Largo Placa (mm)
              </label>
              <input
                type="number"
                min="500"
                step="50"
                value={sheetWidth}
                onChange={(e) => setSheetWidth(e.target.value)}
                className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Ancho Placa (mm)
              </label>
              <input
                type="number"
                min="500"
                step="50"
                value={sheetHeight}
                onChange={(e) => setSheetHeight(e.target.value)}
                className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Espesor Sierra (mm)
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={kerf}
                onChange={(e) => setKerf(e.target.value)}
                className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 font-bold text-center"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Refilado Borde (mm)
              </label>
              <input
                type="number"
                min="0"
                max="50"
                value={trimMargin}
                onChange={(e) => setTrimMargin(e.target.value)}
                className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 font-bold text-center"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className={`flex items-center gap-2 cursor-pointer p-2 rounded-lg border font-bold transition-all ${
                allowRotation
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}>
                <input
                  type="checkbox"
                  checked={allowRotation}
                  onChange={(e) => setAllowRotation(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 rounded"
                />
                <RotateCw className={`w-3.5 h-3.5 ${allowRotation ? 'text-amber-600' : 'text-slate-400'}`} />
                Girar Piezas sin Veta (90°)
              </label>
              {allowRotation && result.rotatedCount !== undefined && (
                <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-1 font-semibold">
                  ✓ {result.rotatedCount} piezas giradas
                  {result.grainLockedCount > 0 && ` · ${result.grainLockedCount} bloqueadas por veta`}
                </p>
              )}
            </div>
          </div>

          {/* Selector / Filtro por Tipo de Melamina */}
          {result.availableMaterials && result.availableMaterials.length > 1 && (
            <div className="bg-amber-500/10 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-800/60 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Melaminas Detectadas ({result.availableMaterials.length}):
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { setSelectedMaterialFilter('all'); setSelectedSheetIndex(0); }}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    selectedMaterialFilter === 'all'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Todas ({result.sheetCount} placas)
                </button>
                {result.materialGroups && result.materialGroups.map((g, gIdx) => (
                  <button
                    key={gIdx}
                    onClick={() => { setSelectedMaterialFilter(g.material); setSelectedSheetIndex(0); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                      selectedMaterialFilter === g.material
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{g.material}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      selectedMaterialFilter === g.material ? 'bg-amber-700 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}>
                      {g.sheetCount} {g.sheetCount === 1 ? 'placa' : 'placas'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tarjetas de Métricas de Aprovechamiento */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/50">
              <span className="text-[10px] text-amber-800 dark:text-amber-400 font-bold uppercase block">
                {currentMaterialGroup ? `Placas (${currentMaterialGroup.material})` : 'Placas Necesarias'}
              </span>
              <span className="text-2xl font-black text-amber-700 dark:text-amber-300">
                {currentMaterialGroup ? currentMaterialGroup.sheetCount : result.sheetCount} {(currentMaterialGroup ? currentMaterialGroup.sheetCount : result.sheetCount) === 1 ? 'placa' : 'placas'}
              </span>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {sheetWidth} x {sheetHeight} mm
              </span>
            </div>

            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/50">
              <span className="text-[10px] text-emerald-800 dark:text-emerald-400 font-bold uppercase block">
                Aprovechamiento
              </span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {currentMaterialGroup ? currentMaterialGroup.efficiencyPercent : result.efficiencyPercent}%
              </span>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {currentMaterialGroup ? currentMaterialGroup.totalPiecesArea : result.totalPiecesArea} m² de piezas
              </span>
            </div>

            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-800/50">
              <span className="text-[10px] text-rose-800 dark:text-rose-400 font-bold uppercase block">
                Merma / Desperdicio
              </span>
              <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
                {currentMaterialGroup ? currentMaterialGroup.wastePercent : result.wastePercent}%
              </span>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {currentMaterialGroup ? currentMaterialGroup.wasteArea : result.wasteArea} m² sobrante
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase block">
                Retazos Recuperables
              </span>
              <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
                {currentMaterialGroup ? currentMaterialGroup.usefulScraps.length : result.usefulScraps.length}
              </span>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Mayores a 400x300 mm
              </span>
            </div>

          </div>

          {/* Navegación entre Placas */}
          {visibleSheets.length > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print bg-slate-100 dark:bg-slate-800 p-2 rounded-xl">
              <div className="flex flex-wrap items-center gap-1">
                {visibleSheets.map((s, idx) => (
                  <button
                    key={s.index}
                    onClick={() => setSelectedSheetIndex(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      selectedSheetIndex === idx
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <span>Placa {s.index}</span>
                    <span className="text-[10px] font-normal opacity-85">
                      · {s.material} ({s.placedPieces.length} un.)
                    </span>
                  </button>
                ))}
              </div>
              <div className="text-xs font-semibold text-slate-500 text-right">
                Placa {currentSheet?.index || 1} de {result.sheetCount}
                {currentSheet?.material && ` (${currentSheet.material})`}
              </div>
            </div>
          )}

          {/* Aviso de piezas excluidas del plano de corte (madera maciza / no melamina) */}
          {result.excludedPieces && result.excludedPieces.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/70 p-3.5 rounded-xl flex items-start gap-2.5 text-xs no-print">
              <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  {result.excludedPieces.length} {result.excludedPieces.length === 1 ? 'pieza excluida' : 'piezas excluidas'} de los planos de corte 2D ({result.excludedUnitsCount} un. — no son placa/melamina):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.excludedPieces.map((ep) => (
                    <span
                      key={ep.originalIndex}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span>{ep.name}</span>
                      <span className="text-slate-400 font-mono">({ep.qty}× {ep.length}×{ep.width})</span>
                      <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">· {ep.material || ep.exclusionLabel}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Estado vacío si todas las piezas están excluidas del plano de corte */}
          {!currentSheet && (
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-2">
              <Layers className="w-8 h-8 text-amber-600 mx-auto opacity-75" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                No hay piezas de melamina / placa para optimizar en corte 2D
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Todas las piezas de este despiece están marcadas fuera de plano de corte (ej. madera maciza u otro material). Podés revisarlas abajo en la tabla.
              </p>
            </div>
          )}

          {/* DIAGRAMA VISUAL DE CORTE EN SVG (Visualizador 2D) */}
          {currentSheet && (
            <div className="space-y-2" id="printable-cutting-map">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Esquema de Corte - Placa {currentSheet.index} de {result.sheetCount}
                  </span>
                  <span className="bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-2 py-0.5 rounded font-black text-[11px] flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    {currentSheet.material || 'Melamina'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({sheetWidth} x {sheetHeight} mm)
                  </span>
                  {currentSheet.hasManualChanges && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                      Acomodado manual
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] no-print">
                  <button
                    type="button"
                    onClick={() => setSnapEnabled(s => !s)}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                      snapEnabled
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                    title="Imán automático a bordes de placa y piezas vecinas respetando el espesor de sierra"
                  >
                    <Magnet className="w-3.5 h-3.5" />
                    <span>Imán ({numericKerf}mm): {snapEnabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {hasManualLayout && (
                    <button
                      type="button"
                      onClick={handleResetManualLayout}
                      className="px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 transition-colors"
                      title="Volver a la distribución calculada automáticamente por el optimizador"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restablecer croquis</span>
                    </button>
                  )}

                  <span className="italic hidden md:inline">Punteado = refilado {trimMargin} mm</span>
                </div>
              </div>

              <div className="relative">
                {/* Aviso flotante de superposición (overlay absoluto: nunca desplaza el croquis 2D) */}
                {overlappingPieceIds.size > 0 && (
                  <div className="absolute top-3 right-3 z-10 pointer-events-none bg-rose-600/95 text-white px-3 py-1.5 rounded-lg shadow-lg border border-rose-300/60 text-xs font-bold flex items-center gap-1.5 no-print">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{overlappingPieceIds.size} pieza(s) superpuestas</span>
                  </div>
                )}

                <div className="w-full bg-slate-900 rounded-xl p-2.5 sm:p-4 border border-slate-700 shadow-inner overflow-x-auto block sm:flex sm:justify-center">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${numericSheetW} ${numericSheetH}`}
                  onPointerMove={handleSvgPointerMove}
                  onPointerUp={handleSvgPointerUp}
                  onPointerCancel={handleSvgPointerUp}
                  onPointerDown={() => setSelectedPieceId(null)}
                  className="w-full max-h-[480px] object-contain rounded select-none"
                  style={{ minWidth: '600px', backgroundColor: '#1e293b', touchAction: dragState ? 'none' : 'pan-x pan-y' }}
                >
                  {/* Borde exterior de la placa */}
                  <rect
                    x="0"
                    y="0"
                    width={numericSheetW}
                    height={numericSheetH}
                    fill="#334155"
                    stroke="#475569"
                    strokeWidth="3"
                  />

                  {/* Área útil de corte (descontando refilado) */}
                  <rect
                    x={numericTrim}
                    y={numericTrim}
                    width={currentSheet.usableWidth}
                    height={currentSheet.usableHeight}
                    fill="#1e293b"
                    stroke="#64748b"
                    strokeWidth="2"
                    strokeDasharray="8 8"
                  />

                  {/* Espacios de retazos sobrantes (solo cuando no hay reacomodo manual en la placa) */}
                  {currentSheet.freeRects.map((free, fIdx) => (
                    <g key={`free-${fIdx}`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x={free.x}
                        y={free.y}
                        width={free.width}
                        height={free.height}
                        fill="#0f172a"
                        stroke="#334155"
                        strokeWidth="1.5"
                      />
                      {free.width > 300 && free.height > 180 && (
                        <text
                          x={free.x + (free.width / 2)}
                          y={free.y + (free.height / 2)}
                          fill="#64748b"
                          fontSize="28"
                          fontWeight="bold"
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          Sobrante ({Math.round(free.width)} x {Math.round(free.height)})
                        </text>
                      )}
                    </g>
                  ))}

                  {/* Piezas colocadas (la pieza seleccionada o arrastrada se dibuja arriba de todas) */}
                  {[...currentSheet.placedPieces]
                    .sort((a, b) => {
                      const aTop = a.id === dragState?.pieceId ? 2 : (a.id === selectedPieceId ? 1 : 0);
                      const bTop = b.id === dragState?.pieceId ? 2 : (b.id === selectedPieceId ? 1 : 0);
                      return aTop - bTop;
                    })
                    .map((p) => {
                      const color = PIECE_COLORS[p.originalIndex % PIECE_COLORS.length];
                      const isSmall = p.placedWidth < 300 || p.placedHeight < 150;
                      const isDragging = dragState?.pieceId === p.id;
                      const isSelected = selectedPieceId === p.id;
                      const isOverlapping = overlappingPieceIds.has(p.id);

                      return (
                        <g
                          key={p.id}
                          onPointerDown={(e) => handlePiecePointerDown(e, p)}
                          onDoubleClick={(e) => handlePieceDoubleClick(e, p)}
                          style={{
                            cursor: isDragging ? 'grabbing' : 'grab',
                            touchAction: 'none'
                          }}
                        >
                          {/* Rectángulo principal */}
                          <rect
                            x={p.x}
                            y={p.y}
                            width={p.placedWidth}
                            height={p.placedHeight}
                            fill={isOverlapping ? '#dc2626' : color}
                            stroke={
                              isOverlapping
                                ? '#fecaca'
                                : isDragging || isSelected
                                  ? '#fef08a'
                                  : '#ffffff'
                            }
                            strokeWidth={isOverlapping ? 7 : (isDragging || isSelected ? 6 : (p.isRotated ? 3.5 : 2))}
                            rx="4"
                            opacity={isDragging ? '0.98' : '0.9'}
                          />

                          {/* Borde diagonal extra para piezas giradas (indicador visual) */}
                          {p.isRotated && (
                            <>
                              <line
                                x1={p.x + 8} y1={p.y + 8}
                                x2={p.x + Math.min(36, p.placedWidth * 0.15)}
                                y2={p.y + Math.min(36, p.placedHeight * 0.15)}
                                stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.7"
                              />
                              <line
                                x1={p.x + Math.min(36, p.placedWidth * 0.15)} y1={p.y + 8}
                                x2={p.x + 8}
                                y2={p.y + Math.min(36, p.placedHeight * 0.15)}
                                stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.7"
                              />
                            </>
                          )}

                          {/* Etiqueta con Nombre y Medidas */}
                          {!isSmall ? (
                            <>
                              <text
                                x={p.x + (p.placedWidth / 2)}
                                y={p.y + (p.placedHeight / 2) - 18}
                                fill="#ffffff"
                                fontSize="32"
                                fontWeight="bold"
                                textAnchor="middle"
                                dominantBaseline="middle"
                                className="select-none pointer-events-none"
                                style={{ textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}
                              >
                                {p.name}
                              </text>
                              <text
                                x={p.x + (p.placedWidth / 2)}
                                y={p.y + (p.placedHeight / 2) + 20}
                                fill="#ffffff"
                                fontSize="26"
                                fontWeight="600"
                                textAnchor="middle"
                                dominantBaseline="middle"
                                className="select-none pointer-events-none"
                                style={{ textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}
                              >
                                {p.length} × {p.width} mm{p.isRotated ? ' ↻' : ''}
                              </text>
                            </>
                          ) : (
                            <text
                              x={p.x + (p.placedWidth / 2)}
                              y={p.y + (p.placedHeight / 2)}
                              fill="#ffffff"
                              fontSize="24"
                              fontWeight="bold"
                              textAnchor="middle"
                              dominantBaseline="middle"
                              className="select-none pointer-events-none"
                              style={{ textShadow: '0 2px 4px rgba(0,0,0,0.7)' }}
                            >
                              {p.length}×{p.width}{p.isRotated ? '↻' : ''}
                            </text>
                          )}

                          {/* Etiqueta viva de coordenadas mientras se arrastra */}
                          {isDragging && (
                            <g style={{ pointerEvents: 'none' }}>
                              <rect
                                x={p.x + 8}
                                y={Math.max(numericTrim + 4, p.y + 8)}
                                width="215"
                                height="34"
                                rx="6"
                                fill="#0f172a"
                                opacity="0.88"
                              />
                              <text
                                x={p.x + 18}
                                y={Math.max(numericTrim + 4, p.y + 8) + 23}
                                fill="#fde047"
                                fontSize="22"
                                fontWeight="bold"
                                fontFamily="monospace"
                              >
                                X:{Math.round(p.x)} Y:{Math.round(p.y)}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}

                  {/* Guías visuales de alineación del imán al arrastrar */}
                  {dragState && dragState.guideX !== null && (
                    <line
                      x1={dragState.guideX}
                      y1={numericTrim}
                      x2={dragState.guideX}
                      y2={numericSheetH - numericTrim}
                      stroke="#38bdf8"
                      strokeWidth="3"
                      strokeDasharray="14 10"
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                  {dragState && dragState.guideY !== null && (
                    <line
                      x1={numericTrim}
                      y1={dragState.guideY}
                      x2={numericSheetW - numericTrim}
                      y2={dragState.guideY}
                      stroke="#38bdf8"
                      strokeWidth="3"
                      strokeDasharray="14 10"
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                </svg>
                </div>
              </div>

              {/* Barra interactiva de controles de la pieza seleccionada (debajo del 2D para no desplazar el croquis) */}
              {selectedPiece ? (
                <div className="bg-slate-800 text-white px-3 py-2.5 rounded-xl border border-amber-500/40 flex flex-wrap items-center justify-between gap-2.5 text-xs no-print">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/60"
                      style={{ backgroundColor: PIECE_COLORS[selectedPiece.originalIndex % PIECE_COLORS.length] }}
                    ></span>
                    <div className="truncate">
                      <span className="font-black text-amber-300">{selectedPiece.name}</span>
                      <span className="text-slate-300 ml-2 font-mono text-[11px]">
                        {selectedPiece.placedWidth} × {selectedPiece.placedHeight} mm {selectedPiece.isRotated ? '(Rotada 90°)' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700">
                      <span className="text-[10px] font-bold text-slate-400">X:</span>
                      <input
                        type="number"
                        value={Math.round(selectedPiece.x)}
                        onChange={(e) => updatePieceManualPosition(selectedPiece, e.target.value, selectedPiece.y)}
                        className="w-16 bg-transparent text-white font-mono font-bold text-xs text-right focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500">mm</span>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700">
                      <span className="text-[10px] font-bold text-slate-400">Y:</span>
                      <input
                        type="number"
                        value={Math.round(selectedPiece.y)}
                        onChange={(e) => updatePieceManualPosition(selectedPiece, selectedPiece.x, e.target.value)}
                        className="w-16 bg-transparent text-white font-mono font-bold text-xs text-right focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500">mm</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRotateSelectedPiece(selectedPiece)}
                      className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                      title="Girar esta pieza 90° en el croquis (tecla R)"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Girar 90°</span>
                    </button>

                    {sameMaterialSheets.length > 1 && (
                      <select
                        value={currentSheet.index}
                        onChange={(e) => handleMovePieceToSheet(selectedPiece, e.target.value)}
                        className="bg-slate-900 text-slate-200 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold cursor-pointer"
                        title="Mover esta pieza a otra placa del mismo material"
                      >
                        {sameMaterialSheets.map(s => (
                          <option key={s.index} value={s.index}>
                            Placa {s.index}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedPieceId(null)}
                      className="text-slate-400 hover:text-white px-1.5 py-1 cursor-pointer font-bold"
                      title="Deseleccionar pieza (Esc)"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-100 dark:bg-slate-800/80 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 no-print">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Move className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Arrastrá cualquier pieza en el croquis 2D para acomodarla · <b>Doble clic</b> para girar 90° (clic simple para ajustar X/Y).
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    Teclado: Flechas (10mm) · Shift+Flechas (1mm) · R (Girar)
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Tabla de Piezas & Control de Giro por Veta */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTableTab('all')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    tableTab === 'all'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Todas las Piezas ({cutlist.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('sheet')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    tableTab === 'sheet'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Cortes en Placa {currentSheet ? currentSheet.index : 1} ({currentSheet?.placedPieces.length || 0})
                </button>
              </div>

              {/* Acciones rápidas para habilitar/deshabilitar giro */}
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-medium mr-1 hidden sm:inline">Giro:</span>
                <button
                  type="button"
                  onClick={handleAllowAllRotations}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 hover:text-amber-900 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer transition-colors"
                  title="Permitir que todas las piezas puedan girar libremente"
                >
                  Girar todas
                </button>
                <button
                  type="button"
                  onClick={handleLockAllRotations}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 hover:text-rose-900 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer transition-colors"
                  title="Bloquear el giro de todas las piezas"
                >
                  Bloquear todas
                </button>
                {hasCustomOverrides && (
                  <button
                    type="button"
                    onClick={handleResetRotations}
                    className="px-2 py-1 rounded bg-amber-50 border border-amber-300 text-amber-800 font-semibold cursor-pointer hover:bg-amber-100 transition-colors"
                    title="Restablecer el giro según la veta declarada originalmente"
                  >
                    Restablecer
                  </button>
                )}
              </div>
            </div>

            {tableTab === 'all' ? (
              // TABLA DE TODAS LAS PIEZAS CON CHECKBOX DE GIRO
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-10">#</th>
                      <th className="py-2.5 px-3">Pieza</th>
                      <th className="py-2.5 px-3">Melamina / Material</th>
                      <th className="py-2.5 px-3 text-right">Largo (mm)</th>
                      <th className="py-2.5 px-3 text-right">Ancho (mm)</th>
                      <th className="py-2.5 px-3 text-center">Cant.</th>
                      <th className="py-2.5 px-3 text-center">Veta Declarada</th>
                      <th className="py-2.5 px-3 text-center bg-amber-50/60 dark:bg-amber-950/30 border-x border-amber-200 dark:border-amber-900">
                        <div className="flex items-center justify-center gap-1 text-amber-900 dark:text-amber-300 font-bold">
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Permitir Giro (90°)</span>
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-center">Ubicación en Placa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cutlist.map((piece, idx) => {
                      const excluded = isPieceExcludedFromCutPlan(piece);
                      const exclusionLabel = getPieceExclusionLabel(piece);
                      const color = PIECE_COLORS[idx % PIECE_COLORS.length];
                      const isAllowed = !excluded && isPieceRotationAllowed(idx);
                      const hasGrain = piece?.grain && /veta|largo/i.test(piece.grain);
                      const isOverridden = !excluded && rotationOverrides[idx] !== undefined;
                      const placements = excluded ? [] : effectiveSheets.flatMap(s => 
                        s.placedPieces.filter(p => p.originalIndex === idx).map(p => ({
                          sheetIndex: s.index,
                          sheetMaterial: s.material,
                          isRotated: p.isRotated
                        }))
                      );

                      return (
                        <tr 
                          key={idx} 
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                            excluded
                              ? 'bg-amber-50/40 dark:bg-amber-950/15 opacity-80'
                              : isAllowed ? '' : 'bg-slate-50/30 dark:bg-slate-900/30'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span 
                              className="w-3 h-3 rounded-full shrink-0" 
                              style={{ backgroundColor: excluded ? '#94a3b8' : color }}
                            ></span>
                            <span>{piece.piece_name || `Pieza ${idx + 1}`}</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                              excluded
                                ? 'bg-stone-100 dark:bg-stone-900/70 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900'
                            }`}>
                              <Layers className="w-3 h-3 shrink-0" />
                              {piece.material || (excluded ? exclusionLabel : 'Melamina 18mm')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">{piece.length}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">{piece.width}</td>
                          <td className="py-2.5 px-3 text-center font-bold">
                            <span className="bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded text-[11px]">
                              {piece.qty || 1}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {excluded ? (
                              <span className="text-[10px] text-slate-400 italic">No aplica</span>
                            ) : (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                hasGrain
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400'
                              }`}>
                                {piece.grain || (hasGrain ? 'A lo largo' : 'Sin veta')}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center bg-amber-50/30 dark:bg-amber-950/10 border-x border-amber-200/50">
                            {excluded ? (
                              <span className="text-[10px] text-slate-400 italic">—</span>
                            ) : (
                              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isAllowed}
                                  onChange={() => togglePieceRotation(idx)}
                                  className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                                />
                                <span className={`text-[11px] font-bold flex items-center gap-1 ${
                                  isAllowed 
                                    ? 'text-amber-800 dark:text-amber-300' 
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}>
                                  {isAllowed ? (
                                    <>
                                      <RotateCw className="w-3 h-3 text-amber-600" /> Puede girar
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3 h-3 text-slate-400" /> Fijo
                                    </>
                                  )}
                                </span>
                                {isOverridden && (
                                  <span className="text-[9px] text-amber-700 font-mono bg-amber-100 px-1 rounded dark:bg-amber-900 dark:text-amber-200" title="Modificado manualmente">
                                    Manual
                                  </span>
                                )}
                              </label>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                            {excluded ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-sans text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                                Fuera de corte ({exclusionLabel})
                              </span>
                            ) : placements.length > 0 ? (
                              <div className="flex flex-wrap justify-center gap-1">
                                {placements.map((plc, pIdx) => (
                                  <span
                                    key={pIdx}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      plc.isRotated
                                        ? 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950 dark:text-amber-300'
                                        : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    Placa {plc.sheetIndex} ({piece.material || 'Melamina'}) {plc.isRotated ? '↻' : ''}
                                  </span>
                                ))}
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
            ) : (
              // TABLA DE PIEZAS DE LA PLACA ACTUAL CON CHECKBOX DE GIRO
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2 px-3">Pieza</th>
                      <th className="py-2 px-3">Melamina / Material</th>
                      <th className="py-2 px-3 text-right">Largo (mm)</th>
                      <th className="py-2 px-3 text-right">Ancho (mm)</th>
                      <th className="py-2 px-3 text-center">Posición (X, Y)</th>
                      <th className="py-2 px-3 text-center bg-amber-50/60 dark:bg-amber-950/30 border-x border-amber-200 dark:border-amber-900">
                        <div className="flex items-center justify-center gap-1 text-amber-900 dark:text-amber-300 font-bold">
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Permitir Giro (90°)</span>
                        </div>
                      </th>
                      <th className="py-2 px-3 text-center">Orientación Actual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {currentSheet?.placedPieces.map((p, i) => {
                      const isAllowed = isPieceRotationAllowed(p.originalIndex);
                      return (
                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span 
                              className="w-3 h-3 rounded-full shrink-0" 
                              style={{ backgroundColor: PIECE_COLORS[p.originalIndex % PIECE_COLORS.length] }}
                            ></span>
                            {p.name}
                          </td>
                          <td className="py-2 px-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                              <Layers className="w-3 h-3 shrink-0" />
                              {p.material || currentSheet.material || 'Melamina 18mm'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">{p.length}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold">{p.width}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-500">
                            ({Math.round(p.x)}, {Math.round(p.y)})
                          </td>
                          <td className="py-2 px-3 text-center bg-amber-50/30 dark:bg-amber-950/10 border-x border-amber-200/50">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isAllowed}
                                onChange={() => togglePieceRotation(p.originalIndex)}
                                className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                              />
                              <span className={`text-[11px] font-bold ${
                                isAllowed ? 'text-amber-800 dark:text-amber-300' : 'text-slate-400'
                              }`}>
                                {isAllowed ? 'Puede girar' : 'Fijo'}
                              </span>
                            </label>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              p.isRotated 
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' 
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}>
                              {p.isRotated ? 'Rotada 90° ↻' : 'Directa'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Panel de comparativa de estrategias */}
          {result.strategiesSummary && result.strategiesSummary.length > 0 && (
            <div className="no-print space-y-2">
              <button
                type="button"
                onClick={() => setShowStrategies(s => !s)}
                className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-amber-700 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                {showStrategies ? 'Ocultar' : 'Ver'} comparativa de {result.strategiesCompared} estrategias evaluadas
                {result.bestStrategy && (
                  <span className="text-emerald-600 font-black">
                    → Mejor: {result.bestStrategy.sheetCount} placa{result.bestStrategy.sheetCount !== 1 ? 's' : ''}, {result.bestStrategy.efficiencyPercent}% eficiencia
                  </span>
                )}
              </button>

              {showStrategies && (
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      <tr>
                        <th className="py-1.5 px-3">Estrategia</th>
                        <th className="py-1.5 px-3 text-center">Placas</th>
                        <th className="py-1.5 px-3 text-center">Eficiencia</th>
                        <th className="py-1.5 px-3 text-center">Merma (m²)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {result.strategiesSummary.map((s, idx) => (
                        <tr
                          key={idx}
                          className={s.isBest
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                          }
                        >
                          <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            {s.isBest && <span className="text-emerald-600 text-[10px]">★</span>}
                            {s.label}
                          </td>
                          <td className="py-1.5 px-3 text-center font-mono">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                              s.isBest
                                ? 'bg-emerald-200 text-emerald-900 dark:bg-emerald-800 dark:text-emerald-200'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                            }`}>
                              {s.sheetCount}
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-center font-mono">
                            <span className={s.isBest ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}>
                              {s.efficiencyPercent}%
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-center font-mono text-slate-500">
                            {s.wasteAreaM2}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 no-print rounded-b-2xl">
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>Algoritmo Guillotina 2D optimizado para escuadradora de carpintería.</span>
            {onSaveLayout && saveStatus === 'saving' && (
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                Guardando croquis...
              </span>
            )}
            {onSaveLayout && saveStatus === 'saved' && (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                <CheckCircle className="w-3 h-3" /> Croquis guardado automáticamente
              </span>
            )}
            {onSaveLayout && saveStatus === 'error' && (
              <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                No se pudo guardar (reintentá con Guardar)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onSaveLayout && (
              <button
                type="button"
                onClick={() => persistLayoutNow(layoutPayload)}
                disabled={saveStatus === 'saving'}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded-xl cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saveStatus === 'saving' ? 'Guardando...' : 'Guardar croquis'}</span>
              </button>
            )}
            <button
              onClick={handleSafeClose}
              className="bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 text-white font-bold text-xs px-5 py-2 rounded-xl cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
