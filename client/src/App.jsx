import React, { useState, useEffect, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Dashboard from './components/Dashboard';
import LoginScreen from './components/LoginScreen';
import { api } from './services/api';
import { Hammer, Loader2, AlertCircle } from 'lucide-react';

// Code-splitting por vista y modal para carga inicial más liviana
const OrdersPipeline = lazy(() => import('./components/OrdersPipeline'));
const Catalog = lazy(() => import('./components/Catalog'));
const InventorMachiningStudio = lazy(() => import('./components/InventorMachiningStudio'));
const CostEstimator = lazy(() => import('./components/CostEstimator'));
const CashFlow = lazy(() => import('./components/CashFlow'));
const FinancialPosition = lazy(() => import('./components/FinancialPosition'));
const BusinessIndicators = lazy(() => import('./components/BusinessIndicators'));
const ClientsMaster = lazy(() => import('./components/ClientsMaster'));
const MaterialsSettings = lazy(() => import('./components/MaterialsSettings'));
const PurchasesPlanner = lazy(() => import('./components/PurchasesPlanner'));
const OverheadCalculator = lazy(() => import('./components/OverheadCalculator'));
const CutOptimizerModal = lazy(() => import('./components/CutOptimizerModal'));
const OrderFormModal = lazy(() => import('./components/OrderFormModal'));
const TransactionModal = lazy(() => import('./components/TransactionModal'));
const PrintQuoteModal = lazy(() => import('./components/PrintQuoteModal'));
const PrintCutlistModal = lazy(() => import('./components/PrintCutlistModal'));
const PrintOrderDossierModal = lazy(() => import('./components/PrintOrderDossierModal'));
const PrintDeliveryReceiptModal = lazy(() => import('./components/PrintDeliveryReceiptModal'));

function ViewFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-slate-500 dark:text-slate-400">
      <Loader2 className="w-6 h-6 animate-spin text-[#9e5325] mr-2.5" />
      <span className="text-sm font-medium">Cargando sección...</span>
    </div>
  );
}

const VALID_TABS = new Set([
  'dashboard', 'indicators', 'orders', 'clients', 'purchases',
  'catalog', 'inventor', 'estimator', 'overhead', 'cashflow', 'financial', 'materials'
]);

export default function App() {
  const [activeTab, setActiveTabState] = useState(() => {
    const hash = window.location.hash.replace(/^#/, '');
    return VALID_TABS.has(hash) ? hash : 'dashboard';
  });

  const setActiveTab = (tab) => {
    const next = VALID_TABS.has(tab) ? tab : 'dashboard';
    setActiveTabState(next);
    if (window.location.hash !== `#${next}`) {
      window.history.pushState(null, '', `#${next}`);
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (VALID_TABS.has(hash)) {
        setActiveTabState(hash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estado de Autenticación
  const [authChecked, setAuthChecked] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authUser, setAuthUser] = useState(null);

  // Tema Claro / Oscuro con persistencia
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('tk_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('tk_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('tk_theme', 'light');
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode(prev => !prev);

  // Datos del Taller
  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [settings, setSettings] = useState({});
  const [summary, setSummary] = useState(null);

  // Modales Globales
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [cloningProduct, setCloningProduct] = useState(null);
  const [orderInitialClient, setOrderInitialClient] = useState(null);

  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState('ingreso');
  const [editingTransaction, setEditingTransaction] = useState(null);

  const [printingQuote, setPrintingQuote] = useState(null);
  const [printingCutlist, setPrintingCutlist] = useState(null);
  const [printingDossier, setPrintingDossier] = useState(null);
  const [printingDeliveryReceipt, setPrintingDeliveryReceipt] = useState(null);
  const [optimizingCutlist, setOptimizingCutlist] = useState(null); // { title, cutlist }

  // Cargar todos los datos
  const loadAllData = async () => {
    try {
      const [ord, cli, prod, mat, tx, setts, fin, pur] = await Promise.all([
        api.getOrders(),
        api.getClients(),
        api.getProducts(),
        api.getMaterials(),
        api.getTransactions(),
        api.getSettings(),
        api.getFinancialPosition(),
        api.getPurchases()
      ]);

      setOrders(ord);
      setClients(cli || []);
      setProducts(prod);
      setMaterials(mat);
      setTransactions(tx);
      setSettings(setts);
      setSummary(fin);
      setPurchases(pur || []);
      setError(null);
    } catch (err) {
      console.error('Error al cargar datos:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const checkAuthAndLoad = async () => {
      try {
        const status = await api.getAuthStatus();
        if (!mounted) return;
        setAuthRequired(Boolean(status.authRequired));
        setAuthenticated(Boolean(status.authenticated));
        setAuthUser(status.user || null);
        setAuthChecked(true);
        if (!status.authRequired || status.authenticated) {
          await loadAllData();
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error('Error al verificar sesión:', err);
        if (!mounted) return;
        setAuthChecked(true);
        await loadAllData();
      }
    };

    checkAuthAndLoad();

    const handleUnauthorized = () => {
      setAuthRequired(true);
      setAuthenticated(false);
      setAuthUser(null);
    };
    window.addEventListener('tk-unauthorized', handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener('tk-unauthorized', handleUnauthorized);
    };
  }, []);

  const handleLoginSuccess = async (username) => {
    setAuthenticated(true);
    setAuthUser(username);
    setLoading(true);
    await loadAllData();
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (err) {
      console.warn('Error al cerrar sesión:', err);
    }
    setAuthenticated(false);
    setAuthUser(null);
  };

  // Handlers para abrir modales
  const handleOpenNewOrder = (product = null, client = null) => {
    setEditingOrder(null);
    setCloningProduct(product);
    setOrderInitialClient(client);
    setIsOrderModalOpen(true);
  };

  const handleOpenEditOrder = (order) => {
    setCloningProduct(null);
    setOrderInitialClient(null);
    setEditingOrder(order);
    setIsOrderModalOpen(true);
  };

  const handleOpenNewTransaction = (type = 'ingreso') => {
    setEditingTransaction(null);
    setTxInitialType(type);
    setIsTxModalOpen(true);
  };

  const handleOpenEditTransaction = (tx) => {
    setEditingTransaction(tx);
    setTxInitialType(tx.type || 'ingreso');
    setIsTxModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#26211a] via-[#3a4537] to-[#496566] flex flex-col items-center justify-center text-white p-4">
        <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-2xl mb-4 border-2 border-[#bcbcba]/80 bg-[#d6d1c6] animate-pulse">
          <img
            src="/logo-kmnd.png"
            alt="Taller Katmandú KMND"
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="text-xl font-black text-[#f4f3f0] tracking-wider">TALLER KATMANDÚ</h1>
        <p className="text-[#bcbcba] text-xs mt-1">Cargando sistema de carpintería y finanzas...</p>
        <Loader2 className="w-6 h-6 text-[#c49e83] animate-spin mt-4" />
      </div>
    );
  }

  if (authChecked && authRequired && !authenticated) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-100/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      
      {/* Contenedor no-print: se oculta por completo durante la impresión para evitar encimamientos */}
      <div className="no-print flex-1 flex flex-col">
        {/* Navbar Superior con Navegación y Saldos */}
        <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        summary={summary}
        settings={settings}
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
        authRequired={authRequired}
        authUser={authUser}
        onLogout={handleLogout}
      />

      {/* Contenedor Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-6">
        
        {error && (
          <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-rose-800 dark:text-rose-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span><b>Error de conexión:</b> {error}</span>
            </div>
            <button
              onClick={loadAllData}
              className="font-bold underline hover:text-rose-900 dark:hover:text-rose-200 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Tab 1: Tablero General */}
        {activeTab === 'dashboard' && (
          <Dashboard
            summary={summary}
            orders={orders}
            transactions={transactions}
            setActiveTab={setActiveTab}
            onNewOrder={() => handleOpenNewOrder()}
            onNewTransaction={handleOpenNewTransaction}
            settings={settings}
          />
        )}

        <Suspense fallback={<ViewFallback />}>
        {/* Tab: Indicadores del Negocio */}
        {activeTab === 'indicators' && (
          <BusinessIndicators
            settings={settings}
          />
        )}

        {/* Tab 2: Seguimiento de Pedidos (Kanban / Producción) */}
        {activeTab === 'orders' && (
          <OrdersPipeline
            orders={orders}
            onRefresh={loadAllData}
            onNewOrder={() => handleOpenNewOrder()}
            onEditOrder={handleOpenEditOrder}
            settings={settings}
            onPrintCutlist={(order) => setPrintingCutlist(order)}
            onPrintDossier={(order) => setPrintingDossier(order)}
            onPrintDeliveryReceipt={(order) => setPrintingDeliveryReceipt(order)}
            onOptimizeCutlist={(title, cutlist, meta) => setOptimizingCutlist({ title, cutlist, ...(meta || {}) })}
          />
        )}

        {/* Tab: Maestro de Clientes */}
        {activeTab === 'clients' && (
          <ClientsMaster
            clients={clients}
            settings={settings}
            onRefresh={loadAllData}
            onNewOrderForClient={(client) => handleOpenNewOrder(null, client)}
          />
        )}

        {/* Tab: Programador de Compras */}
        {activeTab === 'purchases' && (
          <PurchasesPlanner
            purchases={purchases}
            orders={orders}
            materials={materials}
            settings={settings}
            onRefresh={loadAllData}
          />
        )}

        {/* Tab 3: Catálogo de Productos y Planos */}
        {activeTab === 'catalog' && (
          <Catalog
            products={products}
            materials={materials}
            onRefresh={loadAllData}
            onCloneToOrder={(prod) => {
              handleOpenNewOrder(prod);
            }}
            settings={settings}
            onOptimizeCutlist={(title, cutlist, meta) => setOptimizingCutlist({ title, cutlist, ...(meta || {}) })}
          />
        )}

        {/* Tab: Inventor 3D, Herrajes & Planos de Mecanizado */}
        {activeTab === 'inventor' && (
          <InventorMachiningStudio
            materials={materials}
            settings={settings}
            darkMode={darkMode}
            onRefresh={loadAllData}
            onOptimizeCutlist={(title, cutlist, meta) => setOptimizingCutlist({ title, cutlist, ...meta })}
          />
        )}

        {/* Tab 4: Costos & Cotizador */}
        {activeTab === 'estimator' && (
          <CostEstimator
            materials={materials}
            products={products}
            clients={clients}
            settings={settings}
            onRefresh={loadAllData}
            onOpenPrintQuote={(quote) => setPrintingQuote(quote)}
          />
        )}

        {/* Tab: Costos Indirectos & Carga Fabril */}
        {activeTab === 'overhead' && (
          <OverheadCalculator
            settings={settings}
            onRefreshSettings={loadAllData}
          />
        )}

        {/* Tab 5: Movimientos de Caja */}
        {activeTab === 'cashflow' && (
          <CashFlow
            transactions={transactions}
            orders={orders}
            onRefresh={loadAllData}
            settings={settings}
            onNewTransaction={handleOpenNewTransaction}
            onEditTransaction={handleOpenEditTransaction}
          />
        )}

        {/* Tab 6: Posición Económica y Financiera */}
        {activeTab === 'financial' && (
          <FinancialPosition
            summary={summary}
            settings={settings}
          />
        )}

        {/* Tab 7: Insumos & Configuración */}
        {activeTab === 'materials' && (
          <MaterialsSettings
            materials={materials}
            settings={settings}
            onRefresh={loadAllData}
          />
        )}
        </Suspense>

      </main>

      {/* Footer Discreto (oculto en iPhone donde está la barra de navegación inferior) */}
      <footer className="hidden md:block bg-[#3a4537] text-[#bcbcba] text-xs py-4 border-t border-[#463a2c] no-print mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img src="/logo-kmnd-light.png" alt="KMND" className="w-6 h-6 object-contain opacity-90" />
            <span className="font-bold text-[#f4f3f0]">{settings?.business_name || 'Taller Katmandú'}</span>
            <span>• Gestión Integral para Carpintería de Muebles a Medida</span>
          </div>
          <div className="text-[11px] text-[#bcbcba]/80">
            KMND • Sistema Online con Base de Datos Persistente
          </div>
        </div>
      </footer>
      </div>

      {/* Modales Globales (cargados bajo demanda) */}
      <Suspense fallback={null}>
      {/* Modal Crear / Editar Pedido */}
      {isOrderModalOpen && (
        <OrderFormModal
          order={editingOrder}
          initialProduct={cloningProduct}
          initialClient={orderInitialClient}
          clients={clients}
          settings={settings}
          onClose={() => {
            setIsOrderModalOpen(false);
            setEditingOrder(null);
            setCloningProduct(null);
            setOrderInitialClient(null);
          }}
          onSave={loadAllData}
        />
      )}

      {/* Modal Imprimir Presupuesto Formal Cliente */}
      {printingQuote && (
        <PrintQuoteModal
          quoteData={printingQuote}
          settings={settings}
          onClose={() => setPrintingQuote(null)}
        />
      )}

      {/* Modal Imprimir Hoja de Taller / Despiece de Banco */}
      {printingCutlist && (
        <PrintCutlistModal
          order={printingCutlist}
          settings={settings}
          onClose={() => setPrintingCutlist(null)}
        />
      )}

      {/* Modal Optimizador de Corte 2D para Placas */}
      {optimizingCutlist && (
        <CutOptimizerModal
          cutlist={optimizingCutlist.cutlist}
          furnitureTitle={optimizingCutlist.title}
          materials={materials}
          settings={settings}
          initialLayout={optimizingCutlist.initialLayout || null}
          onSaveLayout={
            optimizingCutlist.entityType && optimizingCutlist.entityId
              ? async (layout) => {
                  const { entityType, entityId } = optimizingCutlist;
                  if (entityType === 'product') {
                    await api.saveProductCutLayout(entityId, layout);
                    setProducts(prev => prev.map(p => (p.id === entityId ? { ...p, cut_layout: layout } : p)));
                  } else if (entityType === 'order') {
                    await api.saveOrderCutLayout(entityId, layout);
                    setOrders(prev => prev.map(o => (o.id === entityId ? { ...o, cut_layout: layout } : o)));
                  }
                  setOptimizingCutlist(prev => (prev ? { ...prev, initialLayout: layout } : null));
                }
              : null
          }
          onClose={() => setOptimizingCutlist(null)}
        />
      )}

      {/* Modal Registrar / Modificar Movimiento de Caja */}
      {isTxModalOpen && (
        <TransactionModal
          isOpen={isTxModalOpen}
          transaction={editingTransaction}
          initialType={txInitialType}
          orders={orders}
          settings={settings}
          onClose={() => {
            setIsTxModalOpen(false);
            setEditingTransaction(null);
          }}
          onSave={loadAllData}
        />
      )}

      {/* Modal Imprimir Ficha Completa / Legajo de Carpeta Física del Pedido */}
      {printingDossier && (
        <PrintOrderDossierModal
          order={printingDossier}
          transactions={transactions}
          settings={settings}
          onClose={() => setPrintingDossier(null)}
        />
      )}

      {/* Modal Imprimir Remito de Entrega Duplicado (A4 Monocromático) */}
      {printingDeliveryReceipt && (
        <PrintDeliveryReceiptModal
          order={printingDeliveryReceipt}
          settings={settings}
          onClose={() => setPrintingDeliveryReceipt(null)}
        />
      )}
      </Suspense>

    </div>
  );
}
