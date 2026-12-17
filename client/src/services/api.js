// API Client Service for Taller Katmandú

const BASE_URL = '/api';

export async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = options.headers || {};
  
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorMsg = `Error HTTP ${response.status}`;
    try {
      const errorData = await response.json();
      errorMsg = errorData.error || errorMsg;
    } catch (e) {
      // Ignorar si no es json
    }
    if (response.status === 401 && !endpoint.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('tk-unauthorized'));
    }
    throw new Error(errorMsg);
  }

  // Si es un blob o descarga
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return response;
}

export const api = {
  // Autenticación
  getAuthStatus: () => request('/auth/status'),
  login: (username, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Configuración, Base de Datos Online & Backup
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  getDbInfo: () => request('/db/info'),
  getSqliteDownloadUrl: () => `${BASE_URL}/db/download-sqlite`,
  getBackupUrl: () => `${BASE_URL}/backup`,
  restoreBackup: (data) => request('/restore', { method: 'POST', body: JSON.stringify({ data }) }),
  listBackups: () => request('/backups/list'),
  runBackupNow: () => request('/backups/run-now', { method: 'POST' }),
  getSavedBackupDownloadUrl: (filename) => `${BASE_URL}/backups/download/${encodeURIComponent(filename)}`,
  restoreSavedBackup: (filename) => request(`/backups/restore/${encodeURIComponent(filename)}`, { method: 'POST' }),
  deleteSavedBackup: (filename) => request(`/backups/${encodeURIComponent(filename)}`, { method: 'DELETE' }),

  // Materiales
  getMaterials: () => request('/materials'),
  createMaterial: (data) => request('/materials', { method: 'POST', body: JSON.stringify(data) }),
  updateMaterial: (id, data) => request(`/materials/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteMaterial: (id) => request(`/materials/${id}`, { method: 'DELETE' }),

  // Productos del Catálogo
  getProducts: () => request('/products'),
  getProduct: (id) => request(`/products/${id}`),
  createProduct: (data) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id, data) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  uploadProductBlueprint: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/products/${id}/upload-blueprint`, { method: 'POST', body: formData });
  },
  deleteProductBlueprint: (id, index) => request(`/products/${id}/blueprint/${index}`, { method: 'DELETE' }),
  saveProductCutLayout: (id, cut_layout) => request(`/products/${id}/cut-layout`, { method: 'PATCH', body: JSON.stringify({ cut_layout }) }),

  // Maestro de Clientes
  getClients: () => request('/clients'),
  getClient: (id) => request(`/clients/${id}`),
  createClient: (data) => request('/clients', { method: 'POST', body: JSON.stringify(data) }),
  updateClient: (id, data) => request(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteClient: (id) => request(`/clients/${id}`, { method: 'DELETE' }),
  syncClientsFromHistory: () => request('/clients/sync-from-history', { method: 'POST' }),

  // Pedidos
  getOrders: () => request('/orders'),
  getOrder: (id) => request(`/orders/${id}`),
  createOrder: (data) => request('/orders', { method: 'POST', body: JSON.stringify(data) }),
  updateOrder: (id, data) => request(`/orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateOrderStatus: (id, status, extra = {}) => request(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...extra }) }),
  saveOrderCutLayout: (id, cut_layout) => request(`/orders/${id}/cut-layout`, { method: 'PATCH', body: JSON.stringify({ cut_layout }) }),
  deleteOrder: (id) => request(`/orders/${id}`, { method: 'DELETE' }),
  deleteOrderWithOptions: (id, data) => request(`/orders/${id}/delete`, { method: 'POST', body: JSON.stringify(data || {}) }),
  addOrderPayment: (id, data) => request(`/orders/${id}/add-payment`, { method: 'POST', body: JSON.stringify(data) }),
  uploadOrderBlueprint: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/orders/${id}/upload-blueprint`, { method: 'POST', body: formData });
  },

  // Movimientos de Dinero
  getTransactions: (filters = {}) => {
    const query = new URLSearchParams(filters).toString();
    return request(`/transactions${query ? `?${query}` : ''}`);
  },
  createTransaction: (data) => request('/transactions', { method: 'POST', body: JSON.stringify(data) }),
  adjustCashBalance: (data) => request('/transactions/adjust-balance', { method: 'POST', body: JSON.stringify(data) }),
  updateTransaction: (id, data) => request(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTransaction: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),

  // Programación de Compras
  getPurchases: (filters = {}) => {
    const query = new URLSearchParams(filters).toString();
    return request(`/purchases${query ? `?${query}` : ''}`);
  },
  createPurchase: (data) => request('/purchases', { method: 'POST', body: JSON.stringify(data) }),
  updatePurchase: (id, data) => request(`/purchases/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePurchase: (id) => request(`/purchases/${id}`, { method: 'DELETE' }),
  markPurchased: (id, data) => request(`/purchases/${id}/mark-purchased`, { method: 'POST', body: JSON.stringify(data) }),

  // Posición Económica y Financiera
  getFinancialPosition: () => request('/financial-position'),

  // Indicadores del Negocio (BI & Métricas Comerciales)
  getBusinessIndicators: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/business-indicators${query ? `?${query}` : ''}`);
  },
  getMarketingSpends: (month) => request(`/marketing-spends${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  saveMarketingSpend: (data) => request('/marketing-spends', { method: 'POST', body: JSON.stringify(data) }),
  deleteMarketingSpend: (id) => request(`/marketing-spends/${id}`, { method: 'DELETE' }),

  // Cotizador y Presupuestos
  getQuotes: () => request('/quotes'),
  getQuotesStats: () => request('/quotes/stats'),
  createQuote: (data) => request('/quotes', { method: 'POST', body: JSON.stringify(data) }),
  updateQuote: (id, data) => request(`/quotes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateQuoteStatus: (id, data) => request(`/quotes/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteQuote: (id) => request(`/quotes/${id}`, { method: 'DELETE' }),
  convertToOrder: (id, data = {}) => request(`/quotes/${id}/convert-to-order`, { method: 'POST', body: JSON.stringify(data) }),

  // Costos Indirectos, Activos (USD) y Carga Fabril (CIF)
  getOverhead: () => request('/overhead'),
  createOverheadItem: (data) => request('/overhead', { method: 'POST', body: JSON.stringify(data) }),
  updateOverheadItem: (id, data) => request(`/overhead/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOverheadItem: (id) => request(`/overhead/${id}`, { method: 'DELETE' }),
  updateOverheadCapacity: (data) => request('/overhead/capacity', { method: 'POST', body: JSON.stringify(data) }),
  updateOverheadUsdRate: (usd_exchange_rate) => request('/overhead/usd-rate', { method: 'POST', body: JSON.stringify({ usd_exchange_rate }) }),
  syncBnaUsdRate: () => request('/overhead/usd-rate/sync-bna', { method: 'POST' }),
  getHistoricalUsdRate: (date) => request(`/overhead/usd-rate/historical?date=${encodeURIComponent(date)}`),
  syncOverheadToEstimator: () => request('/overhead/sync-estimator', { method: 'POST' }),
};
