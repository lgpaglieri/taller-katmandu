import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Eye,
  Layers,
  Maximize2,
  Sparkles,
  Crosshair,
  RotateCcw,
} from 'lucide-react';
import { getRoleInfo } from '../utils/inventorCadEngine';

export default function InventorViewer3D({
  pieces = [],
  markers3D = [],
  selectedPieceId = null,
  onSelectPiece,
  darkMode = false,
}) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const pieceMeshesRef = useRef(new Map());
  const markersGroupRef = useRef(null);
  const asmMetricsRef = useRef({ center: new THREE.Vector3(500, 400, 250), radius: 900 });

  const [colorMode, setColorMode] = useState('role'); // 'role' | 'cad' | 'xray'
  const [explodeFactor, setExplodeFactor] = useState(0); // 0 .. 1
  const [showMarkers, setShowMarkers] = useState(true);
  const [hoveredName, setHoveredName] = useState('');

  // Inicializar escena Three.js una sola vez
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = el.clientWidth || 640;
    const height = el.clientHeight || 460;

    const camera = new THREE.PerspectiveCamera(40, width / height, 5, 50000);
    camera.position.set(1600, 1150, 1850);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 18000;
    controls.minDistance = 80;
    controlsRef.current = controls;

    // Iluminación estudio técnico limpia
    const hemi = new THREE.HemisphereLight(0xffffff, 0x6b7280, 1.1);
    hemi.position.set(0, 3000, 0);
    scene.add(hemi);

    const dir1 = new THREE.DirectionalLight(0xffffff, 0.95);
    dir1.position.set(1800, 2600, 2200);
    scene.add(dir1);

    const dir2 = new THREE.DirectionalLight(0xfef3c7, 0.45);
    dir2.position.set(-1600, 1200, -1400);
    scene.add(dir2);

    // Grilla de piso
    const grid = new THREE.GridHelper(3600, 36, 0x94a3b8, 0xcbd5e1);
    grid.position.y = -0.5;
    grid.material.opacity = 0.35;
    grid.material.transparent = true;
    scene.add(grid);

    // Grupos de piezas y marcadores
    const piecesGroup = new THREE.Group();
    piecesGroup.name = 'piecesGroup';
    scene.add(piecesGroup);

    const markersGroup = new THREE.Group();
    markersGroup.name = 'markersGroup';
    scene.add(markersGroup);
    markersGroupRef.current = markersGroup;

    // Raycaster para selección por clic
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const getIntersections = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meshes = Array.from(pieceMeshesRef.current.values());
      return raycaster.intersectObjects(meshes, false);
    };

    const onPointerDown = (ev) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev) => {
      const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (dist > 6) return; // Fue un arrastre de cámara, no clic
      const hits = getIntersections(ev);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.pieceId;
        if (hitId && onSelectPiece) onSelectPiece(hitId);
      }
    };

    const onPointerMove = (ev) => {
      const hits = getIntersections(ev);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredName(hits[0].object.userData?.label || '');
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredName('');
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver
    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth || 640;
      const h = el.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      renderer.dispose();
    };
  }, [onSelectPiece]);

  // Fondo según tema claro / oscuro
  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.background = new THREE.Color(darkMode ? 0x0f172a : 0xf1f5f9);
  }, [darkMode]);

  // Reconstruir mallas cuando cambian las piezas
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const piecesGroup = scene.getObjectByName('piecesGroup');
    if (!piecesGroup) return;

    // Limpiar geometrías previas
    while (piecesGroup.children.length > 0) {
      const obj = piecesGroup.children[0];
      piecesGroup.remove(obj);
      obj.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    }
    pieceMeshesRef.current.clear();

    if (!pieces || pieces.length === 0) return;

    // Calcular centro global del mueble
    const box = new THREE.Box3();
    pieces.forEach(p => {
      box.expandByPoint(new THREE.Vector3(p.bounds.min.x, p.bounds.min.y, p.bounds.min.z));
      box.expandByPoint(new THREE.Vector3(p.bounds.max.x, p.bounds.max.y, p.bounds.max.z));
    });
    const asmCenter = new THREE.Vector3();
    const asmSize = new THREE.Vector3();
    box.getCenter(asmCenter);
    box.getSize(asmSize);
    const radius = Math.max(300, asmSize.length() * 0.55);
    asmMetricsRef.current = { center: asmCenter, radius, size: asmSize };

    // Crear cada placa
    pieces.forEach((p) => {
      let geometry;
      if (p.positions && p.positions.length >= 9) {
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
        if (p.indices) {
          geometry.setIndex(new THREE.BufferAttribute(p.indices, 1));
        }
        // Centrar geometría respecto al centro de la pieza para que explode sea limpio
        geometry.translate(-p.center.x, -p.center.y, -p.center.z);
        geometry.computeVertexNormals();
      } else {
        geometry = new THREE.BoxGeometry(p.dx, p.dy, p.dz);
      }

      const roleInfo = getRoleInfo(p.role);
      const baseColor = new THREE.Color(roleInfo.color);

      const material = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.55,
        metalness: 0.08,
        transparent: false,
        opacity: 1,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(p.center.x, p.center.y, p.center.z);

      const dirVec = new THREE.Vector3(
        p.center.x - asmCenter.x,
        p.center.y - asmCenter.y,
        p.center.z - asmCenter.z
      );
      if (dirVec.lengthSq() < 1) dirVec.set(0, 1, 0);

      mesh.userData = {
        pieceId: p.id,
        label: `${p.code} • ${p.name} (${p.length}×${p.width}×${p.thickness}mm)`,
        basePos: new THREE.Vector3(p.center.x, p.center.y, p.center.z),
        explodeVec: dirVec,
        roleColor: roleInfo.color,
        cadColor: p.originalColor || (p.thickness <= 6 ? '#d6d3d1' : '#e7dcc8'),
      };

      // Bordes técnicos limpios
      const edgeGeo = new THREE.EdgesGeometry(geometry, 25);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.45 });
      const wireframe = new THREE.LineSegments(edgeGeo, edgeMat);
      mesh.add(wireframe);
      mesh.userData.wireframe = wireframe;

      piecesGroup.add(mesh);
      pieceMeshesRef.current.set(p.id, mesh);
    });

    // Encuadrar cámara en vista isométrica
    fitCamera('iso');
  }, [pieces]);

  // Actualizar colores, selección, modo Rayos X y vista explosionada sin reconstruir geometrías
  useEffect(() => {
    const meshes = pieceMeshesRef.current;
    meshes.forEach((mesh, id) => {
      const isSelected = id === selectedPieceId;
      const mat = mesh.material;
      const { basePos, explodeVec, roleColor, cadColor, wireframe } = mesh.userData;

      if (colorMode === 'cad') {
        mat.color.set(cadColor);
      } else {
        mat.color.set(roleColor);
      }

      if (colorMode === 'xray') {
        mat.transparent = true;
        mat.opacity = isSelected ? 0.85 : 0.25;
        mat.depthWrite = isSelected;
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
      }

      if (isSelected) {
        mat.emissive.setHex(0xd97706);
        mat.emissiveIntensity = 0.45;
        if (wireframe) {
          wireframe.material.color.setHex(0xf59e0b);
          wireframe.material.opacity = 1;
        }
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        if (wireframe) {
          wireframe.material.color.setHex(darkMode ? 0x0f172a : 0x1e293b);
          wireframe.material.opacity = colorMode === 'xray' ? 0.5 : 0.38;
        }
      }

      // Explosión suave
      mesh.position.copy(basePos).addScaledVector(explodeVec, explodeFactor * 0.65);
    });
  }, [selectedPieceId, colorMode, explodeFactor, darkMode, pieces]);

  // Actualizar marcadores 3D de herrajes
  useEffect(() => {
    const group = markersGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    }

    if (!showMarkers || !markers3D || markers3D.length === 0) return;

    const sphereGeo = new THREE.SphereGeometry(9, 10, 10);
    const matCache = new Map();

    markers3D.forEach((m) => {
      if (!matCache.has(m.color)) {
        matCache.set(
          m.color,
          new THREE.MeshBasicMaterial({ color: new THREE.Color(m.color) })
        );
      }
      const dot = new THREE.Mesh(sphereGeo, matCache.get(m.color));
      dot.position.set(m.pos.x, m.pos.y, m.pos.z);
      group.add(dot);
    });
  }, [markers3D, showMarkers]);

  const fitCamera = (preset = 'iso') => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const { center, radius } = asmMetricsRef.current;
    const dist = radius * 2.25;

    if (preset === 'front') {
      camera.position.set(center.x, center.y, center.z + dist);
    } else if (preset === 'side') {
      camera.position.set(center.x + dist, center.y, center.z);
    } else if (preset === 'top') {
      camera.position.set(center.x, center.y + dist, center.z + 10);
    } else {
      camera.position.set(center.x + dist * 0.72, center.y + dist * 0.48, center.z + dist * 0.85);
    }

    controls.target.copy(center);
    controls.update();
  };

  return (
    <div className="relative flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      {/* Barra de controles del visor 3D */}
      <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'role', label: 'Por Rol', icon: Layers },
            { id: 'cad', label: 'Natural', icon: Eye },
            { id: 'xray', label: 'Rayos X', icon: Sparkles },
          ].map(mode => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                onClick={() => setColorMode(mode.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  colorMode === mode.id
                    ? 'bg-[#8c4416] text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {mode.label}
              </button>
            );
          })}

          <button
            onClick={() => setShowMarkers(v => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              showMarkers
                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
            }`}
            title="Mostrar u ocultar puntos de Minifix, bisagras, correderas y soportes en 3D"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Herrajes 3D
          </button>
        </div>

        {/* Vistas de cámara */}
        <div className="flex items-center gap-1">
          {[
            { id: 'iso', label: 'Iso' },
            { id: 'front', label: 'Frente' },
            { id: 'side', label: 'Lateral' },
            { id: 'top', label: 'Planta' },
          ].map(v => (
            <button
              key={v.id}
              onClick={() => fitCamera(v.id)}
              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#8c4416] cursor-pointer"
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Canvas 3D */}
      <div className="relative w-full h-[420px] sm:h-[490px]">
        <div ref={containerRef} className="w-full h-full" />

        {/* Badge de pieza bajo el cursor */}
        {hoveredName && (
          <div className="pointer-events-none absolute top-3 left-3 bg-slate-900/85 text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg shadow-md border border-slate-700">
            {hoveredName}
          </div>
        )}

        {/* Ayuda rápida de navegación */}
        <div className="pointer-events-none absolute bottom-3 left-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300 shadow-xs">
          <b>Clic en pieza:</b> seleccionar/editar rol • <b>Arrastrar:</b> rotar • <b>Rueda:</b> zoom • <b>Clic der.:</b> mover
        </div>

        {/* Leyenda de colores de marcadores */}
        {showMarkers && (
          <div className="pointer-events-none absolute top-3 right-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] space-y-1 shadow-xs">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Minifix / Unión</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block" /> Bisagras Ø35</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-600 inline-block" /> Correderas</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> Est. Móvil (Sist. 32)</div>
          </div>
        )}
      </div>

      {/* Control inferior: Vista Explosionada */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-1">
          <Maximize2 className="w-4 h-4 text-[#8c4416] shrink-0" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0">
            Vista Explosionada:
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(explodeFactor * 100)}
            onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
            className="w-full max-w-xs accent-[#8c4416] cursor-pointer"
          />
          <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 w-10 text-right">
            {Math.round(explodeFactor * 100)}%
          </span>
        </div>

        {explodeFactor > 0 && (
          <button
            onClick={() => setExplodeFactor(0)}
            className="text-[11px] font-bold text-[#8c4416] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Armar
          </button>
        )}
      </div>
    </div>
  );
}
