// Puente liviano de notificaciones Toast y diálogos de confirmación (reemplaza alert/confirm nativos en PWA/iPhone)

const toastListeners = new Set();
let confirmHandler = null;
const nativeAlert = typeof window !== 'undefined' && typeof window.alert === 'function'
  ? window.alert.bind(window)
  : null;

export function notify(message, type = 'info') {
  const text = String(message || '').trim();
  if (!text) return;
  if (toastListeners.size === 0) {
    if (nativeAlert) nativeAlert(text);
    return;
  }
  const resolvedType = type === 'auto'
    ? (/error|falló|inválid|incorrect|no se pudo/i.test(text)
        ? 'error'
        : /éxito|guardad|cread|actualizad|eliminad|sincronizad|aprobado|registrad/i.test(text)
          ? 'success'
          : 'info')
    : type;

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  toastListeners.forEach(fn => fn({ id, message: text, type: resolvedType }));
}

export function installGlobalToastAlert() {
  if (typeof window === 'undefined') return;
  window.alert = (msg) => notify(msg, 'auto');
}

export function subscribeToasts(fn) {
  toastListeners.add(fn);
  return () => toastListeners.delete(fn);
}

export function registerConfirmHandler(fn) {
  confirmHandler = fn;
  return () => {
    if (confirmHandler === fn) confirmHandler = null;
  };
}

export function confirmAction(message, options = {}) {
  if (typeof confirmHandler === 'function') {
    return confirmHandler({
      message: String(message || '¿Confirmás esta acción?'),
      title: options.title || 'Confirmar acción',
      confirmLabel: options.confirmLabel || 'Confirmar',
      cancelLabel: options.cancelLabel || 'Cancelar',
      danger: Boolean(options.danger)
    });
  }
  return Promise.resolve(window.confirm(String(message || '¿Confirmás esta acción?')));
}
