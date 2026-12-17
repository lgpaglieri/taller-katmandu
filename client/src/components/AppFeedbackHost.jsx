import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { subscribeToasts, registerConfirmHandler } from '../utils/feedback';

export default function AppFeedbackHost() {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  useEffect(() => {
    return subscribeToasts((toast) => {
      setToasts(prev => [...prev.slice(-3), toast]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== toast.id));
      }, 4200);
    });
  }, []);

  useEffect(() => {
    return registerConfirmHandler((opts) => {
      return new Promise((resolve) => {
        setConfirmState({ ...opts, resolve });
      });
    });
  }, []);

  const handleConfirmChoice = useCallback((accepted) => {
    if (confirmState?.resolve) {
      confirmState.resolve(accepted);
    }
    setConfirmState(null);
  }, [confirmState]);

  return (
    <>
      {/* Contenedor Global de Toasts (respetando barra inferior en iPhone) */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-5 right-3 left-3 sm:left-auto sm:right-5 z-[100] flex flex-col gap-2 pointer-events-none no-print sm:max-w-sm">
          {toasts.map(t => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl px-4 py-3 shadow-2xl border flex items-start gap-2.5 text-xs backdrop-blur-sm ${
                t.type === 'error'
                  ? 'bg-rose-950 text-rose-100 border-rose-500/70'
                  : t.type === 'success'
                    ? 'bg-[#26211a] text-[#f4f3f0] border-emerald-500/60'
                    : 'bg-[#26211a] text-[#f4f3f0] border-amber-500/60'
              }`}
            >
              {t.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              ) : t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <span className="font-semibold flex-1 leading-snug break-words">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modal Global de Confirmación (estética KMND, sin popups nativos en PWA) */}
      {confirmState && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-[110] p-3 sm:p-4 no-print">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div className={`p-4 flex items-center gap-2.5 text-white ${confirmState.danger ? 'bg-rose-700' : 'bg-[#3a4537]'}`}>
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-black">{confirmState.title}</h3>
            </div>
            <div className="p-5 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {confirmState.message}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
              >
                {confirmState.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`px-4 py-2 text-xs font-bold text-white rounded-lg shadow-xs cursor-pointer ${
                  confirmState.danger
                    ? 'bg-rose-700 hover:bg-rose-600'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
