import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Check, CircleAlert, Info, X } from 'lucide-react';

const ToastContext = createContext(null);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, tone = 'info') => {
    const id = crypto.randomUUID();
    setItems((old) => [...old, { id, message, tone }]);
    window.setTimeout(() => setItems((old) => old.filter((item) => item.id !== id)), 4200);
  }, []);
  const toast = useMemo(() => ({ success: (m) => push(m, 'success'), error: (m) => push(m, 'error'), info: (m) => push(m, 'info') }), [push]);
  const icons = { success: Check, error: CircleAlert, info: Info };
  return <ToastContext.Provider value={toast}>{children}<div className="toasts" aria-live="polite">{items.map((item) => { const Icon = icons[item.tone]; return <div className={`toast toast-${item.tone}`} key={item.id}><Icon size={16} /><span>{item.message}</span><button onClick={() => setItems((old) => old.filter((x) => x.id !== item.id))} aria-label="Dismiss"><X size={15} /></button></div>; })}</div></ToastContext.Provider>;
}
export const useToast = () => useContext(ToastContext);
