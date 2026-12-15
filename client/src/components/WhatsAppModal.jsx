import React, { useState } from 'react';
import { MessageSquare, X, Send, Copy, Check, Phone } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export default function WhatsAppModal({ order, settings, onClose }) {
  const currency = settings?.currency_symbol || '$';
  const rawPhone = order?.client_phone || '';
  // Limpiar caracteres no numéricos
  const cleanPhoneDigits = rawPhone.replace(/\D/g, '');
  
  // Formatear para Argentina si falta el código de país (549...)
  let formattedPhone = cleanPhoneDigits;
  if (formattedPhone.startsWith('15')) {
    formattedPhone = '549' + formattedPhone.slice(2);
  } else if (formattedPhone.startsWith('11') || formattedPhone.startsWith('2') || formattedPhone.startsWith('3')) {
    formattedPhone = '549' + formattedPhone;
  } else if (!formattedPhone.startsWith('54') && formattedPhone.length > 0) {
    formattedPhone = '549' + formattedPhone;
  }

  const businessName = settings?.business_name || 'Taller Katmandú';
  const totalPrice = formatCurrency(order?.total_price || 0, currency);
  const depositPaid = formatCurrency(order?.deposit_paid || 0, currency);
  const balancePending = formatCurrency(order?.balance_pending || 0, currency);
  const installationText = order?.installation_required === 1 
    ? 'colocación e instalación en tu domicilio' 
    : 'retiro por nuestro taller';

  // Plantillas de mensajes automáticos
  const templates = {
    deposit: `¡Hola ${order?.client_name || ''}! Te confirmamos la recepción de la seña por tu pedido "${order?.title || ''}" (Orden ${order?.order_number || ''}). Tu mueble ya ingresó en producción en el taller. Te mantendremos al tanto del avance. Saludos de ${businessName}!`,
    ready: `¡Hola ${order?.client_name || ''}! Te avisamos que tu pedido "${order?.title || ''}" (Orden ${order?.order_number || ''}) ya está listo en el taller. Nos comunicamos para coordinar el día y horario de ${installationText}. Saldo restante contra entrega: ${balancePending}. Saludos de ${businessName}!`,
    balance: `¡Hola ${order?.client_name || ''}! Nos comunicamos de ${businessName} para coordinar los detalles de entrega de tu pedido "${order?.title || ''}". El saldo pendiente a cancelar es de ${balancePending}. ¿En qué horario te queda cómodo coordinar?`,
    custom: `¡Hola ${order?.client_name || ''}! Te escribimos de ${businessName} por tu pedido "${order?.title || ''}" (Orden ${order?.order_number || ''}). `
  };

  const [phoneInput, setPhoneInput] = useState(formattedPhone);
  const [selectedTemplate, setSelectedTemplate] = useState('deposit');
  const [copied, setCopied] = useState(false);
  const [customMessage, setCustomMessage] = useState(templates.deposit);

  if (!order) return null;

  const handleSelectTemplate = (key) => {
    setSelectedTemplate(key);
    setCustomMessage(templates[key]);
  };

  const handleOpenWhatsApp = () => {
    if (!phoneInput) {
      alert('Por favor ingresá un número de teléfono válido con código de área.');
      return;
    }
    const encoded = encodeURIComponent(customMessage);
    const url = `https://wa.me/${phoneInput}?text=${encoded}`;
    window.open(url, '_blank');
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(customMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden text-slate-100 flex flex-col">
        
        {/* Cabecera */}
        <div className="bg-emerald-950/80 border-b border-emerald-800/40 p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-white">Enviar Mensaje de WhatsApp</h3>
              <p className="text-xs text-emerald-300">
                {order.client_name} • Orden {order.order_number}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="p-4 sm:p-5 space-y-4 text-xs">
          
          {/* Teléfono de destino */}
          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
              Número de Teléfono (con código de país y área, sin 0 ni 15)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Ej: 5491145678900"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            {rawPhone && phoneInput !== rawPhone && (
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Original cargado: {rawPhone}
              </span>
            )}
          </div>

          {/* Selector de Plantilla Rápida */}
          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Elegir Mensaje Rápido
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectTemplate('deposit')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedTemplate === 'deposit'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs text-white">1. Seña Recibida</div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">Confirmar inicio en taller</div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTemplate('ready')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedTemplate === 'ready'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs text-white">2. Mueble Listo</div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">Coordinar entrega & saldo</div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTemplate('balance')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedTemplate === 'balance'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs text-white">3. Recordatorio Saldo</div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">Saldo {balancePending}</div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTemplate('custom')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedTemplate === 'custom'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs text-white">4. Personalizado</div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">Mensaje libre</div>
              </button>
            </div>
          </div>

          {/* Área de Texto Editable */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                Texto del Mensaje (Podés editarlo antes de enviar)
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[10px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer font-bold"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copiado!' : 'Copiar texto'}
              </button>
            </div>
            <textarea
              rows={4}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-200 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none font-sans"
            />
          </div>

        </div>

        {/* Botones de Acción */}
        <div className="bg-slate-950 p-4 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-400 hover:text-white font-bold text-xs hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-950/60 transition-all active:scale-95 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Abrir WhatsApp y Enviar</span>
          </button>
        </div>

      </div>
    </div>
  );
}
