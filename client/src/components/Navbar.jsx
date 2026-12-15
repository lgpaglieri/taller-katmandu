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
  User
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
    { id: 'orders', label: 'Seguimiento de Pedidos', shortLabel: 'Pedidos', icon: Kanban, desc: 'Kanban y producción de taller' },
    { id: 'purchases', label: 'Programar Compras', shortLabel: 'Compras', icon: ShoppingCart, desc: 'Placas, herrajes e insumos' },
    { id: 'catalog', label: 'Catálogo & Planos', shortLabel: 'Catálogo', icon: Layers, desc: 'Muebles, planos y despieces' },
    { id: 'estimator', label: 'Costos & Cotizador', shortLabel: 'Cotizador', icon: Calculator, desc: 'Presupuestos y margen de ganancia' },
    { id: 'overhead', label: 'Costos Indirectos & Carga Fabril', shortLabel: 'Carga Fabril', icon: Factory, desc: 'Alquiler, amortizaciones y tasa/hora' },
    { id: 'cashflow', label: 'Movimientos de Caja', shortLabel: 'Caja', icon: WalletCards, desc: 'Cobros y gastos diarios' },
    { id: 'financial', label: 'Posición Económica & Fin.', shortLabel: 'Posición Fin.', icon: TrendingUp, desc: 'Balance, rentabilidad y deuda' },
    { id: 'materials', label: 'Insumos & Config', shortLabel: 'Configuración', icon: Settings, desc: 'Precios por hora, madera y taller' },
  ];

  const currentItem = navItems.find(i => i.id === activeTab) || navItems[0];
  const CurrentIcon = currentItem.icon;

  // Manejo de eventos de mouse con grace period para auto-ocultado fluido
  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsSidebarOpen(true);
  };

  const handleMouseLeave = () => {
    if (!isPinned) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setIsSidebarOpen(false);
      }, 220); // 220ms de gracia para evitar cierres bruscos si el cursor roza el borde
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

  const isVisible = isSidebarOpen || isPinned;

  return (
    <>
      {/* 1. ZONA SENSIBLE AL CURSOR EN EL BORDE IZQUIERDO DE LA PANTALLA (Trigger invisible) */}
      <div 
        onMouseEnter={handleMouseEnter}
        className="fixed top-0 left-0 bottom-0 w-3 z-40 cursor-pointer"
        title="Mueve el cursor aquí para desplegar el menú lateral"
      />

      {/* 2. PESTAÑA FLOTANTE DISCRETA EN EL BORDE IZQUIERDO (Guía visual cuando el menú está oculto) */}
      {!isVisible && (
        <div 
          onMouseEnter={handleMouseEnter}
          onClick={() => setIsSidebarOpen(true)}
          className="fixed top-24 left-0 z-40 bg-slate-900/90 hover:bg-amber-600 text-amber-400 hover:text-white px-2 py-3 rounded-r-xl shadow-xl border-y border-r border-amber-600/40 cursor-pointer transition-all duration-200 flex flex-col items-center gap-1 group"
          title="Menú Lateral de Navegación (Pasa el cursor para abrir)"
        >
          <Menu className="w-4 h-4 transition-transform group-hover:scale-110" />
          <span className="text-[9px] font-black tracking-widest uppercase [writing-mode:vertical-lr] rotate-180 text-amber-300 group-hover:text-white">
            Menú
          </span>
        </div>
      )}

      {/* 3. TELÓN DE FONDO (Backdrop suave cuando no está anclado) */}
      {isSidebarOpen && !isPinned && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-40 transition-opacity duration-300"
        />
      )}

      {/* 4. MENÚ LATERAL DESLIZABLE AUTO-OCULTABLE */}
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`fixed top-0 left-0 bottom-0 w-72 bg-[#162215] text-white shadow-2xl z-50 flex flex-col border-r border-amber-800/40 transition-transform duration-300 ease-out select-none ${
          isVisible ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Cabecera del Menú Lateral */}
        <div className="p-4 border-b border-amber-900/50 flex items-center justify-between bg-[#111a10]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden shadow-md border border-[#d6d1c6]/50 bg-[#d6d1c6] shrink-0">
              <img
                src="/logo-kmnd.png"
                alt="KMND"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm tracking-wide text-[#e8e3d8]">
                  {settings?.business_name || 'TALLER KATMANDÚ'}
                </span>
              </div>
              <p className="text-[10px] text-amber-300/80 font-medium">
                {settings?.tagline || 'KMND • Carpintería a Medida'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Botón para anclar / desanclar */}
            <button
              onClick={togglePin}
              className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                isPinned 
                  ? 'bg-amber-600/30 text-amber-400 border border-amber-600/50' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
              title={isPinned ? 'Desanclar menú (se ocultará automáticamente)' : 'Fijar menú lateral fijo'}
            >
              {isPinned ? <Pin className="w-4 h-4 fill-amber-400 text-amber-400" /> : <PinOff className="w-4 h-4" />}
            </button>

            {/* Botón cerrar si no está pinned */}
            {!isPinned && (
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                title="Cerrar menú"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Indicador de Auto-Ocultado */}
        {!isPinned && (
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
                    ? 'bg-gradient-to-r from-amber-600 to-amber-700 text-white font-bold shadow-md shadow-amber-900/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    isActive 
                      ? 'bg-white/20 text-white' 
                      : 'bg-slate-800 text-slate-400 group-hover:text-amber-400 group-hover:bg-slate-700/60'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <div className="text-xs truncate">{item.label}</div>
                    <div className={`text-[10px] truncate ${isActive ? 'text-amber-100' : 'text-slate-400'}`}>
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
        <div className="p-3 border-t border-slate-800 bg-slate-950/60 space-y-2">
          <div className="text-[10px] uppercase font-bold text-slate-400 px-1">
            Estado Rápido de Caja
          </div>

          <div className="bg-slate-900 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">Disponible:</span>
            <span className="font-extrabold text-emerald-400">
              {formatCurrency(summary?.financiera?.saldoTotalDisponible || 0, currency)}
            </span>
          </div>

          <div className="bg-slate-900 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">A Cobrar:</span>
            <span className="font-extrabold text-amber-400">
              {formatCurrency(summary?.financiera?.cuentasACobrar || 0, currency)}
            </span>
          </div>
        </div>

        {/* Pie del Menú: Botón Tema y Cerrar Sesión */}
        <div className="p-3 border-t border-slate-800 bg-slate-950 space-y-2">
          <button
            onClick={toggleDarkMode}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer transition-colors shadow-xs"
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
      <header className="bg-[#162215] text-white shadow-md sticky top-0 z-30 border-b border-amber-800/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            
            {/* Lado Izquierdo: Logo KMND + Botón Menú + Sección Activa */}
            <div className="flex items-center gap-3">
              {/* Botón Disparador del Menú Lateral */}
              <button
                onMouseEnter={handleMouseEnter}
                onClick={() => setIsSidebarOpen(prev => !prev)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-sm shadow-amber-950/40 cursor-pointer transition-all duration-150"
                title="Pasa el cursor o haz clic para abrir el menú lateral"
              >
                <Menu className="w-4 h-4" />
                <span className="hidden sm:inline">Menú</span>
              </button>

              {/* Emblema KMND */}
              <button
                onClick={() => setActiveTab('dashboard')}
                className="w-9 h-9 rounded-lg overflow-hidden border border-[#d6d1c6]/50 bg-[#d6d1c6] shadow-xs shrink-0 cursor-pointer hover:scale-105 transition-transform"
                title="Ir al Tablero General - Taller Katmandú (KMND)"
              >
                <img src="/logo-kmnd.png" alt="KMND" className="w-full h-full object-cover" />
              </button>

              {/* Título de la Sección Actual */}
              <div className="flex items-center gap-2 pl-2 border-l border-amber-900/60">
                <CurrentIcon className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-[#f4f2ec] tracking-wide">
                    {currentItem.label}
                  </span>
                  <span className="hidden md:inline text-[11px] text-amber-200/70 font-normal">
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
                <div className="bg-slate-800/90 border border-slate-700/80 px-2.5 py-1 rounded-lg flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-slate-400 text-[11px]">Caja:</span>
                  <span className="font-bold text-emerald-400 text-xs">
                    {formatCurrency(summary?.financiera?.saldoTotalDisponible || 0, currency)}
                  </span>
                </div>

                {/* A cobrar */}
                <div className="bg-slate-800/90 border border-slate-700/80 px-2.5 py-1 rounded-lg flex items-center gap-2">
                  <BadgeDollarSign className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-slate-400 text-[11px]">A Cobrar:</span>
                  <span className="font-bold text-amber-400 text-xs">
                    {formatCurrency(summary?.financiera?.cuentasACobrar || 0, currency)}
                  </span>
                </div>

                {/* En Taller */}
                <div className="bg-slate-800/90 border border-slate-700/80 px-2.5 py-1 rounded-lg flex items-center gap-2">
                  <span className="text-slate-400 text-[11px]">En Taller:</span>
                  <span className="font-bold text-blue-400 text-xs">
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
    </>
  );
}
