import React, { useState, useRef, useEffect } from 'react';
import { 
  Hammer, 
  LayoutDashboard, 
  Kanban, 
  Layers, 
  Calculator, 
  WalletCards, 
  TrendingUp, 
  Settings, 
  BadgeDollarSign, 
  ShoppingCart, 
  Sun, 
  Moon, 
  Menu, 
  X, 
  Pin, 
  PinOff, 
  ChevronRight,
  Sparkles,
  Factory,
  LogOut,
  User,
  Users,
  BarChart3,
  Box
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export default function Navbar({ activeTab, setActiveTab, summary, settings, darkMode, toggleDarkMode, authRequired, authUser, onLogout }) {
  const currency = settings?.currency_symbol || '$';

  // Control de menú lateral auto-ocultable
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(() => {
    return localStorage.getItem('tk_sidebar_pinned') === 'true';
  });

  const closeTimerRef = useRef(null);

  const navItems = [
    { id: 'dashboard', label: 'Tablero General', shortLabel: 'Tablero', icon: LayoutDashboard, desc: 'Métricas y accesos rápidos' },
    { id: 'indicators', label: 'Indicadores del Negocio', shortLabel: 'Indicadores', icon: BarChart3, desc: 'Canales, ventas, ticket medio y KPIs' },
    { id: 'orders', label: 'Seguimiento de Pedidos', shortLabel: 'Pedidos', icon: Kanban, desc: 'Kanban y producción de taller' },
    { id: 'clients', label: 'Maestro de Clientes', shortLabel: 'Clientes', icon: Users, desc: 'Agenda, alertas y estadísticas' },
    { id: 'purchases', label: 'Programar Compras', shortLabel: 'Compras', icon: ShoppingCart, desc: 'Placas, herrajes e insumos' },
    { id: 'catalog', label: 'Catálogo & Planos', shortLabel: 'Catálogo', icon: Layers, desc: 'Muebles, planos y despieces' },
    { id: 'inventor', label: 'Inventor 3D & Mecanizados', shortLabel: 'Inventor 3D', icon: Box, desc: 'Importar STEP, herrajes y planos CNC' },
    { id: 'estimator', label: 'Costos & Cotizador', shortLabel: 'Cotizador', icon: Calculator, desc: 'Presupuestos y margen de ganancia' },
    { id: 'overhead', label: 'Costos Indirectos & Carga Fabril', shortLabel: 'Carga Fabril', icon: Factory, desc: 'Alquiler, amortizaciones y tasa/hora' },
    { id: 'cashflow', label: 'Movimientos de Caja', shortLabel: 'Caja', icon: WalletCards, desc: 'Cobros y gastos diarios' },
    { id: 'financial', label: 'Posición Económica & Fin.', shortLabel: 'Posición Fin.', icon: TrendingUp, desc: 'Balance, rentabilidad y deuda' },
    { id: 'materials', label: 'Insumos & Config', shortLabel: 'Configuración', icon: Settings, desc: 'Precios por hora, madera y taller' },
  ];

  const currentItem = navItems.find(i => i.id === activeTab) || navItems[0];
  const CurrentIcon = currentItem.icon;

  const canHoverDesktop = () =>
    typeof window !== 'undefined' &&
    window.innerWidth >= 1024 &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Manejo de eventos de mouse solo en escritorio (evita conflictos táctiles en iPhone/iPad)
  const handleMouseEnter = () => {
    if (!canHoverDesktop()) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsSidebarOpen(true);
  };

  const handleMouseLeave = () => {
    if (!canHoverDesktop()) return;
    if (!isPinned) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setIsSidebarOpen(false);
      }, 220);
    }
  };

  const togglePin = () => {
    const next = !isPinned;
    setIsPinned(next);
    localStorage.setItem('tk_sidebar_pinned', String(next));
    if (next) {
      setIsSidebarOpen(true);
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // En móvil/iPad vertical, ignorar isPinned para que el menú nunca bloquee la pantalla
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effectivePinned = isDesktop && isPinned;
  const isVisible = isSidebarOpen || effectivePinned;

  const mobileBottomItems = [
    { id: 'dashboard', label: 'Tablero', icon: LayoutDashboard },
    { id: 'orders', label: 'Pedidos', icon: Kanban },
    { id: 'estimator', label: 'Cotizador', icon: Calculator },
    { id: 'cashflow', label: 'Caja', icon: WalletCards },
  ];

  return (
    <>
      {/* 1. ZONA SENSIBLE AL CURSOR EN EL BORDE IZQUIERDO (Solo escritorio PC) */}
      <div 
        onMouseEnter={handleMouseEnter}
        className="hidden lg:block fixed top-0 left-0 bottom-0 w-3 z-40 cursor-pointer"
        title="Mueve el cursor aquí para desplegar el menú lateral"
      />

      {/* 2. PESTAÑA FLOTANTE DISCRETA EN EL BORDE IZQUIERDO (Solo escritorio PC) */}
      {!isVisible && (
        <div 
          onMouseEnter={handleMouseEnter}
          onClick={() => setIsSidebarOpen(true)}
          className="hidden lg:flex fixed top-24 left-0 z-40 bg-[#3a4537]/95 hover:bg-[#6d4023] text-[#f4f3f0] hover:text-white px-2 py-3 rounded-r-xl shadow-xl border-y border-r border-[#bcbcba]/35 cursor-pointer transition-all duration-200 flex-col items-center gap-1 group"
          title="Menú Lateral de Navegación (Pasa el cursor para abrir)"
        >
          <Menu className="w-4 h-4 transition-transform group-hover:scale-110" />
          <span className="text-[9px] font-black tracking-widest uppercase [writing-mode:vertical-lr] rotate-180 text-[#bcbcba] group-hover:text-white">
            Menú
          </span>
        </div>
      )}

      {/* 3. TELÓN DE FONDO (Backdrop táctil cuando no está anclado) */}
      {isSidebarOpen && !effectivePinned && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 transition-opacity duration-300"
        />
      )}

      {/* 4. MENÚ LATERAL DESLIZABLE AUTO-OCULTABLE */}
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`fixed top-0 left-0 bottom-0 w-72 bg-[#3a4537] text-white shadow-2xl z-50 flex flex-col border-r border-[#463a2c] transition-transform duration-300 ease-out select-none ${
          isVisible ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Cabecera del Menú Lateral */}
        <div className="p-4 border-b border-[#463a2c] flex items-center justify-between bg-[#2d362b]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden shadow-md border border-[#bcbcba]/70 bg-[#d6d1c6] shrink-0">
              <img
                src="/logo-kmnd.png"
                alt="KMND"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm tracking-wide text-[#f4f3f0]">
                  {settings?.business_name || 'TALLER KATMANDÚ'}
                </span>
              </div>
              <p className="text-[10px] text-[#bcbcba] font-medium">
                {settings?.tagline || 'KMND • Carpintería a Medida'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Botón para anclar / desanclar (solo PC) */}
            <button
              onClick={togglePin}
              className={`hidden lg:inline-flex p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                isPinned 
                  ? 'bg-amber-600/30 text-amber-400 border border-amber-600/50' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
              title={isPinned ? 'Desanclar menú (se ocultará automáticamente)' : 'Fijar menú lateral fijo'}
            >
              {isPinned ? <Pin className="w-4 h-4 fill-amber-400 text-amber-400" /> : <PinOff className="w-4 h-4" />}
            </button>

            {/* Botón cerrar si no está pinned */}
            {!effectivePinned && (
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 rounded-lg text-[#bcbcba] hover:text-white hover:bg-[#463a2c] transition-colors cursor-pointer"
                title="Cerrar menú"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Indicador de Auto-Ocultado (solo PC escritorio) */}
        {isDesktop && !isPinned && (
          <div className="bg-slate-950/40 px-4 py-1.5 text-[10px] text-amber-400/80 border-b border-slate-800/60 flex items-center justify-between">
            <span>⚡ Menú lateral activo</span>
            <span className="text-slate-500">Se oculta al retirar cursor</span>
          </div>
        )}

        {/* Lista de Secciones de Navegación */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 scrollbar-thin">
          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Módulos del Taller
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  if (!isPinned) {
                    setIsSidebarOpen(false);
                  }
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-gradient-to-r from-[#8c4416] to-[#6d4023] text-white font-bold shadow-md shadow-black/30 border border-[#e0ae7f]/45'
                    : 'text-[#f2f0eb] hover:text-white hover:bg-[#2a3328] font-medium border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    isActive 
                      ? 'bg-white/20 text-white' 
                      : 'bg-[#262f24] text-[#e0ae7f] group-hover:text-white group-hover:bg-[#8c4416]'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    <div className={`text-[10px] truncate ${isActive ? 'text-[#f7e7d8]' : 'text-[#c9c6be]'}`}>
                      {item.desc}
                    </div>
                  </div>
                </div>

                <ChevronRight className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                  isActive ? 'text-amber-200 translate-x-0.5' : 'text-slate-600 group-hover:text-slate-400 group-hover:translate-x-0.5'
                }`} />
              </button>
            );
          })}
        </div>

        {/* Resumen Financiero Rápido en Sidebar */}
        <div className="p-3 border-t border-[#463a2c] bg-[#2a3328] space-y-2">
          <div className="text-[10px] uppercase font-bold text-[#dedbd5] tracking-wider px-1">
            Estado Rápido de Caja
          </div>

          <div className="bg-[#1d241c] p-2.5 rounded-xl border border-[#5a4b3a] flex items-center justify-between text-xs">
            <span className="text-[#dedbd5] font-medium">Disponible:</span>
            <span className="font-black text-[#63e09f]">
              {formatCurrency(summary?.financiera?.saldoTotalDisponible || 0, currency)}
            </span>
          </div>

          <div className="bg-[#1d241c] p-2.5 rounded-xl border border-[#5a4b3a] flex items-center justify-between text-xs">
            <span className="text-[#dedbd5] font-medium">A Cobrar:</span>
            <span className="font-black text-[#f2b578]">
              {formatCurrency(summary?.financiera?.cuentasACobrar || 0, currency)}
            </span>
          </div>
        </div>

        {/* Pie del Menú: Botón Tema y Cerrar Sesión */}
        <div className="p-3 border-t border-[#463a2c] bg-[#252c23] space-y-2">
          <button
            onClick={toggleDarkMode}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#463a2c] hover:bg-[#574837] text-[#f4f3f0] border border-[#bcbcba]/25 text-xs font-semibold cursor-pointer transition-colors shadow-xs"
          >
            {darkMode ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>Cambiar a Modo Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-sky-300" />
                <span>Cambiar a Modo Oscuro</span>
              </>
            )}
          </button>

          {authRequired && onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 border border-rose-800/60 text-xs font-semibold cursor-pointer transition-colors"
              title="Cerrar sesión actual"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              <span>Cerrar Sesión ({authUser || 'katmandu'})</span>
            </button>
          )}
        </div>
      </aside>

      {/* 5. BARRA SUPERIOR COMPACTA Y MODERNA */}
      <header className="bg-[#3a4537] text-white shadow-md sticky top-0 z-30 border-b border-[#463a2c] safe-top">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 gap-2">
            
            {/* Lado Izquierdo: Logo KMND + Botón Menú + Sección Activa */}
            <div className="flex items-center gap-3">
              {/* Botón Disparador del Menú Lateral */}
              <button
                onMouseEnter={handleMouseEnter}
                onClick={() => setIsSidebarOpen(prev => !prev)}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#8c4416] hover:bg-[#a8561e] text-white font-black text-xs shadow-md cursor-pointer transition-all duration-150 border border-[#e0ae7f]/55"
                title="Pasa el cursor o haz clic para abrir el menú lateral"
              >
                <Menu className="w-4 h-4" />
                <span className="hidden sm:inline">Menú</span>
              </button>

              {/* Emblema KMND */}
              <button
                onClick={() => setActiveTab('dashboard')}
                className="w-9 h-9 rounded-lg overflow-hidden border border-[#d6d3cc] bg-[#d6d1c6] shadow-xs shrink-0 cursor-pointer hover:scale-105 transition-transform"
                title="Ir al Tablero General - Taller Katmandú (KMND)"
              >
                <img src="/logo-kmnd.png" alt="KMND" className="w-full h-full object-cover" />
              </button>

              {/* Título de la Sección Actual */}
              <div className="flex items-center gap-2 pl-2 border-l border-[#d6d3cc]/35">
                <CurrentIcon className="w-4 h-4 text-[#f0b984] shrink-0" />
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-white tracking-wide">
                    {currentItem.label}
                  </span>
                  <span className="hidden md:inline text-[11px] text-[#dedbd5] font-medium">
                    — {currentItem.desc}
                  </span>
                </div>
              </div>
            </div>

            {/* Lado Derecho: Indicadores Rápidos y Switch Tema */}
            <div className="flex items-center gap-3">
              {/* Indicadores rápidos (escritorio) */}
              <div className="hidden lg:flex items-center gap-2.5 text-xs">
                {/* Caja real */}
                <div className="bg-[#1b221a] border border-[#63e09f]/35 px-3 py-1 rounded-lg flex items-center gap-2 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-[#4dc488] animate-pulse"></span>
                  <span className="text-[#dedbd5] text-[11px] font-medium">Caja:</span>
                  <span className="font-black text-[#63e09f] text-xs">
                    {formatCurrency(summary?.financiera?.saldoTotalDisponible || 0, currency)}
                  </span>
                </div>

                {/* A cobrar */}
                <div className="bg-[#1b221a] border border-[#f2b578]/35 px-3 py-1 rounded-lg flex items-center gap-2 shadow-xs">
                  <BadgeDollarSign className="w-3.5 h-3.5 text-[#f2b578]" />
                  <span className="text-[#dedbd5] text-[11px] font-medium">A Cobrar:</span>
                  <span className="font-black text-[#f2b578] text-xs">
                    {formatCurrency(summary?.financiera?.cuentasACobrar || 0, currency)}
                  </span>
                </div>

                {/* En Taller */}
                <div className="bg-[#1b221a] border border-[#7ad1db]/35 px-3 py-1 rounded-lg flex items-center gap-2 shadow-xs">
                  <span className="text-[#dedbd5] text-[11px] font-medium">En Taller:</span>
                  <span className="font-black text-[#7ad1db] text-xs">
                    {summary?.pipeline?.estados?.filter(e => !['entregado', 'cancelado', 'presupuesto'].includes(e.status)).reduce((acc, curr) => acc + curr.count, 0) || 0}
                  </span>
                </div>
              </div>

              {/* Botón Switch Modo Claro / Oscuro */}
              <button
                onClick={toggleDarkMode}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-amber-500/50 transition-colors text-xs font-semibold cursor-pointer shadow-xs"
                title={darkMode ? 'Cambiar a Tema Claro' : 'Cambiar a Tema Oscuro'}
              >
                {darkMode ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline text-amber-300 text-xs">Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-sky-300" />
                    <span className="hidden sm:inline text-slate-300 text-xs">Oscuro</span>
                  </>
                )}
              </button>

              {authRequired && onLogout && (
                <button
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-900/70 text-slate-200 hover:text-rose-200 border border-slate-700 hover:border-rose-600/60 transition-colors text-xs font-semibold cursor-pointer shadow-xs"
                  title={`Cerrar sesión (${authUser || 'katmandu'})`}
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-400" />
                  <span className="hidden sm:inline text-xs">Salir</span>
                </button>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* 6. BARRA DE NAVEGACIÓN INFERIOR NATIVA PARA IPHONE / MÓVIL */}
      <nav
        aria-label="Navegación móvil rápida"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#3a4537]/98 backdrop-blur-md border-t border-[#463a2c] shadow-[0_-4px_20px_rgba(0,0,0,0.22)] safe-bottom"
      >
        <div className="grid grid-cols-5 items-center pt-1.5 px-1">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsSidebarOpen(false);
                }}
                className={`flex flex-col items-center justify-center py-1 rounded-xl transition-all cursor-pointer ${
                  isActive
                    ? 'text-white bg-[#8c4416] shadow-sm border border-[#e0ae7f]/50'
                    : 'text-[#dedbd5] active:bg-[#2d362b]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold mt-0.5 leading-tight">{item.label}</span>
              </button>
            );
          })}

          <button
            onClick={() => setIsSidebarOpen(prev => !prev)}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-all cursor-pointer ${
              isSidebarOpen || !mobileBottomItems.some(i => i.id === activeTab)
                ? 'text-[#f4f3f0] bg-[#496566]/90 shadow-xs'
                : 'text-[#bcbcba] active:bg-[#2d362b]'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-bold mt-0.5 leading-tight">Más</span>
          </button>
        </div>
      </nav>
    </>
  );
}
