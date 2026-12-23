// Motor CAD para importar muebles desde Autodesk Inventor, Fabivo, SketchUp o Blender (.STEP/.STP, .IGES, .GLB/.GLTF, .JSON iLogic)
// Extrae placas, dimensiones exactas en mm, clasificación automática (nombre + geometría 3D) y modelos de ejemplo.

export const PIECE_ROLES = [
  { id: 'lateral', label: 'Lateral exterior', short: 'Lateral', color: '#64748b', category: 'casco' },
  { id: 'divisor', label: 'Divisor / Tabique', short: 'Divisor', color: '#475569', category: 'casco' },
  { id: 'techo', label: 'Techo / Tapa', short: 'Techo', color: '#78716c', category: 'casco' },
  { id: 'piso', label: 'Piso / Base', short: 'Piso', color: '#57534e', category: 'casco' },
  { id: 'estante_fijo', label: 'Estante fijo', short: 'Est. Fijo', color: '#0ea5e9', category: 'estante' },
  { id: 'estante_movil', label: 'Estante regulable (Sist. 32)', short: 'Est. Móvil', color: '#38bdf8', category: 'estante' },
  { id: 'puerta_izq', label: 'Puerta (Bisagra Izq.)', short: 'Pta. Izq', color: '#16a34a', category: 'puerta' },
  { id: 'puerta_der', label: 'Puerta (Bisagra Der.)', short: 'Pta. Der', color: '#15803d', category: 'puerta' },
  { id: 'puerta_abat', label: 'Puerta abatible (Pistón)', short: 'Pta. Abat', color: '#22c55e', category: 'puerta' },
  { id: 'frente_cajon', label: 'Frente de cajón', short: 'Fte. Cajón', color: '#ea580c', category: 'cajon' },
  { id: 'cajon_lat', label: 'Lateral de cajón', short: 'Lat. Cajón', color: '#f97316', category: 'cajon' },
  { id: 'cajon_frente_int', label: 'Frente / Trasera int. cajón', short: 'Int. Cajón', color: '#fb923c', category: 'cajon' },
  { id: 'fondo', label: 'Fondo / Trasera fina', short: 'Fondo', color: '#a8a29e', category: 'fondo' },
  { id: 'zocalo', label: 'Zócalo', short: 'Zócalo', color: '#92400e', category: 'casco' },
  { id: 'faja', label: 'Faja / Travesaño', short: 'Faja', color: '#b45309', category: 'casco' },
  { id: 'otro', label: 'Otra pieza', short: 'Otro', color: '#8b5cf6', category: 'otro' },
];

export const ROLE_MAP = Object.fromEntries(PIECE_ROLES.map(r => [r.id, r]));

export function getRoleInfo(roleId) {
  return ROLE_MAP[roleId] || ROLE_MAP.otro;
}

let workerInstance = null;
let workerReqId = 0;
const pendingWorkerCalls = new Map();

function getOcctWorker() {
  if (!workerInstance) {
    workerInstance = new Worker('/occt/occt-worker.js');
    workerInstance.onmessage = (ev) => {
      const { id, ok, result, error } = ev.data || {};
      const handler = pendingWorkerCalls.get(id);
      if (!handler) return;
      pendingWorkerCalls.delete(id);
      if (ok) handler.resolve(result);
      else handler.reject(new Error(error || 'Error leyendo archivo CAD'));
    };
    workerInstance.onerror = (err) => {
      const message = err?.message || 'Error cargando el motor OpenCASCADE WASM';
      pendingWorkerCalls.forEach(h => h.reject(new Error(message)));
      pendingWorkerCalls.clear();
      workerInstance = null;
    };
  }
  return workerInstance;
}

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

/**
 * Calcula ejes locales de un panel rectangular a partir de su bounding box 3D.
 * - normalAxis: eje de menor dimensión (espesor de placa)
 * - uAxis: eje de mayor dimensión en el plano (largo)
 * - vAxis: eje restante en el plano (ancho)
 */
export function computePanelAxes(bounds) {
  const dx = Math.max(0.1, bounds.max.x - bounds.min.x);
  const dy = Math.max(0.1, bounds.max.y - bounds.min.y);
  const dz = Math.max(0.1, bounds.max.z - bounds.min.z);

  const dims = [
    { axis: 'x', size: dx, min: bounds.min.x, max: bounds.max.x },
    { axis: 'y', size: dy, min: bounds.min.y, max: bounds.max.y },
    { axis: 'z', size: dz, min: bounds.min.z, max: bounds.max.z },
  ];

  // Ordenar de menor a mayor: [0] = espesor, [1] = ancho, [2] = largo
  const sorted = [...dims].sort((a, b) => a.size - b.size);
  const normal = sorted[0];
  const planeA = sorted[2]; // largo (uAxis)
  const planeB = sorted[1]; // ancho (vAxis)

  return {
    dx: round1(dx),
    dy: round1(dy),
    dz: round1(dz),
    thickness: round1(normal.size),
    length: round1(planeA.size),
    width: round1(planeB.size),
    normalAxis: normal.axis,
    uAxis: planeA.axis,
    vAxis: planeB.axis,
    uMin: planeA.min,
    uMax: planeA.max,
    vMin: planeB.min,
    vMax: planeB.max,
    nMin: normal.min,
    nMax: normal.max,
    center: {
      x: (bounds.min.x + bounds.max.x) / 2,
      y: (bounds.min.y + bounds.max.y) / 2,
      z: (bounds.min.z + bounds.max.z) / 2,
    },
  };
}

/**
 * Clasifica el rol por nombre de archivo/pieza proveniente de Inventor.
 */
export function detectRoleByName(rawName = '') {
  const n = String(rawName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!n) return null;

  if (/(fondo|trasera|respaldo|back)/.test(n) && !/cajon|drawer/.test(n)) return 'fondo';
  if (/(zocalo|banquina|plinth|toe)/.test(n)) return 'zocalo';
  if (/(faja|travesano|amarre|liston|regrueso|rail|stretcher)/.test(n)) return 'faja';

  // Puertas
  if (/(puerta|pta|hoja|door)/.test(n)) {
    if (/(abat|piston|volc|flap|rebat|sup)/.test(n)) return 'puerta_abat';
    if (/(der|right|\bd\b|_d$)/.test(n)) return 'puerta_der';
    if (/(izq|left|\bi\b|_i$)/.test(n)) return 'puerta_izq';
    return 'puerta_auto'; // Resolver lado por posición X respecto al mueble
  }

  // Cajones
  if (/(frente.*caj|caj.*frente|tapa.*caj|drawer.*front|front.*drawer)/.test(n)) return 'frente_cajon';
  if (/(lat.*caj|cost.*caj|caj.*lat|drawer.*side)/.test(n)) return 'cajon_lat';
  if (/(tras.*caj|contrafrente|caj.*int|caj.*tras|drawer.*back)/.test(n)) return 'cajon_frente_int';
  if (/(cajon|drawer)/.test(n)) return 'frente_cajon';

  // Estantes
  if (/(estante|repisa|balda|shelf)/.test(n)) {
    if (/(movil|reg|regulable|suelto|ajust)/.test(n)) return 'estante_movil';
    return 'estante_fijo';
  }

  // Casco
  if (/(divisor|tabique|parante|div|vertical.*int|partition)/.test(n)) return 'divisor';
  if (/(techo|tapa|cubierta|top|sombrero)/.test(n)) return 'techo';
  if (/(piso|base|inferior|bottom|suelo)/.test(n)) return 'piso';
  if (/(lateral|costado|lat|side)/.test(n)) return 'lateral';

  return null;
}

/**
 * Clasifica automáticamente todas las piezas combinando:
 * 1) Nombre de pieza de Inventor
 * 2) Posición, orientación y espesor 3D respecto al volumen global del mueble
 */
export function autoClassifyPieces(pieces) {
  if (!pieces || pieces.length === 0) return [];

  const asmMin = { x: Infinity, y: Infinity, z: Infinity };
  const asmMax = { x: -Infinity, y: -Infinity, z: -Infinity };

  pieces.forEach(p => {
    asmMin.x = Math.min(asmMin.x, p.bounds.min.x);
    asmMin.y = Math.min(asmMin.y, p.bounds.min.y);
    asmMin.z = Math.min(asmMin.z, p.bounds.min.z);
    asmMax.x = Math.max(asmMax.x, p.bounds.max.x);
    asmMax.y = Math.max(asmMax.y, p.bounds.max.y);
    asmMax.z = Math.max(asmMax.z, p.bounds.max.z);
  });

  const totalH = Math.max(1, asmMax.y - asmMin.y);
  const totalD = Math.max(1, asmMax.z - asmMin.z);
  const midX = (asmMin.x + asmMax.x) / 2;

  return pieces.map(p => {
    // Si el usuario ya asignó un rol manualmente, respetarlo
    if (p.roleLocked && p.role) return p;

    const byName = p.initialRole || detectRoleByName(p.name);
    let role = byName;
    let detectedBy = byName ? 'nombre' : 'geometria';

    if (role === 'puerta_auto') {
      // Decidir si abre a izquierda o derecha según su posición en X
      role = p.center.x <= midX ? 'puerta_izq' : 'puerta_der';
    }

    if (!role) {
      const { normalAxis, thickness, bounds, dy, dz, dx, center } = p;
      const nearLeft = Math.abs(bounds.min.x - asmMin.x) <= 25;
      const nearRight = Math.abs(bounds.max.x - asmMax.x) <= 25;
      const nearBottom = Math.abs(bounds.min.y - asmMin.y) <= 130;
      const nearTop = Math.abs(bounds.max.y - asmMax.y) <= 25;
      const nearBack = Math.abs(bounds.min.z - asmMin.z) <= 35;
      const nearFront = Math.abs(bounds.max.z - asmMax.z) <= 25;

      // Placa fina (<= 9mm)
      if (thickness <= 9) {
        if (normalAxis === 'z' && nearBack) {
          role = 'fondo';
        } else if (normalAxis === 'y') {
          role = 'fondo'; // Fondo de cajón
        } else {
          role = 'fondo';
        }
      } else if (normalAxis === 'z') {
        // Placa paralela al frente/fondo
        if (nearFront) {
          if (nearBottom && dy <= 140) {
            role = 'zocalo';
          } else if (dy < totalH * 0.38 && dx > dy * 1.15) {
            role = 'frente_cajon';
          } else {
            role = center.x <= midX ? 'puerta_izq' : 'puerta_der';
          }
        } else if (nearBack && dy <= 140) {
          role = 'faja';
        } else {
          // Placa vertical en Z interior -> trasera o contrafrente de cajón
          role = 'cajon_frente_int';
        }
      } else if (normalAxis === 'x') {
        // Placa vertical (lateral, divisor o lateral de cajón)
        if ((nearLeft || nearRight) && dy >= totalH * 0.55) {
          role = 'lateral';
        } else if (dy <= 240 && dy < totalH * 0.4 && dz < totalD * 0.92) {
          role = 'cajon_lat';
        } else {
          role = 'divisor';
        }
      } else if (normalAxis === 'y') {
        // Placa horizontal (techo, piso, estante o faja superior)
        if (nearTop) {
          role = dz <= 140 ? 'faja' : 'techo';
        } else if (nearBottom) {
          role = 'piso';
        } else {
          role = 'estante_fijo';
        }
      } else {
        role = 'otro';
      }
    }

    return {
      ...p,
      role,
      detectedBy,
    };
  });
}

/**
 * Normaliza coordenadas del ensamblaje para que apoye en (0, 0, 0)
 * y aplica orientación (eje vertical Y o Z + rotación en Y).
 */
export function normalizeAndOrientPieces(rawPieces, options = {}) {
  const { upAxis = 'Y', rotateY = 0, unitScale = 1 } = options;
  const rad = (rotateY * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  const transformPoint = (x, y, z) => {
    let sx = x * unitScale;
    let sy = y * unitScale;
    let sz = z * unitScale;

    // Si el modelo viene con Z-arriba (estilo AutoCAD/CNC), rotar -90° en X para llevar Z -> Y
    if (upAxis === 'Z') {
      const ny = sz;
      const nz = -sy;
      sy = ny;
      sz = nz;
    }

    // Rotación alrededor del eje Y (para dejar el frente mirando a +Z)
    if (rotateY !== 0) {
      const rx = sx * cosR + sz * sinR;
      const rz = -sx * sinR + sz * cosR;
      sx = rx;
      sz = rz;
    }

    return [sx, sy, sz];
  };

  // Paso 1: transformar mallas / bounds y calcular mínimo global
  let globalMinX = Infinity;
  let globalMinY = Infinity;
  let globalMinZ = Infinity;

  const transformed = rawPieces.map((item) => {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let positions = null;

    if (item.rawPositions && item.rawPositions.length >= 9) {
      const src = item.rawPositions;
      positions = new Float32Array(src.length);
      for (let i = 0; i < src.length; i += 3) {
        const [tx, ty, tz] = transformPoint(src[i], src[i + 1], src[i + 2]);
        positions[i] = tx;
        positions[i + 1] = ty;
        positions[i + 2] = tz;
        if (tx < minX) minX = tx;
        if (ty < minY) minY = ty;
        if (tz < minZ) minZ = tz;
        if (tx > maxX) maxX = tx;
        if (ty > maxY) maxY = ty;
        if (tz > maxZ) maxZ = tz;
      }
    } else if (item.rawBounds) {
      const b = item.rawBounds;
      const corners = [
        [b.min.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.min.z],
        [b.min.x, b.max.y, b.min.z], [b.max.x, b.max.y, b.min.z],
        [b.min.x, b.min.y, b.max.z], [b.max.x, b.min.y, b.max.z],
        [b.min.x, b.max.y, b.max.z], [b.max.x, b.max.y, b.max.z],
      ];
      corners.forEach(([cx, cy, cz]) => {
        const [tx, ty, tz] = transformPoint(cx, cy, cz);
        if (tx < minX) minX = tx;
        if (ty < minY) minY = ty;
        if (tz < minZ) minZ = tz;
        if (tx > maxX) maxX = tx;
        if (ty > maxY) maxY = ty;
        if (tz > maxZ) maxZ = tz;
      });
    }

    if (minX < globalMinX) globalMinX = minX;
    if (minY < globalMinY) globalMinY = minY;
    if (minZ < globalMinZ) globalMinZ = minZ;

    return {
      ...item,
      positions,
      tmpBounds: {
        min: { x: minX, y: minY, z: minZ },
        max: { x: maxX, y: maxY, z: maxZ },
      },
    };
  });

  if (!Number.isFinite(globalMinX)) {
    globalMinX = 0; globalMinY = 0; globalMinZ = 0;
  }

  // Paso 2: trasladar al origen (0, 0, 0) y calcular ejes de cada placa
  const shifted = transformed.map((item, idx) => {
    if (item.positions) {
      for (let i = 0; i < item.positions.length; i += 3) {
        item.positions[i] -= globalMinX;
        item.positions[i + 1] -= globalMinY;
        item.positions[i + 2] -= globalMinZ;
      }
    }

    const bounds = {
      min: {
        x: round1(item.tmpBounds.min.x - globalMinX),
        y: round1(item.tmpBounds.min.y - globalMinY),
        z: round1(item.tmpBounds.min.z - globalMinZ),
      },
      max: {
        x: round1(item.tmpBounds.max.x - globalMinX),
        y: round1(item.tmpBounds.max.y - globalMinY),
        z: round1(item.tmpBounds.max.z - globalMinZ),
      },
    };

    const axes = computePanelAxes(bounds);

    return {
      id: item.id || `P${String(idx + 1).padStart(2, '0')}`,
      code: `P${String(idx + 1).padStart(2, '0')}`,
      name: item.name || `Pieza ${idx + 1}`,
      material: item.material || (axes.thickness <= 6 ? 'MDF Crudo / Fondo 3mm' : 'Melamina 18mm'),
      originalColor: item.originalColor || null,
      rawPositions: item.rawPositions || null,
      rawIndices: item.rawIndices || null,
      rawBounds: item.rawBounds || null,
      positions: item.positions,
      indices: item.rawIndices || null,
      bounds,
      ...axes,
      initialRole: item.initialRole || null,
      role: item.role || null,
      roleLocked: Boolean(item.roleLocked),
      hingeOverlayOverride: item.hingeOverlayOverride || null,
      edgeBanding: item.edgeBanding || null,
    };
  });

  return autoClassifyPieces(shifted);
}

/**
 * Extrae nombres desde el árbol de nodos del resultado de occt-import-js.
 */
function buildMeshNameMap(root) {
  const map = new Map();
  function walk(node, parentPath = '') {
    if (!node) return;
    const nodeName = (node.name || '').trim();
    const currentLabel = nodeName || parentPath;
    if (Array.isArray(node.meshes)) {
      node.meshes.forEach((meshIdx) => {
        if (!map.has(meshIdx) && currentLabel) {
          map.set(meshIdx, currentLabel);
        }
      });
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(child => walk(child, currentLabel));
    }
  }
  walk(root);
  return map;
}

/**
 * Detecta la escala probable (mm vs cm vs m) a partir de la dimensión máxima del ensamblaje.
 * En archivos GLB/glTF la especificación estándar es metros, por lo que preferMeters amplía el umbral de metros.
 */
function guessUnitScaleFromMaxExtent(maxExtent, { preferMeters = false } = {}) {
  if (!Number.isFinite(maxExtent) || maxExtent <= 0) return { scale: 1, detectedUnit: 'mm' };
  const meterThreshold = preferMeters ? 20 : 6;
  if (maxExtent < meterThreshold) return { scale: 1000, detectedUnit: 'm' };
  if (maxExtent < 260) return { scale: 10, detectedUnit: 'cm' };
  return { scale: 1, detectedUnit: 'mm' };
}

function isGenericNodeName(name = '') {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return true;
  return /^(scene|root|rootnode|group|node|mesh|object|primitive|geometry|default|cube|box|solid|body|part)[\s_.:-]*\d*$/.test(clean);
}

function resolveMeshLabel(mesh, fallbackIdx) {
  let curr = mesh;
  let fallback = '';
  while (curr) {
    const raw = String(curr.name || '')
      .replace(/\.(ipt|iam|glb|gltf)$/i, '')
      .replace(/:\d+$/, '')
      .trim();
    if (raw) {
      if (!fallback) fallback = raw;
      if (!isGenericNodeName(raw)) return raw;
    }
    curr = curr.parent;
  }
  return fallback || `Pieza_${fallbackIdx + 1}`;
}

/**
 * Importa un archivo 3D .GLB / .GLTF (Fabivo, SketchUp, Blender, Fusion, etc.) usando Three.js GLTFLoader.
 * Hornea transformaciones de escena a coordenadas de mundo, extrae mallas individuales y detecta unidades automáticamente.
 */
export async function importGlbOrGltfFile(file) {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const payload = ext === 'gltf' ? await file.text() : await file.arrayBuffer();

  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => {
    loader.parse(
      payload,
      '',
      (parsed) => resolve(parsed),
      (err) => reject(new Error(err?.message || 'No se pudo leer el archivo 3D GLB/GLTF.'))
    );
  });

  const root = gltf?.scene || gltf?.scenes?.[0];
  if (!root) {
    throw new Error('El archivo GLB/GLTF no contiene una escena 3D válida.');
  }

  root.updateMatrixWorld(true);

  const rawMin = { x: Infinity, y: Infinity, z: Infinity };
  const rawMax = { x: -Infinity, y: -Infinity, z: -Infinity };
  const rawPieces = [];
  const tmpVec = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const posAttr = obj.geometry.attributes?.position;
    if (!posAttr || posAttr.count < 3) return;

    const vertCount = posAttr.count;
    const rawPositions = new Float32Array(vertCount * 3);
    let mMinX = Infinity, mMinY = Infinity, mMinZ = Infinity;
    let mMaxX = -Infinity, mMaxY = -Infinity, mMaxZ = -Infinity;

    for (let i = 0; i < vertCount; i++) {
      tmpVec.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
      const x = tmpVec.x;
      const y = tmpVec.y;
      const z = tmpVec.z;
      rawPositions[i * 3] = x;
      rawPositions[i * 3 + 1] = y;
      rawPositions[i * 3 + 2] = z;

      if (x < mMinX) mMinX = x;
      if (y < mMinY) mMinY = y;
      if (z < mMinZ) mMinZ = z;
      if (x > mMaxX) mMaxX = x;
      if (y > mMaxY) mMaxY = y;
      if (z > mMaxZ) mMaxZ = z;
    }

    // Descartar geometrías degeneradas / vacías
    if ((mMaxX - mMinX) < 1e-6 && (mMaxY - mMinY) < 1e-6 && (mMaxZ - mMinZ) < 1e-6) {
      return;
    }

    if (mMinX < rawMin.x) rawMin.x = mMinX;
    if (mMinY < rawMin.y) rawMin.y = mMinY;
    if (mMinZ < rawMin.z) rawMin.z = mMinZ;
    if (mMaxX > rawMax.x) rawMax.x = mMaxX;
    if (mMaxY > rawMax.y) rawMax.y = mMaxY;
    if (mMaxZ > rawMax.z) rawMax.z = mMaxZ;

    let rawIndices = null;
    if (obj.geometry.index?.array) {
      rawIndices = new Uint32Array(obj.geometry.index.array);
      if (obj.matrixWorld.determinant() < 0) {
        for (let i = 0; i + 2 < rawIndices.length; i += 3) {
          const tmp = rawIndices[i + 1];
          rawIndices[i + 1] = rawIndices[i + 2];
          rawIndices[i + 2] = tmp;
        }
      }
    }

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    let originalColor = null;
    if (mat?.color) {
      tmpColor.copy(mat.color).convertLinearToSRGB();
      const r = Math.round(Math.min(1, Math.max(0, tmpColor.r)) * 255);
      const g = Math.round(Math.min(1, Math.max(0, tmpColor.g)) * 255);
      const b = Math.round(Math.min(1, Math.max(0, tmpColor.b)) * 255);
      originalColor = `rgb(${r}, ${g}, ${b})`;
    }

    const rawMatName = String(mat?.name || '').trim();
    const cleanMatName = rawMatName && !/^(default|material|mat)[\s_.-]*\d*$/i.test(rawMatName)
      ? rawMatName
      : null;

    const idx = rawPieces.length;
    rawPieces.push({
      id: `P${String(idx + 1).padStart(2, '0')}`,
      name: resolveMeshLabel(obj, idx),
      material: cleanMatName,
      rawPositions,
      rawIndices,
      originalColor,
    });
  });

  if (rawPieces.length === 0) {
    throw new Error('No se encontraron mallas 3D válidas dentro del archivo GLB/GLTF.');
  }

  const maxExtent = Math.max(
    rawMax.x - rawMin.x,
    rawMax.y - rawMin.y,
    rawMax.z - rawMin.z
  );
  const { scale, detectedUnit } = guessUnitScaleFromMaxExtent(maxExtent, { preferMeters: true });

  return {
    title: file.name.replace(/\.(glb|gltf)$/i, ''),
    sourceFormat: ext.toUpperCase(),
    detectedUnit,
    defaultUnitScale: scale,
    rawPieces,
  };
}

/**
 * Importa un archivo .STEP / .STP / .IGES / .IGS usando OpenCASCADE WebAssembly (en Web Worker).
 */
export async function importStepOrIgesFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const format = ext === 'igs' || ext === 'iges' ? 'iges' : 'step';
  const buffer = new Uint8Array(await file.arrayBuffer());

  const worker = getOcctWorker();
  const reqId = ++workerReqId;

  const result = await new Promise((resolve, reject) => {
    pendingWorkerCalls.set(reqId, { resolve, reject });
    worker.postMessage(
      {
        id: reqId,
        format,
        buffer,
        params: {
          linearUnit: 'millimeter',
          linearDeflectionType: 'bounding_box_ratio',
          linearDeflection: 0.005,
          angularDeflection: 0.5,
        },
      },
      [buffer.buffer]
    );
  });

  if (!result || !result.success || !Array.isArray(result.meshes) || result.meshes.length === 0) {
    throw new Error('No se encontraron sólidos 3D válidos dentro del archivo CAD.');
  }

  const nameMap = buildMeshNameMap(result.root);
  let rawMin = { x: Infinity, y: Infinity, z: Infinity };
  let rawMax = { x: -Infinity, y: -Infinity, z: -Infinity };

  const rawPieces = result.meshes
    .map((mesh, idx) => {
      const posArr = mesh?.attributes?.position?.array;
      const idxArr = mesh?.index?.array;
      if (!posArr || posArr.length < 9) return null;

      for (let i = 0; i < posArr.length; i += 3) {
        if (posArr[i] < rawMin.x) rawMin.x = posArr[i];
        if (posArr[i + 1] < rawMin.y) rawMin.y = posArr[i + 1];
        if (posArr[i + 2] < rawMin.z) rawMin.z = posArr[i + 2];
        if (posArr[i] > rawMax.x) rawMax.x = posArr[i];
        if (posArr[i + 1] > rawMax.y) rawMax.y = posArr[i + 1];
        if (posArr[i + 2] > rawMax.z) rawMax.z = posArr[i + 2];
      }

      const rawName = (mesh.name && mesh.name.trim()) || nameMap.get(idx) || `Pieza_${idx + 1}`;
      const cleanName = rawName.replace(/\.(ipt|iam)$/i, '').replace(/:\d+$/, '').trim();

      let originalColor = null;
      if (Array.isArray(mesh.color) && mesh.color.length >= 3) {
        const [r, g, b] = mesh.color.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255));
        originalColor = `rgb(${r}, ${g}, ${b})`;
      }

      return {
        id: `P${String(idx + 1).padStart(2, '0')}`,
        name: cleanName || `Pieza_${idx + 1}`,
        rawPositions: new Float32Array(posArr),
        rawIndices: idxArr ? new Uint32Array(idxArr) : null,
        originalColor,
      };
    })
    .filter(Boolean);

  const maxExtent = Math.max(
    rawMax.x - rawMin.x,
    rawMax.y - rawMin.y,
    rawMax.z - rawMin.z
  );
  const { scale, detectedUnit } = guessUnitScaleFromMaxExtent(maxExtent);

  return {
    title: file.name.replace(/\.(step|stp|iges|igs)$/i, ''),
    sourceFormat: format.toUpperCase(),
    detectedUnit,
    defaultUnitScale: scale,
    rawPieces,
  };
}

/**
 * Importa un archivo .JSON exportado desde nuestra Regla iLogic de Autodesk Inventor.
 */
export async function importInventorJsonFile(file) {
  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('El archivo JSON no tiene un formato válido.');
  }

  const list = Array.isArray(data) ? data : data.pieces || data.parts || data.components;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('El JSON no contiene una lista de piezas ("pieces").');
  }

  const rawPieces = list.map((item, idx) => {
    const min = item.min || {
      x: Number(item.x ?? 0),
      y: Number(item.y ?? 0),
      z: Number(item.z ?? 0),
    };
    const max = item.max || {
      x: min.x + Number(item.dx ?? item.width ?? 18),
      y: min.y + Number(item.dy ?? item.height ?? 18),
      z: min.z + Number(item.dz ?? item.depth ?? 18),
    };

    return {
      id: item.id || `P${String(idx + 1).padStart(2, '0')}`,
      name: item.name || item.piece_name || `Pieza_${idx + 1}`,
      material: item.material || null,
      initialRole: item.role && ROLE_MAP[item.role] ? item.role : null,
      edgeBanding: item.edgeBanding || null,
      rawBounds: {
        min: { x: Number(min.x) || 0, y: Number(min.y) || 0, z: Number(min.z) || 0 },
        max: { x: Number(max.x) || 0, y: Number(max.y) || 0, z: Number(max.z) || 0 },
      },
    };
  });

  return {
    title: data.title || data.name || file.name.replace(/\.json$/i, ''),
    sourceFormat: 'JSON iLogic',
    detectedUnit: data.unit || 'mm',
    defaultUnitScale: data.unit === 'cm' ? 10 : data.unit === 'm' ? 1000 : 1,
    rawPieces,
  };
}

/**
 * Genera modelos de ejemplo realistas (en mm) para practicar y probar el flujo completo.
 */
export function createDemoAssembly(presetId = 'bajomesada') {
  const box = (name, x1, y1, z1, x2, y2, z2, material = 'Melamina Blanca 18mm', initialRole = null) => ({
    name,
    material,
    initialRole,
    rawBounds: {
      min: { x: x1, y: y1, z: z1 },
      max: { x: x2, y: y2, z: z2 },
    },
  });

  if (presetId === 'placard') {
    // Placard / Biblioteca 1200 x 1950 x 500 mm (espesor 18mm, fondo 3mm)
    const W = 1200, H = 1950, D = 500, T = 18, ZOC = 80;
    const divX = W / 2 - T / 2; // 591..609
    const rawPieces = [
      box('Lateral_Izquierdo', 0, 0, 0, T, H, D, 'Melamina Roble 18mm', 'lateral'),
      box('Lateral_Derecho', W - T, 0, 0, W, H, D, 'Melamina Roble 18mm', 'lateral'),
      box('Techo', T, H - T, 0, W - T, H, D, 'Melamina Roble 18mm', 'techo'),
      box('Piso', T, ZOC, 0, W - T, ZOC + T, D, 'Melamina Roble 18mm', 'piso'),
      box('Zocalo_Frontal', T, 0, D - 40 - T, W - T, ZOC, D - 40, 'Melamina Roble 18mm', 'zocalo'),
      box('Divisor_Central', divX, ZOC + T, 22, divX + T, H - T, D - 2, 'Melamina Blanca 18mm', 'divisor'),
      // Estantes fijos y móviles lado izquierdo
      box('Estante_Fijo_Izq', T, 980, 22, divX, 980 + T, D - 20, 'Melamina Blanca 18mm', 'estante_fijo'),
      box('Estante_Movil_Izq_1', T + 1, 520, 22, divX - 1, 520 + T, D - 25, 'Melamina Blanca 18mm', 'estante_movil'),
      box('Estante_Movil_Izq_2', T + 1, 1440, 22, divX - 1, 1440 + T, D - 25, 'Melamina Blanca 18mm', 'estante_movil'),
      // Estantes lado derecho
      box('Estante_Fijo_Der', divX + T, 1300, 22, W - T, 1300 + T, D - 20, 'Melamina Blanca 18mm', 'estante_fijo'),
      box('Estante_Movil_Der_1', divX + T + 1, 680, 22, W - T - 1, 680 + T, D - 25, 'Melamina Blanca 18mm', 'estante_movil'),
      // Fondo ranurado (3mm)
      box('Fondo_MDF_3mm', T - 8, ZOC + T - 8, 18, W - T + 8, H - T + 8, 21, 'MDF Plus Blanco 3mm', 'fondo'),
      // 2 Puertas exteriores (cubren laterales con luz de 3mm entre ellas)
      box('Puerta_Izq', 2, ZOC + 2, D + 2, W / 2 - 1.5, H - 2, D + 2 + T, 'Melamina Roble 18mm', 'puerta_izq'),
      box('Puerta_Der', W / 2 + 1.5, ZOC + 2, D + 2, W - 2, H - 2, D + 2 + T, 'Melamina Roble 18mm', 'puerta_der'),
    ];
    return {
      title: 'Placard Modular 2 Puertas (Ejemplo)',
      sourceFormat: 'Demo 3D',
      detectedUnit: 'mm',
      defaultUnitScale: 1,
      rawPieces,
    };
  }

  // Default: Bajo Mesada 1200 x 820 x 560 mm — 2 Puertas + 3 Cajones
  const W = 1200, H = 720, D = 560, T = 18;
  const divX = 720; // Izquierda 0..720 (2 puertas), Derecha 738..1200 (3 cajones)
  const drawerStart = divX + T; // 738
  const drawerEnd = W - T; // 1182 -> vano 444mm
  const slideGap = 13; // luz para corredera telescópica
  const boxLeft = drawerStart + slideGap;
  const boxRight = drawerEnd - slideGap;
  const boxDepth = 480;
  const boxZStart = D - 10 - boxDepth;
  const boxZEnd = D - 10;

  const rawPieces = [
    // Casco principal
    box('Lateral_Izquierdo', 0, 0, 0, T, H, D, 'Melamina Blanca 18mm', 'lateral'),
    box('Lateral_Derecho', W - T, 0, 0, W, H, D, 'Melamina Blanca 18mm', 'lateral'),
    box('Piso', T, 0, 0, W - T, T, D, 'Melamina Blanca 18mm', 'piso'),
    box('Faja_Superior_Frontal', T, H - T, D - 100, W - T, H, D, 'Melamina Blanca 18mm', 'faja'),
    box('Faja_Superior_Trasera', T, H - T, 22, W - T, H, 122, 'Melamina Blanca 18mm', 'faja'),
    box('Divisor_Central', divX, T, 22, divX + T, H - T, D - 2, 'Melamina Blanca 18mm', 'divisor'),
    // Estante regulable sector puertas
    box('Estante_Movil_Izq', T + 1, 350, 22, divX - 1, 350 + T, D - 25, 'Melamina Blanca 18mm', 'estante_movil'),
    // Fondo 3mm
    box('Fondo_MDF_3mm', T - 8, T - 8, 18, W - T + 8, H - 10, 21, 'MDF Plus Blanco 3mm', 'fondo'),
    // 2 Puertas sector izquierdo (cubre lateral izq y mitad del divisor)
    box('Puerta_Izq', 2, 2, D + 2, 363, H - 2, D + 2 + T, 'Melamina Roble Dakar 18mm', 'puerta_izq'),
    box('Puerta_Der', 366, 2, D + 2, divX + 9, H - 2, D + 2 + T, 'Melamina Roble Dakar 18mm', 'puerta_der'),
  ];

  // 3 Cajones en el vano derecho
  const drawerBands = [
    { idx: 1, fY1: 2, fY2: 268, boxY1: 30, boxH: 180 },
    { idx: 2, fY1: 271, fY2: 515, boxY1: 295, boxH: 170 },
    { idx: 3, fY1: 518, fY2: H - 2, boxY1: 540, boxH: 130 },
  ];

  drawerBands.forEach(dr => {
    const fX1 = divX + 11;
    const fX2 = W - 2;
    rawPieces.push(
      box(`Frente_Cajon_${dr.idx}`, fX1, dr.fY1, D + 2, fX2, dr.fY2, D + 2 + T, 'Melamina Roble Dakar 18mm', 'frente_cajon'),
      box(`Cajon_${dr.idx}_Lat_Izq`, boxLeft, dr.boxY1, boxZStart, boxLeft + 15, dr.boxY1 + dr.boxH, boxZEnd, 'Melamina Blanca 15mm', 'cajon_lat'),
      box(`Cajon_${dr.idx}_Lat_Der`, boxRight - 15, dr.boxY1, boxZStart, boxRight, dr.boxY1 + dr.boxH, boxZEnd, 'Melamina Blanca 15mm', 'cajon_lat'),
      box(`Cajon_${dr.idx}_Frente_Int`, boxLeft + 15, dr.boxY1, boxZEnd - 15, boxRight - 15, dr.boxY1 + dr.boxH, boxZEnd, 'Melamina Blanca 15mm', 'cajon_frente_int'),
      box(`Cajon_${dr.idx}_Trasera`, boxLeft + 15, dr.boxY1, boxZStart, boxRight - 15, dr.boxY1 + dr.boxH, boxZStart + 15, 'Melamina Blanca 15mm', 'cajon_frente_int'),
      box(`Cajon_${dr.idx}_Fondo`, boxLeft + 8, dr.boxY1 + 10, boxZStart + 8, boxRight - 8, dr.boxY1 + 13, boxZEnd - 8, 'MDF Plus Blanco 3mm', 'fondo')
    );
  });

  return {
    title: 'Bajo Mesada 2 Puertas + 3 Cajones (Ejemplo)',
    sourceFormat: 'Demo 3D',
    detectedUnit: 'mm',
    defaultUnitScale: 1,
    rawPieces,
  };
}
