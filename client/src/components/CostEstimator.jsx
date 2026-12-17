import React, { useState, useEffect, useRef } from 'react';
import { 
  Calculator, 
  Plus, 
  Trash2, 
  FileText, 
  Printer, 
  DollarSign, 
  Percent, 
  Clock, 
  CheckCircle2, 
  ChevronRight,
  Hammer,
  Layers,
  ArrowRight,
  XCircle,
  Search,
  History,
  Check,
  X,
  AlertCircle,
  Share2,
  TrendingUp,
  Tag,
  Save,
  RotateCcw,
  Pencil,
  Ban,
  AlertTriangle
} from 'lucide-react';
import { formatCurrency, formatDate, QUOTE_STATUSES, REJECTION_REASONS, CONTACT_CHANNELS, getContactChannelLabel, PAYMENT_METHODS } from '../utils/formatters';
import { api } from '../services/api';

export default function CostEstimator({ 
  materials, 
  products = [],
  clients = [],
  settings, 
  onRefresh, 
  onOpenPrintQuote 
}) {
  const currency = settings?.currency_symbol || '$';
  const defaultHourlyWorkshop = settings?.hourly_workshop_rate !== undefined && settings?.hourly_workshop_rate !== '' 
    ? Number(settings.hourly_workshop_rate) 
    : 8500;
  const defaultHourlyInstall = settings?.hourly_install_rate !== undefined && settings?.hourly_install_rate !== '' 
    ? Number(settings.hourly_install_rate) 
    : 11000;
  const defaultWastePercent = Number(settings?.waste_percent_sheets) || 12;
  const defaultMarkup = Number(settings?.default_markup_percent) || 45;

  // Vista activa: 'calculator' (Cotizador) | 'history' (Historial e Indicadores)
  const [activeView, setActiveView] = useState('calculator');
  const [editingQuoteId, setEditingQuoteId] = useState(null);
  const [editingQuoteNumber, setEditingQuoteNumber] = useState('');
  const skipNextOverheadSyncRef = useRef(false);

  // Datos del Cliente y Proyecto
  const [clientId, setClientId] = useState(null);
  const [selectedClientObj, setSelectedClientObj] = useState(null);
  const [clientSearch, setClientSearch] = useState('');
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [validDays, setValidDays] = useState(15);
  const [notes, setNotes] = useState('');

  // Configuración de Cotización
  const [markupPercent, setMarkupPercent] = useState(defaultMarkup);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [customFinalPrice, setCustomFinalPrice] = useState(null); // null = automático; string/número = precio manual elegido

  // Ítems de Materiales: Placas (arranca limpio, sin ejemplos)
  const [sheetItems, setSheetItems] = useState([]);

  // Tapacantos (arranca limpio, sin ejemplos)
  const [edgeItems, setEdgeItems] = useState([]);

  // Herrajes (arranca limpio, sin ejemplos)
  const [hardwareItems, setHardwareItems] = useState([]);

  // Horas Hombre y Carga Fabril
  const hourlyOverheadRate = Number(settings?.hourly_overhead_rate) || 0;
  const [workshopHours, setWorkshopHours] = useState(0);
  const [installHours, setInstallHours] = useState(0);
  const [hourlyWorkshopRate, setHourlyWorkshopRate] = useState(defaultHourlyWorkshop);
  const [hourlyInstallRate, setHourlyInstallRate] = useState(defaultHourlyInstall);
  const [overheadEstimate, setOverheadEstimate] = useState(0);

  // Sincronizar tarifas horarias cuando se actualizan en Configuración
  useEffect(() => {
    if (settings?.hourly_workshop_rate !== undefined && settings?.hourly_workshop_rate !== '') {
      setHourlyWorkshopRate(Number(settings.hourly_workshop_rate));
    }
  }, [settings?.hourly_workshop_rate]);

  useEffect(() => {
    if (settings?.hourly_install_rate !== undefined && settings?.hourly_install_rate !== '') {
      setHourlyInstallRate(Number(settings.hourly_install_rate));
    }
  }, [settings?.hourly_install_rate]);

  useEffect(() => {
    if (skipNextOverheadSyncRef.current) {
      skipNextOverheadSyncRef.current = false;
      return;
    }
    if (settings?.hourly_overhead_rate !== undefined && settings?.hourly_overhead_rate !== '') {
      setOverheadEstimate(Math.round(workshopHours * Number(settings.hourly_overhead_rate)));
    }
  }, [settings?.hourly_overhead_rate, workshopHours]);

  // Estado de Presupuestos Guardados y Métricas de Conversión
  const [quotesList, setQuotesList] = useState([]);
  const [quotesStats, setQuotesStats] = useState(null);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [quoteFilter, setQuoteFilter] = useState('all'); // 'all', 'aprobado', 'no_aprobado', 'enviado'
  const [quoteSearch, setQuoteSearch] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Modal para registrar presupuesto como No Aprobado
  const [rejectModal, setRejectModal] = useState({
    isOpen: false,
    quoteId: null,
    quoteNumber: '',
    clientName: '',
    projectTitle: '',
    finalPrice: 0,
    reason: REJECTION_REASONS[0],
    customReason: '',
    notes: '',
    isFromCurrentForm: false
  });

  // Cargar presupuestos y estadísticas
  const loadQuotesData = async () => {
    try {
      setLoadingQuotes(true);
      const [quotesData, statsData] = await Promise.all([
        api.getQuotes(),
        api.getQuotesStats()
      ]);
      setQuotesList(quotesData);
      setQuotesStats(statsData);
    } catch (err) {
      console.error('Error al cargar presupuestos:', err);
    } finally {
      setLoadingQuotes(false);
    }
  };

  useEffect(() => {
    loadQuotesData();
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // ================= CÁLCULOS =================
  const totalSheetsCost = sheetItems.reduce((acc, item) => acc + ((Number(item.quantity_sheets) || 0) * (Number(item.unit_cost) || 0)), 0);
  const totalEdgesCost = edgeItems.reduce((acc, item) => acc + ((Number(item.meters) || 0) * (Number(item.cost_per_meter) || 0)), 0);
  const totalMaterialsCost = totalSheetsCost + totalEdgesCost;

  const totalHardwareCost = hardwareItems.reduce((acc, item) => acc + ((Number(item.qty) || 0) * (Number(item.unit_cost) || 0)), 0);

  const totalLaborCost = (Number(workshopHours) * Number(hourlyWorkshopRate)) + (Number(installHours) * Number(hourlyInstallRate));

  const totalDirectCost = totalMaterialsCost + totalHardwareCost + totalLaborCost + Number(overheadEstimate);

  // Precio de venta calculado con markup vs precio manual elegido
  const autoProfitAmount = totalDirectCost * (Number(markupPercent) / 100);
  const subtotalPrice = totalDirectCost + autoProfitAmount;
  const suggestedPrice = Math.max(0, Math.round(subtotalPrice - Number(discountAmount)));
  const isCustomPrice = customFinalPrice !== null && customFinalPrice !== '';
  const finalPrice = isCustomPrice ? Math.max(0, parseFloat(customFinalPrice) || 0) : suggestedPrice;
  const profitMarginAmount = finalPrice - totalDirectCost;
  const effectiveMarkupPercent = totalDirectCost > 0
    ? Math.round(((finalPrice - totalDirectCost) / totalDirectCost) * 10000) / 100
    : 0;

  const handleMarkupChange = (val) => {
    setMarkupPercent(val);
    setCustomFinalPrice(null);
  };

  const handleDiscountChange = (val) => {
    setDiscountAmount(val);
    setCustomFinalPrice(null);
  };

  const handleRoundFinalPrice = (step) => {
    const base = finalPrice || suggestedPrice;
    if (base <= 0) return;
    const rounded = Math.ceil(base / step) * step;
    setCustomFinalPrice(String(rounded));
  };

  // Placas y maderas configuradas en el Maestro de Materiales
  const sheetMaterials = (materials || []).filter(
    m => m.category === 'placas' || m.category === 'maderas' || m.unit === 'placa' || m.unit === 'm2'
  );
  const otherMaterialsForSheets = (materials || []).filter(
    m => !sheetMaterials.some(sm => sm.id === m.id)
  );

  // Agregar placa (manual o directa desde Maestro de Materiales)
  const handleAddSheet = () => {
    setSheetItems([
      ...sheetItems,
      { material_id: '', name: '', unit_cost: 0, quantity_sheets: 1, waste_percent: defaultWastePercent }
    ]);
  };

  const handleAddSheetFromCatalog = (matId) => {
    if (!matId) return;
    const mat = (materials || []).find(m => String(m.id) === String(matId));
    if (!mat) return;
    setSheetItems(prev => [
      ...prev,
      {
        material_id: String(mat.id),
        name: mat.dimensions ? `${mat.name} (${mat.dimensions})` : mat.name,
        unit_cost: Number(mat.unit_cost) || 0,
        quantity_sheets: 1,
        waste_percent: defaultWastePercent
      }
    ]);
  };

  const handleSelectSheetMaterial = (idx, matId) => {
    const copy = [...sheetItems];
    if (!matId || matId === 'custom') {
      copy[idx] = { ...copy[idx], material_id: '' };
    } else {
      const mat = (materials || []).find(m => String(m.id) === String(matId));
      if (mat) {
        copy[idx] = {
          ...copy[idx],
          material_id: String(mat.id),
          name: mat.dimensions ? `${mat.name} (${mat.dimensions})` : mat.name,
          unit_cost: Number(mat.unit_cost) || 0
        };
      }
    }
    setSheetItems(copy);
  };

  // Herrajes, tapacantos e insumos configurados en el Maestro de Materiales
  const hardwareOnlyMaterials = (materials || []).filter(m => m.category === 'herrajes');
  const edgebandMaterials = (materials || []).filter(m => m.category === 'tapacantos');
  const otherInsumosMaterials = (materials || []).filter(m => ['acabados', 'consumibles', 'otros'].includes(m.category));
  const primaryHardwareCatalog = [...hardwareOnlyMaterials, ...edgebandMaterials, ...otherInsumosMaterials];
  const fallbackMaterialsForHardware = (materials || []).filter(
    m => !primaryHardwareCatalog.some(hm => hm.id === m.id)
  );

  // Agregar herraje / insumo (manual o desde Maestro de Materiales)
  const handleAddHardware = () => {
    setHardwareItems([
      ...hardwareItems,
      { material_id: '', name: '', unit: 'un.', qty: 1, unit_cost: 0 }
    ]);
  };

  const handleAddHardwareFromCatalog = (matId) => {
    if (!matId) return;
    const mat = (materials || []).find(m => String(m.id) === String(matId));
    if (!mat) return;
    setHardwareItems(prev => [
      ...prev,
      {
        material_id: String(mat.id),
        name: mat.name,
        unit: mat.unit || 'un.',
        qty: 1,
        unit_cost: Number(mat.unit_cost) || 0
      }
    ]);
  };

  const handleSelectHardwareMaterial = (idx, matId) => {
    const copy = [...hardwareItems];
    if (!matId || matId === 'custom') {
      copy[idx] = { ...copy[idx], material_id: '' };
    } else {
      const mat = (materials || []).find(m => String(m.id) === String(matId));
      if (mat) {
        copy[idx] = {
          ...copy[idx],
          material_id: String(mat.id),
          name: mat.name,
          unit: mat.unit || 'un.',
          unit_cost: Number(mat.unit_cost) || 0
        };
      }
    }
    setHardwareItems(copy);
  };

  // Guardar o actualizar presupuesto actual en base de datos (con estado especificado)
  const handleSaveCurrentQuote = async (status = 'enviado', rejectionReason = null, overrideNotes = null) => {
    if (!clientName.trim()) {
      alert('Por favor ingresá el nombre del cliente para guardar el presupuesto.');
      return null;
    }

    try {
      const payload = {
        client_id: clientId,
        client_name: clientName,
        client_phone: clientPhone,
        client_address: clientAddress,
        project_title: projectTitle,
        date: new Date().toISOString().slice(0, 10),
        valid_until: new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10),
        materials_cost: totalMaterialsCost,
        hardware_cost: totalHardwareCost,
        labor_cost: totalLaborCost,
        overhead_cost: Number(overheadEstimate) || 0,
        total_cost: totalDirectCost,
        markup_percent: isCustomPrice ? effectiveMarkupPercent : (Number(markupPercent) || 0),
        subtotal: isCustomPrice ? (finalPrice + (Number(discountAmount) || 0)) : subtotalPrice,
        discount_amount: Number(discountAmount) || 0,
        final_price: finalPrice,
        status: status,
        rejection_reason: rejectionReason,
        contact_channel: contactChannel,
        details: {
          sheetItems,
          edgeItems,
          hardwareItems,
          workshopHours,
          installHours,
          hourlyWorkshopRate,
          hourlyInstallRate,
          overheadEstimate,
          validDays,
          customFinalPrice: isCustomPrice ? finalPrice : null
        },
        notes: overrideNotes !== null ? overrideNotes : notes
      };

      let saved;
      if (editingQuoteId) {
        saved = await api.updateQuote(editingQuoteId, payload);
      } else {
        const quoteNumber = `COT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
        saved = await api.createQuote({ quote_number: quoteNumber, ...payload });
        setEditingQuoteId(saved.id);
        setEditingQuoteNumber(saved.quote_number || quoteNumber);
      }

      await loadQuotesData();
      if (onRefresh) onRefresh();
      return saved;
    } catch (err) {
      alert('Error al guardar presupuesto: ' + err.message);
      return null;
    }
  };

  // Modal Confirmar Conversión a Pedido (con seña, medio de pago, entrega y prioridad)
  const [convertModal, setConvertModal] = useState({
    isOpen: false,
    mode: 'current', // 'current' | 'list'
    quote: null,
    totalPrice: 0,
    depositPaid: 0,
    depositMethod: 'transferencia',
    deliveryDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
    priority: 'normal'
  });
  const [isConvertingOrder, setIsConvertingOrder] = useState(false);

  // Cargar datos base desde un mueble del Catálogo
  const handleLoadProductFromCatalog = (prodId) => {
    if (!prodId) return;
    const prod = (products || []).find(p => String(p.id) === String(prodId));
    if (!prod) return;
    setProjectTitle(prod.name || '');
    if (prod.estimated_hours) setWorkshopHours(Number(prod.estimated_hours) || 0);
    if (prod.description && !notes) setNotes(prod.description);
    if (Number(prod.materials_cost) > 0) {
      setSheetItems([
        {
          material_id: '',
          name: `Materiales base (${prod.name})`,
          unit_cost: Number(prod.materials_cost),
          quantity_sheets: 1,
          waste_percent: defaultWastePercent
        }
      ]);
    }
    if (prod.markup_percent !== undefined && prod.markup_percent !== null) {
      setMarkupPercent(Number(prod.markup_percent));
    }
    showToast(`Cargado diseño "${prod.name}" desde el Catálogo.`);
  };

  // Abrir modal de conversión desde el cotizador actual
  const handleCreateOrderFromQuote = () => {
    if (!clientName.trim()) {
      alert('Por favor ingresá el nombre del cliente para generar el pedido.');
      return;
    }
    setConvertModal({
      isOpen: true,
      mode: 'current',
      quote: null,
      totalPrice: finalPrice,
      depositPaid: Math.round(finalPrice * 0.5),
      depositMethod: 'transferencia',
      deliveryDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
      priority: 'normal'
    });
  };

  // Confirmar conversión desde modal (tanto del cotizador actual como del historial)
  const handleConfirmConvertToOrder = async (e) => {
    e.preventDefault();
    try {
      setIsConvertingOrder(true);
      const depositAmt = Math.max(0, Math.round(Number(convertModal.depositPaid) || 0));

      if (convertModal.mode === 'list' && convertModal.quote) {
        await api.convertToOrder(convertModal.quote.id, {
          deposit_paid: depositAmt,
          deposit_payment_method: convertModal.depositMethod,
          delivery_date_promised: convertModal.deliveryDate,
          priority: convertModal.priority
        });
        showToast(`¡Presupuesto ${convertModal.quote.quote_number} aprobado y convertido en pedido!`);
      } else {
        const savedQuote = await handleSaveCurrentQuote('aprobado');
        if (!savedQuote) return;
        const orderNumber = `TK-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
        const balanceAmt = Math.max(0, Math.round(finalPrice - depositAmt));
        await api.createOrder({
          order_number: orderNumber,
          client_id: clientId || savedQuote.client_id || null,
          client_name: clientName,
          client_phone: clientPhone,
          client_address: clientAddress,
          title: projectTitle,
          status: 'confirmado',
          priority: convertModal.priority,
          total_price: finalPrice,
          deposit_paid: depositAmt,
          deposit_payment_method: convertModal.depositMethod,
          balance_pending: balanceAmt,
          estimated_cost: totalDirectCost,
          delivery_date_promised: convertModal.deliveryDate,
          notes: `Generado desde Presupuesto ${savedQuote.quote_number}.\n${notes}`,
          installation_required: installHours > 0 ? 1 : 0,
          contact_channel: contactChannel,
          source_quote_id: savedQuote.id,
          items: [{ name: projectTitle, qty: 1 }],
          cutlist: []
        });
        showToast(`¡Presupuesto ${savedQuote.quote_number} aprobado y Pedido ${orderNumber} creado en taller!`);
      }

      setConvertModal(prev => ({ ...prev, isOpen: false }));
      await loadQuotesData();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert('Error al convertir en pedido: ' + err.message);
    } finally {
      setIsConvertingOrder(false);
    }
  };

  // Abrir modal de rechazo desde el formulario actual
  const handleOpenRejectFromCurrentForm = () => {
    if (!clientName.trim()) {
      alert('Por favor ingresá el nombre del cliente antes de registrar el presupuesto.');
      return;
    }
    setRejectModal({
      isOpen: true,
      quoteId: null,
      quoteNumber: 'Nuevo Presupuesto',
      clientName: clientName,
      projectTitle: projectTitle,
      finalPrice: finalPrice,
      reason: REJECTION_REASONS[0],
      customReason: '',
      notes: notes,
      isFromCurrentForm: true
    });
  };

  // Abrir modal de rechazo para un presupuesto de la lista
  const handleOpenRejectFromList = (quote) => {
    setRejectModal({
      isOpen: true,
      quoteId: quote.id,
      quoteNumber: quote.quote_number,
      clientName: quote.client_name,
      projectTitle: quote.project_title,
      finalPrice: quote.final_price,
      reason: quote.rejection_reason || REJECTION_REASONS[0],
      customReason: '',
      notes: quote.notes || '',
      isFromCurrentForm: false
    });
  };

  // Confirmar rechazo de presupuesto
  const handleConfirmRejection = async () => {
    const finalReason = rejectModal.reason === 'Otro motivo' && rejectModal.customReason.trim()
      ? rejectModal.customReason.trim()
      : rejectModal.reason;

    try {
      if (rejectModal.isFromCurrentForm) {
        // Guardar como no aprobado desde el cotizador (preservando notas del modal)
        const saved = await handleSaveCurrentQuote('no_aprobado', finalReason, rejectModal.notes);
        if (saved) {
          showToast(`Presupuesto ${saved.quote_number} registrado como NO APROBADO (${finalReason}).`);
        }
      } else {
        // Actualizar presupuesto existente (incluyendo notas del modal)
        await api.updateQuoteStatus(rejectModal.quoteId, {
          status: 'no_aprobado',
          rejection_reason: finalReason,
          notes: rejectModal.notes
        });
        showToast(`Presupuesto ${rejectModal.quoteNumber} actualizado como NO APROBADO.`);
      }

      setRejectModal({ ...rejectModal, isOpen: false });
      await loadQuotesData();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert('Error al actualizar estado del presupuesto: ' + err.message);
    }
  };

  // Aprobar un presupuesto desde el listado (abre modal de confirmación con seña y medio de pago)
  const handleApproveFromList = (quote) => {
    const total = Number(quote.final_price) || 0;
    setConvertModal({
      isOpen: true,
      mode: 'list',
      quote,
      totalPrice: total,
      depositPaid: Math.round(total * 0.5),
      depositMethod: 'transferencia',
      deliveryDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
      priority: 'normal'
    });
  };

  // Cargar datos de un presupuesto en el cotizador interactivo
  const handleLoadQuoteIntoCalculator = (quote) => {
    setEditingQuoteId(quote.id || null);
    setEditingQuoteNumber(quote.quote_number || '');
    setClientId(quote.client_id || null);
    setSelectedClientObj(
      quote.client_id
        ? ((clients || []).find(c => Number(c.id) === Number(quote.client_id)) || null)
        : null
    );
    setClientName(quote.client_name || '');
    setClientPhone(quote.client_phone || '');
    setClientAddress(quote.client_address || '');
    setContactChannel(quote.contact_channel || '');
    setProjectTitle(quote.project_title || '');
    setNotes(quote.notes || '');
    setMarkupPercent(quote.markup_percent !== undefined && quote.markup_percent !== null ? Number(quote.markup_percent) : 45);
    setDiscountAmount(Number(quote.discount_amount) || 0);

    const details = quote.details || {};
    if (details.customFinalPrice !== undefined && details.customFinalPrice !== null) {
      setCustomFinalPrice(String(details.customFinalPrice));
    } else {
      setCustomFinalPrice(null);
    }
    setSheetItems(Array.isArray(details.sheetItems) ? details.sheetItems : []);
    setEdgeItems(Array.isArray(details.edgeItems) ? details.edgeItems : []);
    setHardwareItems(Array.isArray(details.hardwareItems) ? details.hardwareItems : []);
    if (details.overheadEstimate !== undefined) {
      skipNextOverheadSyncRef.current = true;
      setOverheadEstimate(details.overheadEstimate);
    }
    if (details.workshopHours !== undefined) setWorkshopHours(details.workshopHours);
    if (details.installHours !== undefined) setInstallHours(details.installHours);
    if (details.hourlyWorkshopRate !== undefined) setHourlyWorkshopRate(details.hourlyWorkshopRate);
    if (details.hourlyInstallRate !== undefined) setHourlyInstallRate(details.hourlyInstallRate);
    if (details.validDays !== undefined) setValidDays(details.validDays);

    setActiveView('calculator');
    showToast(`Presupuesto ${quote.quote_number} cargado en el cotizador para edición.`);
  };

  // Eliminar presupuesto
  const handleDeleteQuote = async (id, quoteNumber) => {
    if (!confirm(`¿Estás seguro de eliminar el presupuesto ${quoteNumber}? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      await api.deleteQuote(id);
      showToast(`Presupuesto ${quoteNumber} eliminado.`);
      await loadQuotesData();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert('Error al eliminar presupuesto: ' + err.message);
    }
  };

  // Abrir vista para imprimir
  const handleOpenPrint = (customData = null) => {
    const quoteData = customData || {
      client_name: clientName || 'Cliente Particular',
      client_phone: clientPhone,
      client_address: clientAddress,
      project_title: projectTitle,
      date: new Date().toISOString().slice(0, 10),
      valid_days: validDays,
      final_price: finalPrice,
      deposit_amount: Math.round(finalPrice * 0.5),
      balance_amount: Math.round(finalPrice * 0.5),
      notes: notes,
      items: [
        {
          title: projectTitle,
          description: `Fabricación artesanal a medida en ${sheetItems.map(s => s.name).join(' y ')}. Incluye herrajes de primera calidad y terminación profesional.${installHours > 0 ? ' Incluye colocación y ajuste en obra.' : ''}`,
          amount: finalPrice
        }
      ]
    };
    onOpenPrintQuote(quoteData);
  };

  // Filtrado de presupuestos en historial
  const filteredQuotes = quotesList.filter(q => {
    const matchesFilter = quoteFilter === 'all' 
      ? true 
      : quoteFilter === 'aprobado'
        ? q.status === 'aprobado'
        : quoteFilter === 'no_aprobado'
          ? (q.status === 'no_aprobado' || q.status === 'rechazado')
          : (q.status === 'enviado' || q.status === 'borrador');
    
    const query = quoteSearch.toLowerCase();
    const matchesSearch = !query || 
      q.quote_number?.toLowerCase().includes(query) ||
      q.client_name?.toLowerCase().includes(query) ||
      q.project_title?.toLowerCase().includes(query) ||
      q.rejection_reason?.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6">
      
      {/* Toast Notificación */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-amber-500/50 flex items-center gap-2 text-xs animate-in slide-in-from-bottom">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Barra Superior con Selector de Vista (Cotizador vs Historial & Indicadores) */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-600 flex items-center justify-center text-white shadow-sm">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Gestión de Costos & Presupuestos
              </h1>
              <p className="text-xs text-slate-500">
                Calculá costos de materiales y taller, emití cotizaciones y analizá el % de presupuestos aprobados.
              </p>
            </div>
          </div>
        </div>

        {/* Toggle Pestañas de la Sección */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-1 rounded-xl flex items-center border border-slate-200">
            <button
              onClick={() => setActiveView('calculator')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'calculator'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calculator className="w-4 h-4 text-amber-600" />
              <span>Cotizador de Costos</span>
            </button>
            <button
              onClick={() => setActiveView('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeView === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4 text-indigo-600" />
              <span>Historial & Tasa de Aprobación</span>
              {quotesStats && (
                <span className={`text-[10px] font-black px-2 py-0.2 rounded-full border ${
                  quotesStats.tasaAprobacion >= 60 
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                    : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}>
                  {quotesStats.tasaAprobacion}%
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* VISTA 1: COTIZADOR INTERACTIVO DE COSTOS                        */}
      {/* ============================================================== */}
      {activeView === 'calculator' && (
        <div className="space-y-6">
          
          {/* Barra de Acciones del Presupuesto Actual */}
          <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-md border border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {editingQuoteId && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full">
                  Editando {editingQuoteNumber}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuoteId(null);
                      setEditingQuoteNumber('');
                    }}
                    className="hover:text-white cursor-pointer underline ml-1"
                    title="Dejar de editar para guardar como presupuesto nuevo"
                  >
                    Nuevo
                  </button>
                </span>
              )}
              <span className="text-xs font-bold text-slate-400">Total Cotizado Actual:</span>
              <span className="text-lg font-black text-amber-400">
                {formatCurrency(finalPrice, currency)}
              </span>
              <span className="text-xs text-slate-400 hidden sm:inline">
                ({isCustomPrice ? effectiveMarkupPercent : markupPercent}% margen | {workshopHours + installHours} hs mano de obra)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenPrint()}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                Imprimir
              </button>

              <button
                type="button"
                onClick={async () => {
                  const saved = await handleSaveCurrentQuote('enviado');
                  if (saved) showToast(`Presupuesto ${saved.quote_number} guardado como ENVIADO / PENDIENTE.`);
                }}
                className="bg-cyan-700 hover:bg-cyan-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                title="Guarda la cotización como enviada para hacerle seguimiento"
              >
                <Save className="w-3.5 h-3.5" />
                Guardar Presupuesto
              </button>

              <button
                type="button"
                onClick={handleOpenRejectFromCurrentForm}
                className="bg-rose-700 hover:bg-rose-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                title="Registrar si el cliente ya declinó el presupuesto"
              >
                <XCircle className="w-3.5 h-3.5" />
                Marcar No Aprobado
              </button>

              <button
                type="button"
                onClick={handleCreateOrderFromQuote}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Aprobar y Crear Pedido
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Columna Izquierda: Entradas de Costo (2 columnas de ancho) */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* 1. Datos del Cliente y Proyecto */}
              <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    1. Datos del Cliente & Proyecto
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {(products || []).length > 0 && (
                      <select
                        value=""
                        onChange={(e) => handleLoadProductFromCatalog(e.target.value)}
                        className="text-xs border border-amber-300 bg-amber-50/70 text-amber-900 font-bold rounded-lg px-2.5 py-1 cursor-pointer max-w-full sm:max-w-[230px]"
                      >
                        <option value="">+ Cargar desde Catálogo...</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.estimated_hours || 0} hs)
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedClientObj && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Cliente del Maestro
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setClientId(null);
                            setSelectedClientObj(null);
                          }}
                          className="text-slate-500 hover:text-slate-800 underline font-semibold cursor-pointer"
                        >
                          Cambiar / Nuevo
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {(clients || []).length > 0 && (
                  <div className="relative">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Buscar cliente ya registrado por nombre, teléfono o dirección..."
                        value={clientSearch}
                        onFocus={() => setShowClientDropdown(true)}
                        onBlur={() => setTimeout(() => setShowClientDropdown(false), 180)}
                        onChange={(e) => {
                          setClientSearch(e.target.value);
                          setShowClientDropdown(true);
                        }}
                        className="w-full pl-8 pr-3 py-2 text-xs border border-amber-300 rounded-lg bg-slate-50 focus:bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    {showClientDropdown && (() => {
                      const q = clientSearch.trim().toLowerCase();
                      const matches = (clients || []).filter(c =>
                        !q ||
                        String(c.name || '').toLowerCase().includes(q) ||
                        String(c.phone || '').toLowerCase().includes(q) ||
                        String(c.address || '').toLowerCase().includes(q)
                      ).slice(0, 8);
                      if (matches.length === 0) return null;
                      return (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-30 max-h-56 overflow-y-auto divide-y divide-slate-100">
                          {matches.map(c => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setClientId(c.id);
                                setSelectedClientObj(c);
                                setClientName(c.name || '');
                                setClientPhone(c.phone || '');
                                setClientAddress(c.address || '');
                                if (c.contact_channel) setContactChannel(c.contact_channel);
                                setClientSearch('');
                                setShowClientDropdown(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-amber-50/70 transition-colors cursor-pointer flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                                  <span>{c.name}</span>
                                  {c.status === 'no_vender' && (
                                    <span className="text-[10px] font-black px-1.5 rounded bg-rose-50 text-rose-700 border border-rose-300">
                                      🚫 NO VENDER
                                    </span>
                                  )}
                                  {c.status !== 'no_vender' && String(c.observations || '').trim() && (
                                    <span className="text-[10px] font-bold px-1.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                      ⚠️ Obs.
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {[c.phone, c.address].filter(Boolean).join(' • ') || 'Sin datos adicionales'}
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-amber-700 shrink-0">Elegir</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {selectedClientObj && (selectedClientObj.status === 'no_vender' || String(selectedClientObj.observations || '').trim()) && (
                  <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    selectedClientObj.status === 'no_vender'
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}>
                    {selectedClientObj.status === 'no_vender' ? (
                      <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider block">
                        {selectedClientObj.status === 'no_vender'
                          ? '🚫 ALERTA: CLIENTE MARCADO COMO NO VENDER'
                          : '⚠️ Observaciones del Cliente'}
                      </span>
                      <p className="font-bold mt-0.5 break-words">
                        {selectedClientObj.observations || 'Este cliente fue marcado como NO VENDER en tu Maestro de Clientes.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Cliente *</label>
                    <input
                      type="text"
                      placeholder="Ej: Laura Martínez"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono / WhatsApp</label>
                    <input
                      type="text"
                      placeholder="+54 9 11 ..."
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Canal de Contacto</label>
                    <select
                      value={contactChannel}
                      onChange={(e) => setContactChannel(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 bg-white font-semibold"
                    >
                      <option value="">Seleccionar canal...</option>
                      {CONTACT_CHANNELS.map(ch => (
                        <option key={ch.id} value={ch.id}>{ch.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Proyecto / Mueble a Cotizar</label>
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Dirección de Entrega / Instalación</label>
                    <input
                      type="text"
                      placeholder="Calle, altura, localidad"
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Días de Validez del Presupuesto</label>
                    <input
                      type="number"
                      min="1"
                      value={validDays}
                      onChange={(e) => setValidDays(parseInt(e.target.value, 10) || 15)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Notas / Observaciones del Presupuesto</label>
                    <input
                      type="text"
                      placeholder="Detalles sobre grifería, herrajes, plazos..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Placas y Tableros */}
              <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-amber-600 shrink-0" />
                    2. Placas & Tableros (Total: {formatCurrency(totalSheetsCost, currency)})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {sheetMaterials.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => handleAddSheetFromCatalog(e.target.value)}
                        className="w-full sm:w-auto sm:max-w-[240px] min-w-0 text-xs border border-amber-300 bg-amber-50/70 text-amber-900 font-bold rounded-lg px-2.5 py-1.5 cursor-pointer focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="">+ Elegir placa del Maestro...</option>
                        <optgroup label="Placas y Maderas">
                          {sheetMaterials.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({formatCurrency(m.unit_cost, currency)})
                            </option>
                          ))}
                        </optgroup>
                        {otherMaterialsForSheets.length > 0 && (
                          <optgroup label="Otros Materiales">
                            {otherMaterialsForSheets.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({formatCurrency(m.unit_cost, currency)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={handleAddSheet}
                      className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Placa Manual
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {sheetItems.length === 0 ? (
                    <div className="text-center py-5 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 space-y-1">
                      <p>No hay placas agregadas a este presupuesto.</p>
                      <p className="text-[11px] text-slate-400">
                        {sheetMaterials.length > 0
                          ? 'Elegí una placa de tu Maestro de Materiales arriba o tocá "+ Placa Manual".'
                          : 'Todavía no tenés placas cargadas en Insumos & Config. Podés cargarlas allí o usar "+ Placa Manual".'}
                      </p>
                    </div>
                  ) : sheetItems.map((sheet, idx) => (
                    <div key={idx} className="flex flex-wrap sm:flex-nowrap items-end gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                      <div className="w-full sm:flex-1 sm:min-w-[220px] min-w-0 space-y-1.5">
                        <span className="text-[10px] text-slate-400 block font-bold">Placa / Material</span>
                        {(materials || []).length > 0 && (
                          <select
                            value={sheet.material_id ? String(sheet.material_id) : 'custom'}
                            onChange={(e) => handleSelectSheetMaterial(idx, e.target.value)}
                            className="w-full p-1.5 border border-slate-300 rounded text-xs font-bold bg-white text-slate-800 cursor-pointer"
                          >
                            <option value="custom">Carga manual / personalizada</option>
                            {sheetMaterials.length > 0 && (
                              <optgroup label="Placas y Maderas (Maestro)">
                                {sheetMaterials.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherMaterialsForSheets.length > 0 && (
                              <optgroup label="Otros Materiales (Maestro)">
                                {otherMaterialsForSheets.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        )}
                        {(!sheet.material_id || (materials || []).length === 0) && (
                          <input
                            type="text"
                            value={sheet.name}
                            onChange={(e) => {
                              const copy = [...sheetItems];
                              copy[idx].name = e.target.value;
                              setSheetItems(copy);
                            }}
                            className="w-full p-1.5 border border-slate-200 rounded text-xs font-semibold bg-white"
                            placeholder="Nombre de la placa o madera..."
                          />
                        )}
                      </div>
                      <div className="w-24">
                        <span className="text-[10px] text-slate-400 block font-bold">Cant. Placas</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={sheet.quantity_sheets}
                          onChange={(e) => {
                            const copy = [...sheetItems];
                            copy[idx].quantity_sheets = parseFloat(e.target.value) || 0;
                            setSheetItems(copy);
                          }}
                          className="w-full p-1.5 border border-slate-200 rounded text-xs text-center font-bold text-amber-800 bg-white"
                        />
                      </div>
                      <div className="w-28">
                        <span className="text-[10px] text-slate-400 block font-bold">Costo Unitario</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={sheet.unit_cost}
                          onChange={(e) => {
                            const copy = [...sheetItems];
                            copy[idx].unit_cost = parseFloat(e.target.value) || 0;
                            setSheetItems(copy);
                          }}
                          className="w-full p-1.5 border border-slate-200 rounded text-xs text-right font-mono bg-white"
                        />
                      </div>
                      <div className="w-24 text-right pb-1.5">
                        <span className="text-[10px] text-slate-400 block font-bold">Subtotal</span>
                        <span className="font-bold text-slate-800">
                          {formatCurrency(sheet.quantity_sheets * sheet.unit_cost, currency)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSheetItems(sheetItems.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 p-1.5 cursor-pointer"
                        title="Quitar placa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Herrajes y Tapacantos */}
              <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Hammer className="w-4 h-4 text-amber-600 shrink-0" />
                    3. Herrajes, Tapacantos & Correderas (Total: {formatCurrency(totalHardwareCost + totalEdgesCost, currency)})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {(materials || []).length > 0 && (
                      <select
                        value=""
                        onChange={(e) => handleAddHardwareFromCatalog(e.target.value)}
                        className="w-full sm:w-auto sm:max-w-[250px] min-w-0 text-xs border border-amber-300 bg-amber-50/70 text-amber-900 font-bold rounded-lg px-2.5 py-1.5 cursor-pointer focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="">+ Elegir insumo del Maestro...</option>
                        {hardwareOnlyMaterials.length > 0 && (
                          <optgroup label="Herrajes y Correderas">
                            {hardwareOnlyMaterials.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({formatCurrency(m.unit_cost, currency)}/{m.unit})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {edgebandMaterials.length > 0 && (
                          <optgroup label="Tapacantos">
                            {edgebandMaterials.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({formatCurrency(m.unit_cost, currency)}/{m.unit})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {otherInsumosMaterials.length > 0 && (
                          <optgroup label="Acabados, Consumibles y Otros">
                            {otherInsumosMaterials.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({formatCurrency(m.unit_cost, currency)}/{m.unit})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {fallbackMaterialsForHardware.length > 0 && (
                          <optgroup label="Placas y Maderas">
                            {fallbackMaterialsForHardware.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({formatCurrency(m.unit_cost, currency)}/{m.unit})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={handleAddHardware}
                      className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ítem Manual
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {hardwareItems.length === 0 ? (
                    <div className="text-center py-5 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 space-y-1">
                      <p>No hay herrajes, tapacantos ni correderas cargados.</p>
                      <p className="text-[11px] text-slate-400">
                        {primaryHardwareCatalog.length > 0
                          ? 'Elegí un insumo de tu Maestro de Materiales arriba o tocá "+ Ítem Manual".'
                          : 'Podés cargar tus herrajes y tapacantos en Insumos & Config o usar "+ Ítem Manual".'}
                      </p>
                    </div>
                  ) : hardwareItems.map((hw, idx) => (
                    <div key={idx} className="flex flex-wrap sm:flex-nowrap items-end gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                      <div className="w-full sm:flex-1 sm:min-w-[220px] min-w-0 space-y-1.5">
                        <span className="text-[10px] text-slate-400 block font-bold">Herraje / Tapacanto / Insumo</span>
                        {(materials || []).length > 0 && (
                          <select
                            value={hw.material_id ? String(hw.material_id) : 'custom'}
                            onChange={(e) => handleSelectHardwareMaterial(idx, e.target.value)}
                            className="w-full p-1.5 border border-slate-300 rounded text-xs font-bold bg-white text-slate-800 cursor-pointer"
                          >
                            <option value="custom">Carga manual / personalizado</option>
                            {hardwareOnlyMaterials.length > 0 && (
                              <optgroup label="Herrajes y Correderas (Maestro)">
                                {hardwareOnlyMaterials.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {edgebandMaterials.length > 0 && (
                              <optgroup label="Tapacantos (Maestro)">
                                {edgebandMaterials.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherInsumosMaterials.length > 0 && (
                              <optgroup label="Acabados, Consumibles y Otros (Maestro)">
                                {otherInsumosMaterials.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {fallbackMaterialsForHardware.length > 0 && (
                              <optgroup label="Placas y Maderas (Maestro)">
                                {fallbackMaterialsForHardware.map(m => (
                                  <option key={m.id} value={String(m.id)}>
                                    {m.name} — {formatCurrency(m.unit_cost, currency)}/{m.unit}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        )}
                        {(!hw.material_id || (materials || []).length === 0) && (
                          <input
                            type="text"
                            value={hw.name}
                            onChange={(e) => {
                              const copy = [...hardwareItems];
                              copy[idx].name = e.target.value;
                              setHardwareItems(copy);
                            }}
                            placeholder="Ej: Bisagras, correderas, tapacanto..."
                            className="w-full p-1.5 border border-slate-200 rounded text-xs font-medium bg-white"
                          />
                        )}
                      </div>
                      <div className="w-24">
                        <span className="text-[10px] text-slate-400 block font-bold truncate">
                          Cant. ({hw.unit || 'un.'})
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={hw.qty}
                          onChange={(e) => {
                            const copy = [...hardwareItems];
                            copy[idx].qty = parseFloat(e.target.value) || 0;
                            setHardwareItems(copy);
                          }}
                          className="w-full p-1.5 border border-slate-200 rounded text-xs text-center font-bold text-amber-800 bg-white"
                        />
                      </div>
                      <div className="w-28">
                        <span className="text-[10px] text-slate-400 block font-bold">Costo Unitario</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={hw.unit_cost}
                          onChange={(e) => {
                            const copy = [...hardwareItems];
                            copy[idx].unit_cost = parseFloat(e.target.value) || 0;
                            setHardwareItems(copy);
                          }}
                          className="w-full p-1.5 border border-slate-200 rounded text-xs text-right font-mono bg-white"
                        />
                      </div>
                      <div className="w-24 text-right pb-1.5">
                        <span className="text-[10px] text-slate-400 block font-bold">Subtotal</span>
                        <span className="font-bold text-slate-800">
                          {formatCurrency(hw.qty * hw.unit_cost, currency)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setHardwareItems(hardwareItems.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 p-1.5 cursor-pointer"
                        title="Quitar insumo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Mano de Obra y Costos Indirectos */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      4. Mano de Obra & Costos de Taller (Total: {formatCurrency(totalLaborCost, currency)})
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Calculá el costo laboral ingresando las horas y la tarifa horaria. Las tarifas base provienen de <b>Insumos & Config</b>.
                    </p>
                  </div>
                  {(hourlyWorkshopRate !== defaultHourlyWorkshop || hourlyInstallRate !== defaultHourlyInstall) && (
                    <button
                      type="button"
                      onClick={() => {
                        setHourlyWorkshopRate(defaultHourlyWorkshop);
                        setHourlyInstallRate(defaultHourlyInstall);
                      }}
                      className="text-xs text-amber-700 dark:text-amber-400 hover:underline font-bold flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                      title="Volver a las tarifas definidas en Configuración"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restablecer tarifas de taller</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Tarjeta Mano de Obra en Taller */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Mano de Obra Taller</span>
                      <span className="text-[10px] text-slate-400 font-semibold">Corte y armado</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                          Horas Taller
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={workshopHours}
                          onChange={(e) => setWorkshopHours(parseFloat(e.target.value) || 0)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                          Tarifa ($/h)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={hourlyWorkshopRate}
                          onChange={(e) => setHourlyWorkshopRate(parseFloat(e.target.value) || 0)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg font-bold text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Subtotal Taller:</span>
                      <span className="font-black text-slate-900 dark:text-white">
                        {formatCurrency(workshopHours * hourlyWorkshopRate, currency)}
                      </span>
                    </div>
                  </div>

                  {/* Tarjeta Mano de Obra en Instalación */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Instalación en Obra</span>
                      <span className="text-[10px] text-slate-400 font-semibold">Montaje en cliente</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                          Horas Colocación
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={installHours}
                          onChange={(e) => setInstallHours(parseFloat(e.target.value) || 0)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                          Tarifa ($/h)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={hourlyInstallRate}
                          onChange={(e) => setHourlyInstallRate(parseFloat(e.target.value) || 0)}
                          className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg font-bold text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Subtotal Colocación:</span>
                      <span className="font-black text-slate-900 dark:text-white">
                        {formatCurrency(installHours * hourlyInstallRate, currency)}
                      </span>
                    </div>
                  </div>

                  {/* Tarjeta Carga Fabril */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Carga Fabril (CIF)</span>
                      <button
                        type="button"
                        onClick={() => setOverheadEstimate(Math.round(workshopHours * hourlyOverheadRate))}
                        className="text-[10px] text-amber-700 dark:text-amber-400 hover:underline font-bold cursor-pointer"
                        title="Calcular según horas de taller × tasa de carga fabril"
                      >
                        Auto ({formatCurrency(Math.round(workshopHours * hourlyOverheadRate), currency)})
                      </button>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        Absorción ({formatCurrency(hourlyOverheadRate, currency)}/h × {workshopHours} hs)
                      </label>
                      <input
                        type="number"
                        step="500"
                        value={overheadEstimate}
                        onChange={(e) => setOverheadEstimate(parseFloat(e.target.value) || 0)}
                        className="w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 text-[10px] text-slate-500 dark:text-slate-400">
                      Alquiler, máquinas, luz trifásica, afilados
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Columna Derecha: Tarjeta de Resumen Comercial y Margen */}
            <div className="space-y-4">
              <div className="bg-gradient-to-b from-slate-900 to-slate-950 text-white rounded-2xl p-6 shadow-xl border border-amber-900/40 sticky top-20">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-400 pb-3 border-b border-slate-800 flex items-center justify-between">
                  <span>Estructura de Costos</span>
                  <DollarSign className="w-4 h-4 text-amber-400" />
                </h3>

                {/* Desglose de Costos Directos */}
                <div className="py-4 space-y-2 text-xs border-b border-slate-800">
                  <div className="flex justify-between text-slate-300">
                    <span>Placas & Tableros:</span>
                    <span className="font-semibold text-white">{formatCurrency(totalSheetsCost, currency)}</span>
                  </div>
                  {totalEdgesCost > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Tapacantos PVC:</span>
                      <span className="font-semibold text-white">{formatCurrency(totalEdgesCost, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-300">
                    <span>Herrajes, Tapacantos & Otros:</span>
                    <span className="font-semibold text-white">{formatCurrency(totalHardwareCost, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Mano de Obra ({workshopHours + installHours} hs):</span>
                    <span className="font-semibold text-white">{formatCurrency(totalLaborCost, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Consumibles & Taller:</span>
                    <span className="font-semibold text-white">{formatCurrency(overheadEstimate, currency)}</span>
                  </div>

                  <div className="pt-2 flex justify-between font-bold text-sm text-amber-200 border-t border-slate-800/80">
                    <span>Costo Directo Total:</span>
                    <span>{formatCurrency(totalDirectCost, currency)}</span>
                  </div>
                </div>

                {/* Ajuste de Margen Comercial % */}
                <div className="py-4 space-y-3 border-b border-slate-800">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-1.5">
                      <span className="text-slate-300">Margen de Ganancia (Markup):</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="500"
                          step="any"
                          value={isCustomPrice ? effectiveMarkupPercent : markupPercent}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            handleMarkupChange(Number.isFinite(val) ? val : 0);
                          }}
                          className="w-18 px-2 py-1 bg-slate-800 border border-slate-700 rounded text-xs text-right font-bold text-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <span className="text-amber-400 font-bold">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="150"
                      step="1"
                      value={Math.min(150, Math.max(10, Number(isCustomPrice ? effectiveMarkupPercent : markupPercent) || 0))}
                      onChange={(e) => handleMarkupChange(parseFloat(e.target.value) || 0)}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className={`flex justify-between text-xs font-bold ${profitMarginAmount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    <span>Ganancia Neta para el Taller:</span>
                    <span>
                      {profitMarginAmount >= 0 ? '+' : ''}
                      {formatCurrency(profitMarginAmount, currency)}
                    </span>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Descuento Comercial ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={discountAmount}
                      onChange={(e) => handleDiscountChange(parseFloat(e.target.value) || 0)}
                      className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-xs text-white"
                    />
                  </div>
                </div>

                {/* Precio Final Sugerido / Cotizado Editable */}
                <div className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="cotizador-precio-final"
                      className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1.5"
                    >
                      <span>{isCustomPrice ? 'Precio Cotizado (Manual)' : 'Precio Sugerido al Cliente'}</span>
                      <Pencil className="w-3 h-3 text-amber-400/80" />
                    </label>
                    {isCustomPrice && (
                      <button
                        type="button"
                        onClick={() => setCustomFinalPrice(null)}
                        className="text-[11px] text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer underline"
                        title="Volver al precio calculado automáticamente por costo + margen"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Sugerido
                      </button>
                    )}
                  </div>

                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xl font-black text-amber-400 pointer-events-none select-none">
                      {currency}
                    </span>
                    <input
                      id="cotizador-precio-final"
                      type="number"
                      min="0"
                      step="any"
                      value={customFinalPrice !== null ? customFinalPrice : String(suggestedPrice)}
                      onChange={(e) => setCustomFinalPrice(e.target.value)}
                      onBlur={() => {
                        if (customFinalPrice === '') setCustomFinalPrice(null);
                      }}
                      className="w-full pl-9 pr-3 py-2 bg-slate-800/90 border-2 border-amber-500/60 focus:border-amber-400 rounded-xl text-2xl sm:text-3xl font-black text-amber-400 tracking-tight focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    />
                  </div>

                  {isCustomPrice && (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                      <span>Sugerido: <b className="text-slate-200">{formatCurrency(suggestedPrice, currency)}</b></span>
                      <span className="text-amber-300 font-bold">
                        Margen real: {effectiveMarkupPercent}%
                      </span>
                    </div>
                  )}

                  {/* Botones rápidos de redondeo */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] text-slate-400 font-semibold mr-0.5">Redondear:</span>
                    {[1000, 5000, 10000].map(step => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => handleRoundFinalPrice(step)}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 cursor-pointer transition-colors"
                      >
                        {currency}{step >= 1000 ? `${step / 1000}k` : step}
                      </button>
                    ))}
                  </div>

                  <div className="text-xs text-slate-400 pt-2 flex justify-between border-t border-slate-800/80">
                    <span>50% Seña inicial:</span>
                    <b className="text-white">{formatCurrency(Math.round(finalPrice * 0.5), currency)}</b>
                  </div>
                  <div className="text-xs text-slate-400 flex justify-between">
                    <span>50% Saldo contra entrega:</span>
                    <b className="text-white">{formatCurrency(Math.round(finalPrice * 0.5), currency)}</b>
                  </div>
                </div>

                {/* Botones de acción */}
                <div className="pt-4 space-y-2">
                  <button
                    onClick={handleCreateOrderFromQuote}
                    className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Convertir en Pedido Activo
                  </button>

                  <button
                    onClick={() => handleSaveCurrentQuote('enviado')}
                    className="w-full bg-cyan-700 hover:bg-cyan-600 text-white font-semibold py-2 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                  >
                    <Save className="w-4 h-4" />
                    Guardar para Seguimiento
                  </button>

                  <button
                    onClick={handleOpenRejectFromCurrentForm}
                    className="w-full bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-700/60 font-semibold py-2 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <XCircle className="w-4 h-4 text-rose-400" />
                    Registrar como No Aprobado
                  </button>

                  <button
                    onClick={() => handleOpenPrint()}
                    className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-slate-700"
                  >
                    <Printer className="w-4 h-4 text-amber-400" />
                    Ver Presupuesto Formal Imprimible
                  </button>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* VISTA 2: HISTORIAL DE PRESUPUESTOS & INDICADOR DE APROBACIÓN    */}
      {/* ============================================================== */}
      {activeView === 'history' && (
        <div className="space-y-6">
          
          {/* 4 Tarjetas de Resumen & Tasa de Aprobación */}
          {quotesStats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Tarjeta Principal: Tasa de Aprobación */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white p-5 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-black tracking-wider text-amber-400">
                      Tasa de Aprobación
                    </span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                      quotesStats.tasaAprobacion >= 60 
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500' 
                        : quotesStats.tasaAprobacion >= 40 
                          ? 'bg-amber-950 text-amber-300 border-amber-500' 
                          : 'bg-rose-950 text-rose-300 border-rose-500'
                    }`}>
                      {quotesStats.tasaAprobacion >= 60 ? 'Excelente' : quotesStats.tasaAprobacion >= 40 ? 'Saludable' : 'Baja'}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-3xl font-black text-amber-400">
                      {quotesStats.tasaAprobacion}%
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">
                      aprobados
                    </span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
                    <div 
                      className="bg-emerald-500 h-full" 
                      style={{ width: `${Math.min(100, quotesStats.tasaAprobacion)}%` }}
                    ></div>
                    <div 
                      className="bg-rose-500 h-full" 
                      style={{ width: `${Math.max(0, 100 - quotesStats.tasaAprobacion)}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[10px] font-bold mt-1.5 text-slate-400">
                    <span className="text-emerald-400">✓ {quotesStats.approvedCount} Aprobados</span>
                    <span className="text-rose-400">✕ {quotesStats.rejectedCount} No Aprobados</span>
                  </div>
                </div>
              </div>

              {/* Total Ganado */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Monto Aprobado / Ganado
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  </div>
                  <span className="text-2xl font-black text-emerald-600 block mt-2">
                    {formatCurrency(quotesStats.montoAprobado, currency)}
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-medium mt-2">
                  En <b>{quotesStats.approvedCount} presupuestos</b> confirmados
                </span>
              </div>

              {/* Total Perdido (No Aprobados) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Presupuestos No Aprobados
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                      <XCircle className="w-4 h-4" />
                    </div>
                  </div>
                  <span className="text-2xl font-black text-rose-600 block mt-2">
                    {formatCurrency(quotesStats.montoRechazado, currency)}
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-medium mt-2">
                  En <b>{quotesStats.rejectedCount} cotizaciones</b> rechazadas
                </span>
              </div>

              {/* En Negociación / Espera */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      En Espera / Enviados
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                  </div>
                  <span className="text-2xl font-black text-cyan-600 block mt-2">
                    {formatCurrency(quotesStats.montoPendiente, currency)}
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-medium mt-2">
                  En <b>{quotesStats.pendingCount} cotizaciones</b> sin respuesta
                </span>
              </div>

            </div>
          )}

          {/* Ranking de Motivos de Rechazo */}
          {quotesStats?.motivosRechazo?.length > 0 && (
            <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" />
                  Desglose de Motivos de Presupuestos No Aprobados
                </h3>
                <span className="text-xs text-slate-400">
                  Total Perdido: <b>{formatCurrency(quotesStats.montoRechazado, currency)}</b>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {quotesStats.motivosRechazo.map((m, idx) => {
                  const percentOfLost = quotesStats.rejectedCount > 0 
                    ? Math.round((m.count / quotesStats.rejectedCount) * 100) 
                    : 0;
                  return (
                    <div key={idx} className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 space-y-1.5">
                      <div className="flex justify-between items-start text-xs">
                        <span className="font-bold text-slate-200 leading-snug">{m.reason}</span>
                        <span className="font-black text-rose-400 text-sm ml-2">{m.count} ({percentOfLost}%)</span>
                      </div>
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-rose-500 h-full rounded-full" 
                          style={{ width: `${percentOfLost}%` }}
                        ></div>
                      </div>
                      <div className="text-[11px] text-slate-400 text-right">
                        Monto: <b>{formatCurrency(m.amount, currency)}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filtros y Buscador de la Tabla */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar por cliente, cotización o mueble..."
                  value={quoteSearch}
                  onChange={(e) => setQuoteSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Botones de filtro rápido */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                <button
                  onClick={() => setQuoteFilter('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    quoteFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos ({quotesList.length})
                </button>
                <button
                  onClick={() => setQuoteFilter('aprobado')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    quoteFilter === 'aprobado' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-emerald-700'
                  }`}
                >
                  ✓ Aprobados ({quotesStats?.approvedCount || 0})
                </button>
                <button
                  onClick={() => setQuoteFilter('no_aprobado')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    quoteFilter === 'no_aprobado' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600 hover:text-rose-700'
                  }`}
                >
                  ✕ No Aprobados ({quotesStats?.rejectedCount || 0})
                </button>
                <button
                  onClick={() => setQuoteFilter('enviado')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    quoteFilter === 'enviado' ? 'bg-white text-cyan-700 shadow-xs' : 'text-slate-600 hover:text-cyan-700'
                  }`}
                >
                  ⏳ En Espera ({quotesStats?.pendingCount || 0})
                </button>
              </div>
            </div>

            <button
              onClick={() => setActiveView('calculator')}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo Presupuesto
            </button>
          </div>

          {/* Tabla de Presupuestos */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">N° Cotización</th>
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Proyecto / Mueble</th>
                    <th className="py-3 px-4 text-right">Total Presupuestado</th>
                    <th className="py-3 px-4 text-center">Estado</th>
                    <th className="py-3 px-4">Motivo / Notas</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQuotes.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400 italic">
                        {loadingQuotes ? 'Cargando presupuestos...' : 'No se encontraron presupuestos con los filtros aplicados.'}
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((q) => {
                      const isApproved = q.status === 'aprobado';
                      const isRejected = q.status === 'no_aprobado' || q.status === 'rechazado';
                      const isPending = !isApproved && !isRejected;

                      return (
                        <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-amber-700">
                            {q.quote_number}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {formatDate(q.date)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-slate-900 block">{q.client_name}</span>
                            {q.client_phone && (
                              <span className="text-[11px] text-slate-400 block">{q.client_phone}</span>
                            )}
                            {q.contact_channel && (
                              <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                {getContactChannelLabel(q.contact_channel)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800 max-w-xs truncate" title={q.project_title}>
                            {q.project_title}
                          </td>
                          <td className="py-3 px-4 text-right font-black text-slate-900 text-sm whitespace-nowrap">
                            {formatCurrency(q.final_price, currency)}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {isApproved && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-300 bg-emerald-950 border border-emerald-400 px-2.5 py-0.5 rounded-full shadow-[0_0_8px_rgba(52,211,153,0.3)]">
                                <Check className="w-3 h-3" /> Aprobado
                              </span>
                            )}
                            {isRejected && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-rose-300 bg-rose-950 border border-rose-500 px-2.5 py-0.5 rounded-full shadow-[0_0_8px_rgba(244,63,94,0.3)]">
                                <X className="w-3 h-3" /> No Aprobado
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-cyan-300 bg-cyan-950 border border-cyan-400 px-2.5 py-0.5 rounded-full shadow-[0_0_8px_rgba(6,182,212,0.3)]">
                                <Clock className="w-3 h-3" /> En Espera
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            {isRejected && q.rejection_reason && (
                              <div className="text-rose-700 font-bold flex items-center gap-1">
                                <span className="bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded text-[10px]">
                                  {q.rejection_reason}
                                </span>
                              </div>
                            )}
                            {q.notes && (
                              <span className="text-slate-400 text-[11px] truncate block mt-0.5" title={q.notes}>
                                {q.notes}
                              </span>
                            )}
                            {!isRejected && !q.notes && (
                              <span className="text-slate-300 italic text-[11px]">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Botón Aprobar si está pendiente o no aprobado */}
                              {!isApproved && (
                                <button
                                  type="button"
                                  onClick={() => handleApproveFromList(q)}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                  title="Aprobar y Convertir en Pedido de Taller"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}

                              {/* Botón No Aprobado si está pendiente */}
                              {isPending && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRejectFromList(q)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Registrar como No Aprobado"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              )}

                              {/* Botón Reabrir / Cambiar Motivo si está rechazado */}
                              {isRejected && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRejectFromList(q)}
                                  className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                  title="Editar motivo de rechazo"
                                >
                                  <Tag className="w-4 h-4" />
                                </button>
                              )}

                              {/* Cargar en Cotizador */}
                              <button
                                type="button"
                                onClick={() => handleLoadQuoteIntoCalculator(q)}
                                className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                title="Cargar y editar en el cotizador interactivo"
                              >
                                <Calculator className="w-4 h-4" />
                              </button>

                              {/* Imprimir */}
                              <button
                                type="button"
                                onClick={() => handleOpenPrint({
                                  client_name: q.client_name,
                                  client_phone: q.client_phone,
                                  client_address: q.client_address,
                                  project_title: q.project_title,
                                  date: q.date,
                                  valid_days: q.details?.validDays || 15,
                                  final_price: q.final_price,
                                  deposit_amount: Math.round(q.final_price * 0.5),
                                  balance_amount: Math.round(q.final_price * 0.5),
                                  notes: q.notes,
                                  items: [{ title: q.project_title, amount: q.final_price }]
                                })}
                                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Imprimir Presupuesto Formal"
                              >
                                <Printer className="w-4 h-4" />
                              </button>

                              {/* Eliminar */}
                              <button
                                type="button"
                                onClick={() => handleDeleteQuote(q.id, q.quote_number)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar Presupuesto"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL INTERACTIVO: REGISTRAR PRESUPUESTO NO APROBADO           */}
      {/* ============================================================== */}
      {rejectModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            
            {/* Cabecera del Modal */}
            <div className="bg-rose-950 text-white p-5 flex items-center justify-between border-b border-rose-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-600 flex items-center justify-center">
                  <XCircle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Registrar Presupuesto No Aprobado
                  </h3>
                  <span className="text-[11px] text-rose-300">
                    Alimentará tu indicador de efectividad comercial y % de aprobación
                  </span>
                </div>
              </div>
              <button
                onClick={() => setRejectModal({ ...rejectModal, isOpen: false })}
                className="text-rose-300 hover:text-white font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Contenido del Modal */}
            <div className="p-6 space-y-4">
              
              {/* Resumen del Presupuesto */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-slate-500">{rejectModal.quoteNumber}</span>
                  <span className="font-black text-slate-900 text-sm">{formatCurrency(rejectModal.finalPrice, currency)}</span>
                </div>
                <div className="font-bold text-slate-800">{rejectModal.projectTitle}</div>
                <div className="text-slate-500">Cliente: <b>{rejectModal.clientName}</b></div>
              </div>

              {/* Selección del Motivo de Rechazo */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ¿Por qué motivo no se aprobó el presupuesto? *
                </label>
                <div className="space-y-1.5">
                  {REJECTION_REASONS.map((r, i) => (
                    <label 
                      key={i} 
                      className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        rejectModal.reason === r 
                          ? 'bg-rose-50 border-rose-400 font-bold text-rose-900' 
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="rejectionReason"
                        checked={rejectModal.reason === r}
                        onChange={() => setRejectModal({ ...rejectModal, reason: r })}
                        className="accent-rose-600"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Campo para motivo personalizado si eligió "Otro motivo" */}
              {rejectModal.reason === 'Otro motivo' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Especificar motivo personalizado:
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: El cliente se mudó de provincia..."
                    value={rejectModal.customReason}
                    onChange={(e) => setRejectModal({ ...rejectModal, customReason: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}

              {/* Notas u observaciones */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notas adicionales / feedback del cliente:
                </label>
                <textarea
                  rows="2"
                  placeholder="Detalles de la conversación o propuesta rechazada..."
                  value={rejectModal.notes}
                  onChange={(e) => setRejectModal({ ...rejectModal, notes: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                ></textarea>
              </div>

            </div>

            {/* Footer con botones de confirmación */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRejectModal({ ...rejectModal, isOpen: false })}
                className="bg-white hover:bg-slate-100 text-slate-700 font-semibold px-4 py-2 rounded-lg text-xs border border-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRejection}
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Confirmar No Aprobado
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR CONVERSIÓN A PEDIDO (SEÑA, MEDIO DE PAGO, ENTREGA Y PRIORIDAD) */}
      {convertModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overflow-x-hidden border border-slate-200">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-black truncate">Confirmar Aprobación y Pedido</h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {convertModal.mode === 'list' && convertModal.quote
                      ? `${convertModal.quote.quote_number} • ${convertModal.quote.client_name}`
                      : `${clientName} • ${projectTitle || 'Nuevo Pedido'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConvertModal(prev => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmConvertToOrder} className="p-4 sm:p-5 space-y-4">
              <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 flex items-center justify-between text-xs">
                <span className="font-bold text-amber-900">Precio Total del Pedido:</span>
                <span className="text-base font-black text-amber-800">
                  {formatCurrency(convertModal.totalPrice, currency)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">Seña Cobrada ({currency})</label>
                  <div className="flex items-center gap-1">
                    {[0, 50, 100].map(pct => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setConvertModal(prev => ({ ...prev, depositPaid: Math.round(prev.totalPrice * (pct / 100)) }))}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 hover:bg-amber-100 text-slate-700 border border-slate-200 cursor-pointer"
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={convertModal.depositPaid}
                  onChange={(e) => setConvertModal(prev => ({ ...prev, depositPaid: e.target.value }))}
                  className="w-full text-base font-black p-2.5 border border-slate-300 rounded-lg text-emerald-700 bg-white"
                />
                <div className="text-[11px] text-slate-500 flex justify-between">
                  <span>Saldo pendiente:</span>
                  <b className="text-amber-700">
                    {formatCurrency(Math.max(0, Math.round(convertModal.totalPrice - (Number(convertModal.depositPaid) || 0))), currency)}
                  </b>
                </div>
              </div>

              {Number(convertModal.depositPaid) > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Medio de Pago de la Seña (ingresa a Caja)</label>
                  <select
                    value={convertModal.depositMethod}
                    onChange={(e) => setConvertModal(prev => ({ ...prev, depositMethod: e.target.value }))}
                    className="w-full text-xs p-2.5 border border-emerald-300 rounded-lg bg-white font-bold"
                  >
                    {Object.entries(PAYMENT_METHODS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de Entrega Prometida</label>
                  <input
                    type="date"
                    required
                    value={convertModal.deliveryDate}
                    onChange={(e) => setConvertModal(prev => ({ ...prev, deliveryDate: e.target.value }))}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Prioridad</label>
                  <select
                    value={convertModal.priority}
                    onChange={(e) => setConvertModal(prev => ({ ...prev, priority: e.target.value }))}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="normal">Normal</option>
                    <option value="alta">Alta</option>
                    <option value="urgente">Urgente 🔥</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertModal(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isConvertingOrder}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isConvertingOrder ? 'Creando pedido...' : 'Aprobar y Crear Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
