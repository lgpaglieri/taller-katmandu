import React, { useState, useMemo } from 'react';
import {
  Users,
  Plus,
  Search,
  BarChart3,
  AlertTriangle,
  Ban,
  Star,
  Phone,
  MapPin,
  Mail,
  Tag,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  ShoppingBag,
  TrendingUp,
  RefreshCw,
  MessageSquare,
  Save,
  X,
  FileText,
  Hammer
} from 'lucide-react';
import { api } from '../services/api';
import { confirmAction } from '../utils/feedback';
import { formatClientCode } from '../utils/skuGenerator';
import {
  formatCurrency,
  formatDate,
  CONTACT_CHANNELS,
  getContactChannelLabel,
  ORDER_STATUSES
} from '../utils/formatters';

const CLIENT_STATUS_OPTIONS = [
  { id: 'normal', label: 'Cliente Normal', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'vip', label: 'Cliente VIP / Destacado', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'no_vender', label: 'NO VENDER / Alerta', badge: 'bg-rose-50 text-rose-700 border-rose-300' }
];

export default function ClientsMaster({
  clients = [],
  settings,
  onRefresh,
  onNewOrderForClient
}) {
  const currency = settings?.currency_symbol || '$';

  // Sub-vista: 'directory' (Maestro) | 'stats' (Estadísticas por Cliente)
  const [activeView, setActiveView] = useState('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'normal' | 'vip' | 'no_vender' | 'with_obs'
  const [statsSortBy, setStatsSortBy] = useState('profit'); // 'profit' | 'orders' | 'approved' | 'rejected' | 'alerts' | 'name'

  // Modal Crear / Editar Cliente
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    contact_channel: '',
    observations: '',
    status: 'normal'
  });
  const [savingForm, setSavingForm] = useState(false);

  // Modal Ficha & Estadísticas Detalladas de un Cliente
  const [detailClient, setDetailClient] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [quickObs, setQuickObs] = useState('');
  const [quickStatus, setQuickStatus] = useState('normal');
  const [savingQuickObs, setSavingQuickObs] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  // Filtrado de clientes
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (clients || []).filter(c => {
      if (statusFilter === 'with_obs') {
        if (!String(c.observations || '').trim() && c.status !== 'no_vender') return false;
      } else if (statusFilter !== 'all' && (c.status || 'normal') !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        formatClientCode(c.id).toLowerCase().includes(q) ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.address || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        String(c.observations || '').toLowerCase().includes(q)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  // Ordenamiento para sección Estadísticas
  const sortedStatsClients = useMemo(() => {
    const list = [...filteredClients];
    list.sort((a, b) => {
      const sa = a.stats || {};
      const sb = b.stats || {};
      if (statsSortBy === 'profit') return (sb.totalGananciaObtenida || 0) - (sa.totalGananciaObtenida || 0);
      if (statsSortBy === 'orders') return (sb.pedidosRealizados || 0) - (sa.pedidosRealizados || 0);
      if (statsSortBy === 'approved') return (sb.cotizacionesAprobadas || 0) - (sa.cotizacionesAprobadas || 0);
      if (statsSortBy === 'rejected') return (sb.cotizacionesRechazadas || 0) - (sa.cotizacionesRechazadas || 0);
      if (statsSortBy === 'alerts') {
        const scoreA = (a.status === 'no_vender' ? 2 : 0) + (String(a.observations || '').trim() ? 1 : 0);
        const scoreB = (b.status === 'no_vender' ? 2 : 0) + (String(b.observations || '').trim() ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
    return list;
  }, [filteredClients, statsSortBy]);

  // Totales globales del maestro
  const globalTotals = useMemo(() => {
    return (clients || []).reduce((acc, c) => {
      const st = c.stats || {};
      acc.totalClients += 1;
      if (c.status === 'no_vender') acc.noVenderCount += 1;
      if (c.status === 'vip') acc.vipCount += 1;
      acc.totalPedidos += st.pedidosRealizados || 0;
      acc.totalAprobadas += st.cotizacionesAprobadas || 0;
      acc.totalRechazadas += st.cotizacionesRechazadas || 0;
      acc.totalGanancia += st.totalGananciaObtenida || 0;
      acc.totalFacturado += st.totalFacturado || 0;
      return acc;
    }, {
      totalClients: 0,
      noVenderCount: 0,
      vipCount: 0,
      totalPedidos: 0,
      totalAprobadas: 0,
      totalRechazadas: 0,
      totalGanancia: 0,
      totalFacturado: 0
    });
  }, [clients]);

  const handleOpenNew = () => {
    setEditingClient(null);
    setFormData({
      name: '',
      phone: '',
      email: '',
      address: '',
      contact_channel: '',
      observations: '',
      status: 'normal'
    });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (client) => {
    setEditingClient(client);
    setFormData({
      name: client.name || '',
      phone: client.phone || '',
      email: client.email || '',
      address: client.address || '',
      contact_channel: client.contact_channel || '',
      observations: client.observations || '',
      status: client.status || 'normal'
    });
    setIsFormOpen(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      alert('Ingresá el nombre del cliente.');
      return;
    }
    try {
      setSavingForm(true);
      if (editingClient) {
        await api.updateClient(editingClient.id, formData);
        showToast('Cliente actualizado con éxito.');
      } else {
        await api.createClient(formData);
        showToast('Cliente registrado en el Maestro.');
      }
      setIsFormOpen(false);
      if (onRefresh) await onRefresh();
      if (detailClient && editingClient && detailClient.id === editingClient.id) {
        await handleOpenDetail(editingClient.id);
      }
    } catch (err) {
      alert('Error al guardar cliente: ' + err.message);
    } finally {
      setSavingForm(false);
    }
  };

  const handleOpenDetail = async (clientId) => {
    try {
      setLoadingDetail(true);
      const data = await api.getClient(clientId);
      setDetailClient(data);
      setQuickObs(data.observations || '');
      setQuickStatus(data.status || 'normal');
    } catch (err) {
      alert('No se pudo cargar la ficha del cliente: ' + err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveQuickObservations = async () => {
    if (!detailClient) return;
    try {
      setSavingQuickObs(true);
      await api.updateClient(detailClient.id, {
        ...detailClient,
        observations: quickObs,
        status: quickStatus
      });
      setDetailClient(prev => prev ? { ...prev, observations: quickObs, status: quickStatus } : null);
      showToast('Observaciones del cliente guardadas.');
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error al guardar observaciones: ' + err.message);
    } finally {
      setSavingQuickObs(false);
    }
  };

  const handleDeleteClient = async (client) => {
    const ok = await confirmAction(
      `¿Eliminar a "${client.name}" del Maestro de Clientes?\nSus pedidos y cotizaciones NO se borrarán.`,
      { title: 'Eliminar Cliente', confirmLabel: 'Eliminar', danger: true }
    );
    if (!ok) return;
    try {
      await api.deleteClient(client.id);
      if (detailClient?.id === client.id) setDetailClient(null);
      showToast('Cliente eliminado del maestro.');
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error al eliminar cliente: ' + err.message);
    }
  };

  const handleSyncHistory = async () => {
    try {
      setSyncing(true);
      const res = await api.syncClientsFromHistory();
      showToast(`Sincronización completa: ${res.linkedOrders} pedido(s) y ${res.linkedQuotes} cotización(es) vinculados.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error al sincronizar historial: ' + err.message);
    } finally {
      setSyncing(false);
    }
  };

  const renderStatusBadge = (status) => {
    if (status === 'no_vender') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-300">
          <Ban className="w-3 h-3" /> NO VENDER
        </span>
      );
    }
    if (status === 'vip') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Star className="w-3 h-3" /> VIP
        </span>
      );
    }
    return null;
  };

  return (
    <div className="space-y-5 sm:space-y-6">

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-amber-500/50 flex items-center gap-2 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-semibold">{toast}</span>
        </div>
      )}

      {/* CABECERA */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              Maestro de Clientes
            </h1>
            <p className="text-xs text-slate-500">
              Agenda de clientes registrados, observaciones de alerta, historial y estadísticas de rentabilidad por cliente.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector Sub-vista */}
          <div className="bg-slate-100 p-1 rounded-xl flex items-center border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveView('directory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'directory'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-amber-600" />
              Directorio ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('stats')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'stats'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-600" />
              Estadísticas
            </button>
          </div>

          <button
            type="button"
            onClick={handleSyncHistory}
            disabled={syncing}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 border border-slate-200 cursor-pointer disabled:opacity-50"
            title="Importar y vincular clientes de pedidos o cotizaciones anteriores"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNew}
            className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo Cliente
          </button>
        </div>
      </div>

      {/* BARRA DE RESUMEN RÁPIDO */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Clientes Registrados</span>
          <span className="text-xl sm:text-2xl font-black text-slate-900">{globalTotals.totalClients}</span>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            {globalTotals.vipCount} VIP •{' '}
            <b className={globalTotals.noVenderCount > 0 ? 'text-rose-700' : 'text-slate-500'}>
              {globalTotals.noVenderCount} No Vender
            </b>
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Pedidos Realizados</span>
          <span className="text-xl sm:text-2xl font-black text-amber-700">{globalTotals.totalPedidos}</span>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            Facturado: <b>{formatCurrency(globalTotals.totalFacturado, currency)}</b>
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Cotizaciones (Aprob. / Rech.)</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black text-emerald-700">{globalTotals.totalAprobadas}</span>
            <span className="text-slate-400 font-bold">/</span>
            <span className="text-xl sm:text-2xl font-black text-rose-700">{globalTotals.totalRechazadas}</span>
          </div>
          <span className="text-[11px] text-slate-500 block mt-0.5">Historial acumulado</span>
        </div>

        <div className="bg-emerald-50/70 p-3.5 sm:p-4 rounded-xl border border-emerald-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Ganancia Total Acumulada</span>
          <span className="text-xl sm:text-2xl font-black text-emerald-700">
            {formatCurrency(globalTotals.totalGanancia, currency)}
          </span>
          <span className="text-[11px] text-emerald-800/80 block mt-0.5">Ventas − costos estimados</span>
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar cliente por nombre, teléfono, dirección u observaciones..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs p-2 border border-slate-300 rounded-lg bg-white font-semibold"
          >
            <option value="all">Todos los clientes</option>
            <option value="no_vender">🚫 Solo NO VENDER</option>
            <option value="with_obs">⚠️ Con Observaciones</option>
            <option value="vip">⭐ Solo VIP</option>
            <option value="normal">Normales</option>
          </select>

          {activeView === 'stats' && (
            <select
              value={statsSortBy}
              onChange={(e) => setStatsSortBy(e.target.value)}
              className="text-xs p-2 border border-amber-300 rounded-lg bg-amber-50/70 text-amber-900 font-bold"
            >
              <option value="profit">Ordenar: Mayor Ganancia</option>
              <option value="orders">Ordenar: Más Pedidos</option>
              <option value="approved">Ordenar: Más Aprobadas</option>
              <option value="rejected">Ordenar: Más Rechazadas</option>
              <option value="alerts">Ordenar: Alertas / Obs. primero</option>
              <option value="name">Ordenar: Nombre A-Z</option>
            </select>
          )}
        </div>
      </div>

      {/* ================================================== */}
      {/* VISTA 1: DIRECTORIO DE CLIENTES                    */}
      {/* ================================================== */}
      {activeView === 'directory' && (
        filteredClients.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 border border-dashed border-slate-300 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No se encontraron clientes</p>
            <p className="text-xs text-slate-500">
              Creá tu primer cliente o tocá <b>Sincronizar</b> para importar automáticamente los clientes de tus pedidos y presupuestos previos.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredClients.map(client => {
              const st = client.stats || {};
              const isBlocked = client.status === 'no_vender';
              const hasObs = Boolean(String(client.observations || '').trim());

              return (
                <div
                  key={client.id}
                  onClick={() => handleOpenDetail(client.id)}
                  className={`bg-white rounded-2xl p-4 border shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isBlocked
                      ? 'border-rose-300 ring-1 ring-rose-200'
                      : hasObs
                        ? 'border-amber-300'
                        : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* OBSERVACIONES ARRIBA DE TODO si tiene alerta u observación */}
                    {(isBlocked || hasObs) && (
                      <div className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                        isBlocked
                          ? 'bg-rose-50 border-rose-300 text-rose-800'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}>
                        {isBlocked ? (
                          <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider block">
                            {isBlocked ? 'NO VENDER • Observación' : 'Observaciones del Cliente'}
                          </span>
                          <p className="text-xs font-semibold line-clamp-2 break-words">
                            {client.observations || 'Marcado como cliente al que preferís no venderle.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Nombre + Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                            {formatClientCode(client.id)}
                          </span>
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                            {client.name}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {renderStatusBadge(client.status)}
                          {client.contact_channel && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              <Tag className="w-2.5 h-2.5" />
                              {getContactChannelLabel(client.contact_channel)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(client);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-slate-100 cursor-pointer shrink-0"
                        title="Editar cliente"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Datos de contacto */}
                    <div className="space-y-1 text-xs text-slate-600">
                      {client.phone && (
                        <div className="flex items-center gap-1.5 truncate">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{client.phone}</span>
                        </div>
                      )}
                      {client.address && (
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{client.address}</span>
                        </div>
                      )}
                      {client.email && (
                        <div className="flex items-center gap-1.5 truncate">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{client.email}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mini resumen estadístico */}
                  <div className="pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-1.5 text-center">
                    <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Pedidos</span>
                      <span className="text-xs font-black text-slate-900">{st.pedidosRealizados || 0}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Aprob / Rech</span>
                      <span className="text-xs font-black">
                        <span className="text-emerald-700">{st.cotizacionesAprobadas || 0}</span>
                        <span className="text-slate-400 mx-0.5">/</span>
                        <span className="text-rose-700">{st.cotizacionesRechazadas || 0}</span>
                      </span>
                    </div>
                    <div className="bg-emerald-50/70 rounded-lg p-1.5 border border-emerald-200">
                      <span className="text-[9px] uppercase font-bold text-emerald-800 block">Ganancia</span>
                      <span className="text-[11px] font-black text-emerald-700 truncate block">
                        {formatCurrency(st.totalGananciaObtenida || 0, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ================================================== */}
      {/* VISTA 2: ESTADÍSTICAS POR CLIENTE                  */}
      {/* ================================================== */}
      {activeView === 'stats' && (
        <div className="space-y-4">
          {sortedStatsClients.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-dashed border-slate-300 text-center text-xs text-slate-500">
              No hay clientes que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedStatsClients.map(client => {
                const st = client.stats || {};
                const isBlocked = client.status === 'no_vender';
                const hasObs = Boolean(String(client.observations || '').trim());

                return (
                  <div
                    key={client.id}
                    onClick={() => handleOpenDetail(client.id)}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-xs hover:shadow-md transition-all cursor-pointer space-y-3 ${
                      isBlocked ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                    }`}
                  >
                    {/* 1. OBSERVACIONES DEL CLIENTE ARRIBA DE TODO */}
                    <div className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                      isBlocked
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : hasObs
                          ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}>
                      <div className="flex items-start gap-2 min-w-0">
                        {isBlocked ? (
                          <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        ) : hasObs ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        ) : (
                          <MessageSquare className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider block">
                            {isBlocked ? '🚫 NO VENDER — Observaciones del Cliente' : 'Observaciones del Cliente'}
                          </span>
                          <p className={`mt-0.5 break-words ${hasObs || isBlocked ? 'font-bold' : 'italic'}`}>
                            {hasObs
                              ? client.observations
                              : (isBlocked ? 'Marcado como NO VENDER.' : 'Sin observaciones registradas (tocá para agregar una nota).')}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold underline shrink-0 opacity-80">Ver / Editar</span>
                    </div>

                    {/* 2. IDENTIDAD DEL CLIENTE */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                          {formatClientCode(client.id)}
                        </span>
                        <h3 className="text-base font-black text-slate-900">{client.name}</h3>
                        {renderStatusBadge(client.status)}
                        {client.contact_channel && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                            {getContactChannelLabel(client.contact_channel)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                        {client.phone && <span>{client.phone}</span>}
                        {st.ultimoMovimiento && (
                          <span>Últ. mov: <b>{formatDate(st.ultimoMovimiento)}</b></span>
                        )}
                      </div>
                    </div>

                    {/* 3. LAS 4 MÉTRICAS CLAVE SOLICITADAS */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                          <ShoppingBag className="w-3 h-3 text-amber-700" /> Pedidos Realizados
                        </span>
                        <div className="text-xl font-black text-slate-900 mt-0.5">
                          {st.pedidosRealizados || 0}
                        </div>
                        <span className="text-[11px] text-slate-500 block">
                          {st.pedidosEntregados || 0} entreg. • {st.pedidosEnCurso || 0} en taller
                        </span>
                      </div>

                      <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200">
                        <span className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Cotiz. Aprobadas
                        </span>
                        <div className="text-xl font-black text-emerald-700 mt-0.5">
                          {st.cotizacionesAprobadas || 0}
                        </div>
                        <span className="text-[11px] text-emerald-800/80 block">
                          {st.tasaAprobacion !== null && st.tasaAprobacion !== undefined
                            ? `${st.tasaAprobacion}% de cierre`
                            : 'Sin cotizaciones decididas'}
                        </span>
                      </div>

                      <div className="bg-rose-50/60 p-3 rounded-xl border border-rose-200">
                        <span className="text-[10px] font-bold uppercase text-rose-800 flex items-center gap-1">
                          <XCircle className="w-3 h-3 text-rose-600" /> Cotiz. Rechazadas
                        </span>
                        <div className="text-xl font-black text-rose-700 mt-0.5">
                          {st.cotizacionesRechazadas || 0}
                        </div>
                        <span className="text-[11px] text-rose-800/80 block">
                          {st.cotizacionesPendientes || 0} pendiente(s)
                        </span>
                      </div>

                      <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                        <span className="text-[10px] font-bold uppercase text-amber-900 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-amber-700" /> Total Ganancia Obtenida
                        </span>
                        <div className={`text-xl font-black mt-0.5 ${(st.totalGananciaObtenida || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {formatCurrency(st.totalGananciaObtenida || 0, currency)}
                        </div>
                        <span className="text-[11px] text-amber-900/80 block">
                          Facturado: <b>{formatCurrency(st.totalFacturado || 0, currency)}</b>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================== */}
      {/* MODAL CREAR / EDITAR CLIENTE                       */}
      {/* ================================================== */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex items-center justify-between gap-2 sticky top-0 z-10">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-5 h-5 text-amber-400 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold truncate">
                  {editingClient ? `Editar Cliente: ${editingClient.name}` : 'Nuevo Cliente en Maestro'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="p-4 sm:p-6 space-y-4">
              {/* OBSERVACIONES Y ALERTA ARRIBA DE TODO */}
              <div className={`p-3.5 rounded-xl border space-y-2.5 ${
                formData.status === 'no_vender'
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-amber-50/70 border-amber-200'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Observaciones del Cliente (alerta interna)
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="text-xs p-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                  >
                    {CLIENT_STATUS_OPTIONS.map(opt => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows="3"
                  placeholder="Ej: Cliente muy exigente / regatea todo / NO VENDERLE más, o: Excelente cliente, paga puntual y recomienda..."
                  value={formData.observations}
                  onChange={(e) => setFormData({ ...formData, observations: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Nombre y Apellido"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="+54 9 ..."
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Canal de Contacto</label>
                  <select
                    value={formData.contact_channel}
                    onChange={(e) => setFormData({ ...formData, contact_channel: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="">Seleccionar canal...</option>
                    {CONTACT_CHANNELS.map(ch => (
                      <option key={ch.id} value={ch.id}>{ch.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="cliente@mail.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Dirección</label>
                  <input
                    type="text"
                    placeholder="Calle, altura, localidad"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingForm ? 'Guardando...' : (editingClient ? 'Guardar Cambios' : 'Registrar Cliente')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================== */}
      {/* MODAL FICHA & ESTADÍSTICAS DEL CLIENTE             */}
      {/* ================================================== */}
      {(detailClient || loadingDetail) && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            {loadingDetail && !detailClient ? (
              <div className="p-10 text-center text-xs text-slate-500">Cargando ficha del cliente...</div>
            ) : detailClient && (
              <>
                {/* Header */}
                <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-10">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base sm:text-lg font-black text-white truncate">
                          {detailClient.name}
                        </h2>
                        {renderStatusBadge(detailClient.status)}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-1">
                        {detailClient.phone && <span>📞 {detailClient.phone}</span>}
                        {detailClient.address && <span>📍 {detailClient.address}</span>}
                        {detailClient.contact_channel && (
                          <span>🏷️ {getContactChannelLabel(detailClient.contact_channel)}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailClient(null)}
                      className="sm:hidden text-slate-300 hover:text-white bg-slate-800 rounded-lg w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onNewOrderForClient && (
                      <button
                        type="button"
                        onClick={() => {
                          const c = detailClient;
                          setDetailClient(null);
                          onNewOrderForClient(c);
                        }}
                        className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Hammer className="w-3.5 h-3.5" /> Nuevo Pedido
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(detailClient)}
                      className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700 cursor-pointer"
                    >
                      Editar Datos
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailClient(null)}
                      className="hidden sm:inline-block text-slate-400 hover:text-white text-lg font-bold px-2 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-6 space-y-5">

                  {/* 1. OBSERVACIONES DEL CLIENTE ARRIBA DE TODO (EDITABLE DIRECTO) */}
                  <div className={`p-4 rounded-xl border space-y-3 ${
                    quickStatus === 'no_vender'
                      ? 'bg-rose-50 border-rose-300'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {quickStatus === 'no_vender' ? (
                          <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                        <h3 className="text-xs font-black uppercase tracking-wider text-amber-900">
                          Observaciones del Cliente
                        </h3>
                      </div>

                      <select
                        value={quickStatus}
                        onChange={(e) => setQuickStatus(e.target.value)}
                        className="text-xs p-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                      >
                        {CLIENT_STATUS_OPTIONS.map(opt => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows="3"
                      placeholder="Anotá acá cualquier referencia clave del cliente (ej: si es conflictivo y preferís no venderle, preferencias de pago, puntualidad, etc.)..."
                      value={quickObs}
                      onChange={(e) => setQuickObs(e.target.value)}
                      className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white font-medium"
                    />

                    {(quickObs !== (detailClient.observations || '') || quickStatus !== (detailClient.status || 'normal')) && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleSaveQuickObservations}
                          disabled={savingQuickObs}
                          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingQuickObs ? 'Guardando...' : 'Guardar Observación'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 2. ESTADÍSTICAS DEL CLIENTE */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Pedidos Realizados</span>
                      <span className="text-2xl font-black text-slate-900">{detailClient.stats?.pedidosRealizados || 0}</span>
                      <span className="text-[11px] text-slate-500 block">
                        {detailClient.stats?.pedidosEntregados || 0} entregados
                      </span>
                    </div>
                    <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-800 block">Cotiz. Aprobadas</span>
                      <span className="text-2xl font-black text-emerald-700">{detailClient.stats?.cotizacionesAprobadas || 0}</span>
                      <span className="text-[11px] text-emerald-800/80 block">
                        {detailClient.stats?.tasaAprobacion !== null && detailClient.stats?.tasaAprobacion !== undefined
                          ? `${detailClient.stats.tasaAprobacion}% cierre`
                          : '—'}
                      </span>
                    </div>
                    <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-200">
                      <span className="text-[10px] font-bold uppercase text-rose-800 block">Cotiz. Rechazadas</span>
                      <span className="text-2xl font-black text-rose-700">{detailClient.stats?.cotizacionesRechazadas || 0}</span>
                      <span className="text-[11px] text-rose-800/80 block">
                        {detailClient.stats?.cotizacionesPendientes || 0} pendientes
                      </span>
                    </div>
                    <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                      <span className="text-[10px] font-bold uppercase text-amber-900 block">Ganancia Obtenida</span>
                      <span className={`text-xl font-black block ${(detailClient.stats?.totalGananciaObtenida || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatCurrency(detailClient.stats?.totalGananciaObtenida || 0, currency)}
                      </span>
                      <span className="text-[11px] text-amber-900/80 block">
                        Fact: {formatCurrency(detailClient.stats?.totalFacturado || 0, currency)}
                      </span>
                    </div>
                  </div>

                  {/* 3. HISTORIAL DE PEDIDOS */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-amber-700" />
                      Pedidos ({detailClient.orders?.length || 0})
                    </h4>
                    {(!detailClient.orders || detailClient.orders.length === 0) ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                        Sin pedidos registrados para este cliente.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {detailClient.orders.map(o => {
                          const stLabel = ORDER_STATUSES.find(s => s.id === o.status)?.label || o.status;
                          const profit = (Number(o.total_price) || 0) - (Number(o.estimated_cost) || 0);
                          return (
                            <div key={o.id} className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="font-mono font-bold text-amber-700 mr-2">{o.order_number}</span>
                                <span className="font-bold text-slate-900">{o.title}</span>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {formatDate(o.order_date)} • {stLabel}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-black text-slate-900">{formatCurrency(o.total_price, currency)}</div>
                                <div className="text-[11px] font-bold text-emerald-700">
                                  Ganancia: {formatCurrency(profit, currency)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 4. HISTORIAL DE COTIZACIONES */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-700" />
                      Cotizaciones ({detailClient.quotes?.length || 0})
                    </h4>
                    {(!detailClient.quotes || detailClient.quotes.length === 0) ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                        Sin cotizaciones en el cotizador para este cliente.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {detailClient.quotes.map(q => (
                          <div key={q.id} className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-amber-700 mr-2">{q.quote_number}</span>
                              <span className="font-bold text-slate-900">{q.project_title}</span>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {formatDate(q.date)} • Estado: <b>{q.status}</b>
                                {q.rejection_reason ? ` (${q.rejection_reason})` : ''}
                              </div>
                            </div>
                            <span className="font-black text-slate-900 shrink-0">
                              {formatCurrency(q.final_price, currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteClient(detailClient)}
                      className="text-xs text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Eliminar del Maestro
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailClient(null)}
                      className="bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold px-4 py-2 rounded-lg cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
