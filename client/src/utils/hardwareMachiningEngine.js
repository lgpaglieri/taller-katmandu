// Motor de Reglas de Herrajes y Mecanizados de Carpintería para Taller Katmandú
// Detecta contactos 3D entre placas, calcula herrajes y genera coordenadas exactas (X, Y, Ø, profundidad) por cara y canto.

export const DEFAULT_WORKSHOP_RULES = {
  // Uniones estructurales del casco (techo, piso, divisor, estante fijo, faja)
  structuralJoint: 'minifix_tarugo', // 'minifix_tarugo' | 'minifix' | 'tornillo' | 'tarugo'
  edgeInset: 50,            // Distancia del primer herraje al borde de la placa (mm)
  minifixDowelSpacing: 32,  // Distancia entre Minifix y tarugo acompañante (mm)
  maxSpanBetweenFasteners: 280, // Separación máxima entre fijaciones (mm)
  minifixDrumDia: 15,       // Diámetro tambor Minifix (mm)
  minifixDrumDepth: 13.5,   // Profundidad tambor en placa 18mm (mm)
  minifixDrumSetback: 34,   // Centro de tambor desde el canto (34mm para perno estándar)
  minifixBoltDia: 8,        // Diámetro perno/inserto en cara receptora (mm)
  minifixBoltDepth: 11,     // Profundidad perno en cara receptora (mm)
  dowelDia: 8,              // Diámetro tarugo de madera (mm)
  dowelFaceDepth: 12,       // Profundidad tarugo en cara (mm)
  dowelEdgeDepth: 22,       // Profundidad tarugo en canto (mm)
  screwDia: 4,              // Perforación guía tornillo 4x50 (mm)

  // Bisagras cazoleta 35mm
  hingeCupDia: 35,
  hingeCupDepth: 12.5,
  hingeCupSetback: 22.5,    // Distancia del centro de cazoleta al borde de la puerta (K=5mm -> 22.5mm)
  hingeTopBottomOffset: 100,// Distancia desde borde superior/inferior de la puerta (mm)
  hingeBaseLine: 37,        // Línea de base/cruceta desde el frente del lateral (mm)
  hingeBaseSpacing: 32,     // Distancia vertical entre tornillos de base (Sistema 32)
  hingeSoftClose: true,     // Cierre suave

  // Estantes regulables (Sistema 32)
  shelfPinDia: 5,
  shelfPinDepth: 10,
  shelfPinInset: 37,
  shelfPinHolesPerPos: 3,   // 3 agujeros (centro + 1 arriba + 1 abajo cada 32mm)

  // Correderas de cajón
  drawerSlideType: 'telescopica', // 'telescopica' | 'oculta'
  drawerSlideSoftClose: false,
  drawerSlideLineInset: 37,

  // Fondo trasero
  backPanelMethod: 'ranurado', // 'ranurado' | 'clavado'
  backGrooveWidth: 4,
  backGrooveDepth: 8,
  backGrooveSetback: 18,

  // Tiradores y patas
  includeHandles: true,
  includeLegs: true,
  contactTolerance: 3.0, // Tolerancia de contacto 3D entre placas (mm)
};

export const JOINT_TYPES = [
  { id: 'minifix_tarugo', label: 'Minifix + Tarugo Ø8' },
  { id: 'minifix', label: 'Solo Minifix Ø15' },
  { id: 'tornillo', label: 'Tornillo 4×50 + Tapón' },
  { id: 'tarugo', label: 'Solo Tarugos Ø8 (Encolado)' },
  { id: 'ninguno', label: 'Sin unión / Ignorar' },
];

const STANDARD_SLIDE_LENGTHS = [250, 300, 350, 400, 450, 500, 550, 600];

const STRUCTURAL_ROLES = new Set([
  'lateral', 'divisor', 'techo', 'piso', 'estante_fijo', 'zocalo', 'faja'
]);

const DRAWER_BOX_ROLES = new Set(['cajon_lat', 'cajon_frente_int']);

function r1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

/**
 * Convierte un punto 3D (x, y, z) en coordenadas locales 2D (u, v) de una placa.
 * u = coordenada a lo largo de piece.uAxis (0 .. piece.length)
 * v = coordenada a lo largo de piece.vAxis (0 .. piece.width)
 */
function worldToPieceUV(piece, pt) {
  return {
    u: r1(pt[piece.uAxis] - piece.uMin),
    v: r1(pt[piece.vAxis] - piece.vMin),
  };
}

/**
 * Determina qué canto de `piece` corresponde a un eje y lado ('min' | 'max').
 * - canto_L1: v = 0 (borde inferior del plano 2D, recorre el largo)
 * - canto_L2: v = width (borde superior del plano 2D, recorre el largo)
 * - canto_A1: u = 0 (borde izquierdo del plano 2D, recorre el ancho)
 * - canto_A2: u = length (borde derecho del plano 2D, recorre el ancho)
 */
function getEdgeName(piece, touchAxis, side) {
  if (touchAxis === piece.vAxis) {
    return side === 'min' ? 'canto_L1' : 'canto_L2';
  }
  return side === 'min' ? 'canto_A1' : 'canto_A2';
}

/**
 * Calcula las posiciones a lo largo de una línea de unión de longitud `span`
 * respetando distancia al borde y separación máxima.
 */
function distributePositionsAlongSpan(span, inset, maxStep) {
  if (span <= inset * 2 + 10) {
    const safeInset = Math.max(20, Math.min(inset, span * 0.25));
    if (span < 70) return [span / 2];
    return [safeInset, span - safeInset];
  }
  const usable = span - 2 * inset;
  const intervals = Math.max(1, Math.ceil(usable / Math.max(100, maxStep)));
  const step = usable / intervals;
  const pts = [];
  for (let i = 0; i <= intervals; i++) {
    pts.push(inset + i * step);
  }
  return pts;
}

/**
 * Detecta todas las uniones perpendiculares entre placas (canto de A apoyado en cara de B).
 */
export function detectStructuralJoints(pieces, rules = DEFAULT_WORKSHOP_RULES) {
  const tol = Number(rules.contactTolerance) || 3.0;
  const joints = [];
  const seenPairs = new Set();

  for (let i = 0; i < pieces.length; i++) {
    const A = pieces[i];
    if (A.role === 'fondo' || A.role === 'estante_movil' || A.role?.startsWith('puerta') || A.role === 'frente_cajon') {
      continue;
    }

    for (let j = 0; j < pieces.length; j++) {
      if (i === j) continue;
      const B = pieces[j];
      if (B.role === 'fondo' || B.role === 'estante_movil' || B.role?.startsWith('puerta') || B.role === 'frente_cajon') {
        continue;
      }

      // Solo placas perpendiculares
      if (A.normalAxis === B.normalAxis) continue;

      // No mezclar caja de cajón con casco del mueble (el cajón va sobre correderas)
      const aIsDrawer = DRAWER_BOX_ROLES.has(A.role);
      const bIsDrawer = DRAWER_BOX_ROLES.has(B.role);
      if (aIsDrawer !== bIsDrawer) continue;

      const nA = A.normalAxis;
      const nB = B.normalAxis;
      const sAxis = ['x', 'y', 'z'].find(ax => ax !== nA && ax !== nB);

      // Chequear si un canto de A (en eje nB) toca una cara de B (en eje nB)
      const gapMaxToMin = Math.abs(A.bounds.max[nB] - B.bounds.min[nB]);
      const gapMinToMax = Math.abs(A.bounds.min[nB] - B.bounds.max[nB]);

      let touchSideA = null; // 'max' o 'min' de A
      let faceB = null;      // 'cara_b' (-nB) o 'cara_a' (+nB)
      let contactCoordNB = 0;

      if (gapMaxToMin <= tol) {
        touchSideA = 'max';
        faceB = 'cara_b';
        contactCoordNB = B.bounds.min[nB];
      } else if (gapMinToMax <= tol) {
        touchSideA = 'min';
        faceB = 'cara_a';
        contactCoordNB = B.bounds.max[nB];
      } else {
        continue;
      }

      // El espesor de A (eje nA) debe solapar suficientemente con B en ese eje
      const overlapNA = Math.min(A.bounds.max[nA], B.bounds.max[nA]) - Math.max(A.bounds.min[nA], B.bounds.min[nA]);
      if (overlapNA < A.thickness * 0.55) continue;

      // Longitud de contacto sobre el eje compartido sAxis
      const sStart = Math.max(A.bounds.min[sAxis], B.bounds.min[sAxis]);
      const sEnd = Math.min(A.bounds.max[sAxis], B.bounds.max[sAxis]);
      const jointLength = sEnd - sStart;
      if (jointLength < 45) continue;

      const pairKey = `${A.id}__${B.id}__${touchSideA}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const centerNA = (A.bounds.min[nA] + A.bounds.max[nA]) / 2;
      const defaultType = aIsDrawer ? 'tornillo' : (rules.structuralJoint || 'minifix_tarugo');

      joints.push({
        id: `J_${A.id}_${B.id}_${joints.length + 1}`,
        edgePieceId: A.id,
        edgePieceName: A.name,
        facePieceId: B.id,
        facePieceName: B.name,
        edgeOfA: getEdgeName(A, nB, touchSideA),
        touchSideA,
        faceOfB: faceB,
        nA,
        nB,
        sAxis,
        centerNA,
        contactCoordNB,
        sStart,
        sEnd,
        length: r1(jointLength),
        isDrawerJoint: aIsDrawer,
        jointType: defaultType,
      });
    }
  }

  return joints;
}

/**
 * Calcula cantidad de bisagras recomendadas por altura de puerta.
 */
function calcHingeCount(heightMm, widthMm) {
  let count = 2;
  if (heightMm > 2000) count = 5;
  else if (heightMm > 1500) count = 4;
  else if (heightMm > 900) count = 3;
  // Puertas muy anchas (>= 550mm) y altas llevan al menos 3
  if (widthMm >= 550 && heightMm >= 750 && count < 3) count = 3;
  return count;
}

/**
 * Encuentra el mejor match de precio en el catálogo de materiales de Taller Katmandú.
 */
function findMaterialMatch(materials = [], keywords = []) {
  if (!Array.isArray(materials) || materials.length === 0) return null;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const fittingsOnly = materials.filter(m => m.category === 'herrajes');
  const pool = fittingsOnly.length > 0 ? [...fittingsOnly, ...materials] : materials;

  for (const kw of keywords) {
    const kwTokens = norm(kw).split(/\s+/).filter(Boolean);
    const hit = pool.find(m => {
      const text = norm(`${m.name} ${m.notes || ''}`);
      return kwTokens.every(tok => text.includes(tok));
    });
    if (hit) return hit;
  }
  return null;
}

/**
 * Motor Principal: calcula uniones, herrajes, costos estimados, mecanizados por pieza y despiece.
 */
export function calculateHardwareAndMachinings(pieces, rulesInput = {}, jointOverrides = {}, materials = []) {
  const rules = { ...DEFAULT_WORKSHOP_RULES, ...rulesInput };
  const pieceMap = new Map(pieces.map(p => [p.id, p]));

  // Inicializar estructura de mecanizados por pieza
  const machiningsByPiece = {};
  pieces.forEach(p => {
    machiningsByPiece[p.id] = {
      pieceId: p.id,
      holes: [],   // { id, face: 'cara_a'|'cara_b'|'canto_L1'|'canto_L2'|'canto_A1'|'canto_A2', u, v, diameter, depth, type, label, world }
      grooves: [], // { id, face: 'cara_a'|'cara_b', u1, v1, u2, v2, width, depth, label }
    };
  });

  const markers3D = []; // Puntos 3D para visualizar en el visor Three.js
  const hardwareTotals = new Map();

  const addHardware = (key, name, unit, qty, spec, searchKeywords = []) => {
    if (!qty || qty <= 0) return;
    if (!hardwareTotals.has(key)) {
      const match = findMaterialMatch(materials, searchKeywords);
      hardwareTotals.set(key, {
        key,
        name,
        unit,
        qty: 0,
        spec,
        matchedMaterial: match ? { id: match.id, name: match.name, unit_cost: Number(match.unit_cost) || 0, unit: match.unit } : null,
        unitCost: match ? Number(match.unit_cost) || 0 : 0,
      });
    }
    hardwareTotals.get(key).qty += qty;
  };

  let holeSeq = 1;
  const pushHole = (pieceId, hole) => {
    const bucket = machiningsByPiece[pieceId];
    if (!bucket) return;
    bucket.holes.push({ id: `M${holeSeq++}`, ...hole });
  };

  // =========================================================================
  // 1. UNIONES ESTRUCTURALES (Minifix, Tarugos, Tornillos)
  // =========================================================================
  const detectedJoints = detectStructuralJoints(pieces, rules).map(j => ({
    ...j,
    jointType: jointOverrides[j.id] || j.jointType,
  }));

  detectedJoints.forEach((joint) => {
    const type = joint.jointType;
    if (type === 'ninguno') return;

    const A = pieceMap.get(joint.edgePieceId);
    const B = pieceMap.get(joint.facePieceId);
    if (!A || !B) return;

    const positions = distributePositionsAlongSpan(
      joint.length,
      joint.isDrawerJoint ? Math.min(35, rules.edgeInset) : rules.edgeInset,
      joint.isDrawerJoint ? 150 : rules.maxSpanBetweenFasteners
    );

    // Cara interior de A donde se perfora el tambor Minifix (hacia el interior del mueble / cara_a o cara_b)
    // Convención: para techo/piso/estante, tambor en cara inferior o interior; en general cara_b para techo/estante, cara_a para piso
    const drumFaceA = A.role === 'piso' ? 'cara_a' : 'cara_b';
    const insetDir = joint.touchSideA === 'max' ? -1 : 1;

    positions.forEach((offset, idx) => {
      const sCoord = joint.sStart + offset;

      const makeWorldPoint = (sVal, nbOffset = 0) => {
        const pt = { x: 0, y: 0, z: 0 };
        pt[joint.nA] = joint.centerNA;
        pt[joint.nB] = joint.contactCoordNB + nbOffset;
        pt[joint.sAxis] = sVal;
        return pt;
      };

      const contactPt = makeWorldPoint(sCoord, 0);
      const uvB = worldToPieceUV(B, contactPt);
      const uvEdgeA = worldToPieceUV(A, contactPt);

      if (type === 'minifix_tarugo' || type === 'minifix') {
        // Perno Minifix en cara de B
        pushHole(B.id, {
          face: joint.faceOfB,
          u: uvB.u,
          v: uvB.v,
          diameter: rules.minifixBoltDia,
          depth: rules.minifixBoltDepth,
          type: 'minifix_perno',
          label: `Perno Minifix (${A.code})`,
          world: contactPt,
        });

        // Perforación pasante en canto de A para el perno
        pushHole(A.id, {
          face: joint.edgeOfA,
          u: uvEdgeA.u,
          v: uvEdgeA.v,
          diameter: rules.minifixBoltDia,
          depth: rules.minifixDrumSetback + 2,
          type: 'minifix_canto',
          label: `Entrada Perno Minifix (${B.code})`,
          world: contactPt,
        });

        // Tambor Ø15mm en cara de A a 34mm del canto
        const drumWorld = makeWorldPoint(sCoord, insetDir * rules.minifixDrumSetback);
        const uvDrumA = worldToPieceUV(A, drumWorld);
        pushHole(A.id, {
          face: drumFaceA,
          u: uvDrumA.u,
          v: uvDrumA.v,
          diameter: rules.minifixDrumDia,
          depth: rules.minifixDrumDepth,
          type: 'minifix_tambor',
          label: `Tambor Minifix Ø${rules.minifixDrumDia}`,
          world: drumWorld,
        });

        markers3D.push({ type: 'minifix', color: '#f59e0b', pos: contactPt, label: `Minifix ${A.name} ↔ ${B.name}` });
        addHardware('minifix_set', 'Juego Minifix (Tambor Ø15 + Perno)', 'unidad', 1, `Tambor Ø${rules.minifixDrumDia} + Perno 34mm`, ['minifix', 'rafix', 'excentrico']);

        // Tarugo acompañante a 32mm (solo en los extremos o si hay espacio)
        if (type === 'minifix_tarugo' && joint.length >= 130) {
          const dirToCenter = offset < joint.length / 2 ? 1 : -1;
          const dowelS = sCoord + dirToCenter * rules.minifixDowelSpacing;
          if (dowelS > joint.sStart + 18 && dowelS < joint.sEnd - 18) {
            const dowelPt = makeWorldPoint(dowelS, 0);
            const uvDowB = worldToPieceUV(B, dowelPt);
            const uvDowA = worldToPieceUV(A, dowelPt);

            pushHole(B.id, {
              face: joint.faceOfB,
              u: uvDowB.u,
              v: uvDowB.v,
              diameter: rules.dowelDia,
              depth: rules.dowelFaceDepth,
              type: 'tarugo',
              label: `Tarugo Ø${rules.dowelDia} (${A.code})`,
              world: dowelPt,
            });
            pushHole(A.id, {
              face: joint.edgeOfA,
              u: uvDowA.u,
              v: uvDowA.v,
              diameter: rules.dowelDia,
              depth: rules.dowelEdgeDepth,
              type: 'tarugo',
              label: `Tarugo Ø${rules.dowelDia} (${B.code})`,
              world: dowelPt,
            });
            addHardware('tarugo_8', `Tarugo de madera Ø${rules.dowelDia}×30mm`, 'unidad', 1, `Ø${rules.dowelDia}×30mm`, ['tarugo', 'espiga']);
          }
        }
      } else if (type === 'tornillo') {
        // Agujero pasante en B + guía en canto de A
        pushHole(B.id, {
          face: joint.faceOfB,
          u: uvB.u,
          v: uvB.v,
          diameter: rules.screwDia,
          depth: B.thickness,
          type: 'tornillo',
          label: `Tornillo pasante (${A.code})`,
          world: contactPt,
        });
        pushHole(A.id, {
          face: joint.edgeOfA,
          u: uvEdgeA.u,
          v: uvEdgeA.v,
          diameter: 3,
          depth: 25,
          type: 'tornillo',
          label: `Guía tornillo (${B.code})`,
          world: contactPt,
        });

        markers3D.push({ type: 'tornillo', color: '#94a3b8', pos: contactPt, label: `Tornillo ${A.name} ↔ ${B.name}` });
        const screwKey = joint.isDrawerJoint ? 'tornillo_cajon' : 'tornillo_armado';
        const screwName = joint.isDrawerJoint ? 'Tornillo Fix 3.5×35mm (Cajones)' : 'Tornillo Fix 4×50mm + Tapón';
        addHardware(screwKey, screwName, 'unidad', 1, joint.isDrawerJoint ? '3.5×35mm' : '4×50mm', ['tornillo', 'fix']);
      } else if (type === 'tarugo') {
        pushHole(B.id, {
          face: joint.faceOfB,
          u: uvB.u,
          v: uvB.v,
          diameter: rules.dowelDia,
          depth: rules.dowelFaceDepth,
          type: 'tarugo',
          label: `Tarugo Ø${rules.dowelDia} (${A.code})`,
          world: contactPt,
        });
        pushHole(A.id, {
          face: joint.edgeOfA,
          u: uvEdgeA.u,
          v: uvEdgeA.v,
          diameter: rules.dowelDia,
          depth: rules.dowelEdgeDepth,
          type: 'tarugo',
          label: `Tarugo Ø${rules.dowelDia} (${B.code})`,
          world: contactPt,
        });
        markers3D.push({ type: 'tarugo', color: '#d97706', pos: contactPt, label: `Tarugo ${A.name} ↔ ${B.name}` });
        addHardware('tarugo_8', `Tarugo de madera Ø${rules.dowelDia}×30mm`, 'unidad', 1, `Ø${rules.dowelDia}×30mm`, ['tarugo', 'espiga']);
      }

      void idx;
    });
  });

  // =========================================================================
  // 2. BISAGRAS DE PUERTAS (Cazoleta Ø35 + Base en Lateral/Divisor)
  // =========================================================================
  const verticalSupports = pieces.filter(p => p.normalAxis === 'x' && (p.role === 'lateral' || p.role === 'divisor'));
  const horizontalSupports = pieces.filter(p => p.normalAxis === 'y' && (p.role === 'techo' || p.role === 'estante_fijo'));
  const doors = pieces.filter(p => p.role === 'puerta_izq' || p.role === 'puerta_der' || p.role === 'puerta_abat');

  doors.forEach((door) => {
    const doorH = door.dy;
    const doorW = door.dx;

    if (door.role === 'puerta_abat') {
      // Puerta abatible (2 bisagras arriba + 1 o 2 pistones a gas)
      const count = doorW > 850 ? 3 : 2;
      const xs = distributePositionsAlongSpan(doorW, Math.min(100, doorW * 0.2), 450);
      xs.slice(0, count).forEach((ox) => {
        const pt = {
          x: door.bounds.min.x + ox,
          y: door.bounds.max.y - rules.hingeCupSetback,
          z: door.bounds.min.z,
        };
        const uv = worldToPieceUV(door, pt);
        pushHole(door.id, {
          face: 'cara_b',
          u: uv.u,
          v: uv.v,
          diameter: rules.hingeCupDia,
          depth: rules.hingeCupDepth,
          type: 'bisagra_cazoleta',
          label: `Cazoleta Ø${rules.hingeCupDia} (Abatible)`,
          world: pt,
        });
        markers3D.push({ type: 'bisagra', color: '#16a34a', pos: pt, label: `Bisagra ${door.name}` });
      });

      const softLabel = rules.hingeSoftClose ? 'Cierre Suave' : 'Estándar';
      addHardware('bisagra_recta', `Bisagra Cazoleta Ø35 Recta (${softLabel})`, 'unidad', count, `Ø35mm • ${softLabel}`, ['bisagra', 'recta']);
      const pistonQty = doorW >= 700 ? 2 : 1;
      addHardware('piston_gas', 'Pistón a Gas 80N–100N para Puerta Abatible', 'unidad', pistonQty, '80N / 100N', ['piston', 'amortiguador', 'gas']);
      if (rules.includeHandles) {
        addHardware('tirador', 'Tirador / Manija', 'unidad', 1, 'Estándar', ['tirador', 'manija', 'herraje']);
      }
      // Marcar bases en techo si existe
      const topSupport = horizontalSupports.find(h => Math.abs(h.bounds.max.y - door.bounds.max.y) <= 35 && h.bounds.min.x <= door.bounds.max.x && h.bounds.max.x >= door.bounds.min.x);
      if (topSupport) {
        xs.slice(0, count).forEach((ox) => {
          const basePt = { x: door.bounds.min.x + ox, y: topSupport.bounds.min.y, z: topSupport.bounds.max.z - rules.hingeBaseLine };
          const uvB = worldToPieceUV(topSupport, basePt);
          pushHole(topSupport.id, {
            face: 'cara_b',
            u: uvB.u,
            v: uvB.v,
            diameter: 5,
            depth: 10,
            type: 'bisagra_base',
            label: `Base bisagra (${door.code})`,
            world: basePt,
          });
        });
      }
      return;
    }

    // Puerta batiente Izquierda o Derecha
    const isLeft = door.role === 'puerta_izq';
    const hingeEdgeX = isLeft ? door.bounds.min.x : door.bounds.max.x;
    const cupX = isLeft ? door.bounds.min.x + rules.hingeCupSetback : door.bounds.max.x - rules.hingeCupSetback;

    // Buscar el lateral o divisor más cercano al canto de bisagras
    let support = null;
    let bestDist = Infinity;
    verticalSupports.forEach(v => {
      // Debe solapar en altura Y
      const yOv = Math.min(v.bounds.max.y, door.bounds.max.y) - Math.max(v.bounds.min.y, door.bounds.min.y);
      if (yOv < Math.min(doorH, v.dy) * 0.4) return;
      const dist = Math.min(
        Math.abs(v.bounds.min.x - hingeEdgeX),
        Math.abs(v.bounds.max.x - hingeEdgeX),
        Math.abs(v.center.x - hingeEdgeX)
      );
      if (dist < bestDist && dist <= 40) {
        bestDist = dist;
        support = v;
      }
    });

    // Determinar tipo de codo de bisagra según solapamiento con el soporte
    let overlayType = door.hingeOverlayOverride || 'recta';
    if (!door.hingeOverlayOverride && support) {
      const overlapX = Math.min(door.bounds.max.x, support.bounds.max.x) - Math.max(door.bounds.min.x, support.bounds.min.x);
      if (overlapX <= 1.5) overlayType = 'interior';
      else if (overlapX <= support.thickness * 0.65) overlayType = 'acodada';
      else overlayType = 'recta';
    }

    const hingeCount = calcHingeCount(doorH, doorW);
    const topOff = Math.min(rules.hingeTopBottomOffset, doorH * 0.22);
    const yPositions = [];
    if (hingeCount === 2) {
      yPositions.push(door.bounds.min.y + topOff, door.bounds.max.y - topOff);
    } else {
      const span = doorH - 2 * topOff;
      for (let k = 0; k < hingeCount; k++) {
        yPositions.push(door.bounds.min.y + topOff + (span * k) / (hingeCount - 1));
      }
    }

    yPositions.forEach((hy, idx) => {
      const cupPt = { x: cupX, y: hy, z: door.bounds.min.z };
      const uvDoor = worldToPieceUV(door, cupPt);
      pushHole(door.id, {
        face: 'cara_b',
        u: uvDoor.u,
        v: uvDoor.v,
        diameter: rules.hingeCupDia,
        depth: rules.hingeCupDepth,
        type: 'bisagra_cazoleta',
        label: `Cazoleta Ø${rules.hingeCupDia} #${idx + 1} (${overlayType})`,
        world: cupPt,
      });
      markers3D.push({ type: 'bisagra', color: '#16a34a', pos: cupPt, label: `Bisagra ${overlayType} (${door.name})` });

      // Agujeros de base/cruceta (2 × Ø5 separados 32mm) en el lateral/divisor de apoyo
      if (support) {
        const supportFace = isLeft ? 'cara_a' : 'cara_b'; // cara interior hacia la puerta
        const faceX = supportFace === 'cara_a' ? support.bounds.max.x : support.bounds.min.x;
        const baseZ = support.bounds.max.z - rules.hingeBaseLine;

        [-rules.hingeBaseSpacing / 2, rules.hingeBaseSpacing / 2].forEach((dyBase) => {
          const basePt = { x: faceX, y: hy + dyBase, z: baseZ };
          const uvSup = worldToPieceUV(support, basePt);
          pushHole(support.id, {
            face: supportFace,
            u: uvSup.u,
            v: uvSup.v,
            diameter: 5,
            depth: 10,
            type: 'bisagra_base',
            label: `Base bisagra (${door.code})`,
            world: basePt,
          });
        });
      }
    });

    const softLabel = rules.hingeSoftClose ? 'Cierre Suave' : 'Estándar';
    const overlayNames = {
      recta: { key: 'bisagra_recta', title: `Bisagra Cazoleta Ø35 Recta (${softLabel})`, kws: ['bisagra recta', 'bisagra cazoleta', 'bisagra'] },
      acodada: { key: 'bisagra_acodada', title: `Bisagra Cazoleta Ø35 Acodada / Codo 9 (${softLabel})`, kws: ['bisagra acodada', 'bisagra codo 9', 'bisagra'] },
      interior: { key: 'bisagra_interior', title: `Bisagra Cazoleta Ø35 Súper Acodada / Interior (${softLabel})`, kws: ['bisagra interior', 'super acodada', 'bisagra'] },
    };
    const info = overlayNames[overlayType] || overlayNames.recta;
    addHardware(info.key, info.title, 'unidad', hingeCount, `Ø35mm • ${overlayType} • ${softLabel}`, info.kws);

    if (rules.includeHandles) {
      addHardware('tirador', 'Tirador / Manija', 'unidad', 1, 'Estándar', ['tirador', 'manija']);
    }
  });

  // =========================================================================
  // 3. ESTANTES REGULABLES (Sistema 32 + 4 Soportes por estante)
  // =========================================================================
  const movableShelves = pieces.filter(p => p.role === 'estante_movil');
  movableShelves.forEach((shelf) => {
    const leftSup = verticalSupports.find(v =>
      Math.abs(v.bounds.max.x - shelf.bounds.min.x) <= 12 &&
      v.bounds.min.y <= shelf.bounds.min.y && v.bounds.max.y >= shelf.bounds.max.y
    );
    const rightSup = verticalSupports.find(v =>
      Math.abs(v.bounds.min.x - shelf.bounds.max.x) <= 12 &&
      v.bounds.min.y <= shelf.bounds.min.y && v.bounds.max.y >= shelf.bounds.max.y
    );

    const holeCount = Math.max(1, Number(rules.shelfPinHolesPerPos) || 3);
    const half = Math.floor(holeCount / 2);
    const baseY = shelf.bounds.min.y - 2; // El perno apoya debajo del estante
    const zFront = shelf.bounds.max.z - rules.shelfPinInset;
    const zBack = shelf.bounds.min.z + rules.shelfPinInset;

    [
      { sup: leftSup, face: 'cara_a', x: leftSup?.bounds.max.x },
      { sup: rightSup, face: 'cara_b', x: rightSup?.bounds.min.x },
    ].forEach(({ sup, face, x }) => {
      if (!sup) return;
      [zFront, zBack].forEach((zPos) => {
        for (let k = -half; k <= half; k++) {
          const py = baseY + k * 32;
          if (py < sup.bounds.min.y + 25 || py > sup.bounds.max.y - 25) continue;
          const pt = { x, y: py, z: zPos };
          const uv = worldToPieceUV(sup, pt);
          pushHole(sup.id, {
            face,
            u: uv.u,
            v: uv.v,
            diameter: rules.shelfPinDia,
            depth: rules.shelfPinDepth,
            type: 'sistema_32',
            label: `Sist. 32 Estante (${shelf.code})`,
            world: pt,
          });
          if (k === 0) {
            markers3D.push({ type: 'estante', color: '#0ea5e9', pos: pt, label: `Soporte ${shelf.name}` });
          }
        }
      });
    });

    addHardware('soporte_estante', 'Soporte metálico para estante regulable Ø5mm', 'unidad', 4, 'Ø5mm (4 por estante)', ['soporte estante', 'perno estante', 'piton']);
  });

  // =========================================================================
  // 4. CAJONES Y CORREDERAS (Telescópicas / Ocultas)
  // =========================================================================
  const drawerFronts = pieces.filter(p => p.role === 'frente_cajon');
  const drawerLaterals = pieces.filter(p => p.role === 'cajon_lat');

  // Estimar cantidad de cajones: usar frentes de cajón si existen, sino pares de laterales de cajón
  const drawerUnits = [];
  if (drawerFronts.length > 0) {
    drawerFronts.forEach(front => {
      // Buscar lateral de cajón asociado en la misma franja Y/X para saber profundidad real
      const assocLat = drawerLaterals.find(l =>
        l.center.y >= front.bounds.min.y - 30 &&
        l.center.y <= front.bounds.max.y + 30 &&
        l.center.x >= front.bounds.min.x - 20 &&
        l.center.x <= front.bounds.max.x + 20
      );
      drawerUnits.push({
        refPiece: front,
        slideY: assocLat ? assocLat.bounds.min.y + Math.min(45, assocLat.dy * 0.3) : front.bounds.min.y + 45,
        depth: assocLat ? assocLat.dz : null,
        xMin: front.bounds.min.x,
        xMax: front.bounds.max.x,
      });
    });
  } else if (drawerLaterals.length >= 2) {
    // Agrupar laterales por banda de Y
    const sorted = [...drawerLaterals].sort((a, b) => a.center.y - b.center.y);
    for (let i = 0; i < sorted.length; i += 2) {
      const l = sorted[i];
      const r = sorted[i + 1] || l;
      drawerUnits.push({
        refPiece: l,
        slideY: l.bounds.min.y + Math.min(45, l.dy * 0.3),
        depth: l.dz,
        xMin: Math.min(l.bounds.min.x, r.bounds.min.x),
        xMax: Math.max(l.bounds.max.x, r.bounds.max.x),
      });
    }
  }

  drawerUnits.forEach((dr) => {
    // Buscar verticales que encierran este cajón
    const leftSup = verticalSupports
      .filter(v => v.bounds.max.x <= dr.xMin + 40 && v.bounds.min.y <= dr.slideY && v.bounds.max.y >= dr.slideY)
      .sort((a, b) => b.bounds.max.x - a.bounds.max.x)[0];
    const rightSup = verticalSupports
      .filter(v => v.bounds.min.x >= dr.xMax - 40 && v.bounds.min.y <= dr.slideY && v.bounds.max.y >= dr.slideY)
      .sort((a, b) => a.bounds.min.x - b.bounds.min.x)[0];

    const availableDepth = dr.depth || (leftSup ? leftSup.dz - 40 : 450);
    // Largo comercial de corredera <= profundidad disponible
    const slideLen = [...STANDARD_SLIDE_LENGTHS].reverse().find(len => len <= availableDepth + 15) || 350;

    // Perforaciones de corredera en ambos laterales de soporte
    [
      { sup: leftSup, face: 'cara_a', x: leftSup?.bounds.max.x },
      { sup: rightSup, face: 'cara_b', x: rightSup?.bounds.min.x },
    ].forEach(({ sup, face, x }) => {
      if (!sup) return;
      const zOffsets = [rules.drawerSlideLineInset, rules.drawerSlideLineInset + 128, Math.min(slideLen - 30, rules.drawerSlideLineInset + 256)];
      zOffsets.forEach((zOff, idx) => {
        const zCoord = sup.bounds.max.z - zOff;
        if (zCoord < sup.bounds.min.z + 20) return;
        const pt = { x, y: dr.slideY, z: zCoord };
        const uv = worldToPieceUV(sup, pt);
        pushHole(sup.id, {
          face,
          u: uv.u,
          v: uv.v,
          diameter: 5,
          depth: 8,
          type: 'corredera',
          label: `Corredera ${slideLen}mm (${dr.refPiece.code})`,
          world: pt,
        });
        if (idx === 0) {
          markers3D.push({ type: 'corredera', color: '#ea580c', pos: pt, label: `Corredera ${slideLen}mm` });
        }
      });
    });

    const isOculta = rules.drawerSlideType === 'oculta';
    const softTxt = rules.drawerSlideSoftClose ? ' Cierre Suave' : '';
    const slideTitle = isOculta
      ? `Corredera Oculta Extracción Total ${slideLen}mm${softTxt}`
      : `Corredera Telescópica H45 ${slideLen}mm${softTxt}`;

    addHardware(
      `corredera_${rules.drawerSlideType}_${slideLen}`,
      slideTitle,
      'par',
      1,
      `Par ${slideLen}mm`,
      [`corredera ${slideLen}`, isOculta ? 'corredera oculta' : 'corredera telescopica', 'corredera']
    );

    if (rules.includeHandles && dr.refPiece.role === 'frente_cajon') {
      addHardware('tirador', 'Tirador / Manija', 'unidad', 1, 'Estándar', ['tirador', 'manija']);
    }
  });

  // =========================================================================
  // 5. RANURA DE FONDO (Si backPanelMethod === 'ranurado')
  // =========================================================================
  const backPanels = pieces.filter(p => p.role === 'fondo' && p.normalAxis === 'z');
  if (backPanels.length > 0 && rules.backPanelMethod === 'ranurado') {
    const mainBack = backPanels.sort((a, b) => (b.dx * b.dy) - (a.dx * a.dy))[0];
    const grooveZ = mainBack.center.z;

    pieces.forEach(p => {
      if (!STRUCTURAL_ROLES.has(p.role) || p.role === 'zocalo' || p.role === 'faja') return;
      if (p.normalAxis === 'z') return;

      // Chequear si la placa cruza la zona Z del fondo
      if (grooveZ < p.bounds.min.z + 4 || grooveZ > p.bounds.max.z - 4) return;

      const isLeftLat = p.normalAxis === 'x' && p.center.x < mainBack.center.x;
      const isRightLat = p.normalAxis === 'x' && p.center.x > mainBack.center.x;
      const isTop = p.normalAxis === 'y' && p.center.y > mainBack.center.y;
      const isBottom = p.normalAxis === 'y' && p.center.y < mainBack.center.y;

      let grooveFace = 'cara_a';
      if (isLeftLat || isBottom) grooveFace = 'cara_a';
      else if (isRightLat || isTop) grooveFace = 'cara_b';
      else return;

      const p1 = { x: p.center.x, y: p.center.y, z: grooveZ };
      const p2 = { x: p.center.x, y: p.center.y, z: grooveZ };

      if (p.normalAxis === 'x') {
        p1.y = Math.max(p.bounds.min.y, mainBack.bounds.min.y);
        p2.y = Math.min(p.bounds.max.y, mainBack.bounds.max.y);
      } else if (p.normalAxis === 'y') {
        p1.x = Math.max(p.bounds.min.x, mainBack.bounds.min.x);
        p2.x = Math.min(p.bounds.max.x, mainBack.bounds.max.x);
      }

      const uv1 = worldToPieceUV(p, p1);
      const uv2 = worldToPieceUV(p, p2);
      if (Math.hypot(uv2.u - uv1.u, uv2.v - uv1.v) < 50) return;

      machiningsByPiece[p.id].grooves.push({
        id: `R_${p.id}`,
        face: grooveFace,
        u1: uv1.u,
        v1: uv1.v,
        u2: uv2.u,
        v2: uv2.v,
        width: rules.backGrooveWidth,
        depth: rules.backGrooveDepth,
        label: `Ranura Fondo ${rules.backGrooveWidth}×${rules.backGrooveDepth}mm`,
      });
    });
  } else if (backPanels.length > 0 && rules.backPanelMethod === 'clavado') {
    const mainBack = backPanels[0];
    const perimeter = 2 * (mainBack.dx + mainBack.dy);
    const nails = Math.max(12, Math.ceil(perimeter / 180));
    addHardware('clavos_fondo', 'Tornillos 3×20mm / Clavos para Fondo', 'unidad', nails, 'Cada ~180mm en perímetro', ['clavo', 'tornillo 3x20']);
  }

  // =========================================================================
  // 6. PATAS / REGATONES (si no tiene zócalo o según configuración)
  // =========================================================================
  if (rules.includeLegs && pieces.length > 0) {
    const minX = Math.min(...pieces.map(p => p.bounds.min.x));
    const maxX = Math.max(...pieces.map(p => p.bounds.max.x));
    const totalWidth = maxX - minX;
    const hasZocalo = pieces.some(p => p.role === 'zocalo');
    const legQty = totalWidth > 1100 ? 6 : 4;
    addHardware(
      hasZocalo ? 'regaton_zocalo' : 'pata_regulable',
      hasZocalo ? 'Regatón nivelador para base/zócalo' : 'Pata regulable PVC / Aluminio',
      'unidad',
      legQty,
      totalWidth > 1100 ? '6 puntos de apoyo' : '4 puntos de apoyo',
      hasZocalo ? ['regaton', 'deslizador', 'pata'] : ['pata regulable', 'pata', 'regaton']
    );
  }

  // =========================================================================
  // 7. TAPACANTOS ESTIMADOS Y DESPIECE COMPATIBLE CON TALLER KATMANDÚ
  // =========================================================================
  let edgeBandMeters = 0;
  const cutlist = pieces.map(p => {
    const isVisibleFront = p.role?.startsWith('puerta') || p.role === 'frente_cajon';
    const isFondo = p.role === 'fondo';
    const eL1 = !isFondo;
    const eL2 = isVisibleFront;
    const eW1 = isVisibleFront;
    const eW2 = isVisibleFront;

    const pieceEdgeMm = (eL1 ? p.length : 0) + (eL2 ? p.length : 0) + (eW1 ? p.width : 0) + (eW2 ? p.width : 0);
    edgeBandMeters += pieceEdgeMm / 1000;

    const opCount = (machiningsByPiece[p.id]?.holes.length || 0) + (machiningsByPiece[p.id]?.grooves.length || 0);

    return {
      piece_name: `${p.code} - ${p.name}`,
      qty: 1,
      length: Math.round(p.length),
      width: Math.round(p.width),
      thickness: Math.round(p.thickness),
      material: p.material || (p.thickness <= 6 ? 'MDF 3mm' : 'Melamina 18mm'),
      grain: true,
      edge_L1: eL1,
      edge_L2: eL2,
      edge_W1: eW1,
      edge_W2: eW2,
      notes: opCount > 0 ? `${opCount} mecanizados` : '',
    };
  });

  if (edgeBandMeters > 0) {
    const roundedMeters = Math.ceil(edgeBandMeters * 1.15); // +15% desperdicio
    addHardware('tapacanto_est', 'Tapacanto PVC (estimado +15% merma)', 'metro', roundedMeters, `${r1(edgeBandMeters)}m netos`, ['tapacanto', 'canto pvc']);
  }

  const hardwareList = Array.from(hardwareTotals.values()).map(item => ({
    ...item,
    subtotal: r1(item.qty * item.unitCost),
  }));

  const totalHardwareCost = hardwareList.reduce((acc, item) => acc + item.subtotal, 0);
  const totalHoles = Object.values(machiningsByPiece).reduce((acc, m) => acc + m.holes.length, 0);
  const totalGrooves = Object.values(machiningsByPiece).reduce((acc, m) => acc + m.grooves.length, 0);

  return {
    joints: detectedJoints,
    hardwareList,
    totalHardwareCost,
    machiningsByPiece,
    markers3D,
    cutlist,
    stats: {
      pieceCount: pieces.length,
      jointCount: detectedJoints.filter(j => j.jointType !== 'ninguno').length,
      totalHoles,
      totalGrooves,
      totalHardwareItems: hardwareList.reduce((acc, h) => acc + (h.unit === 'metro' ? 0 : h.qty), 0),
    },
  };
}
