import { Icon } from './icons.jsx';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const DialogContext = createContext(null);

export function useAppDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useAppDialog harus digunakan di dalam DialogProvider.');
  return context;
}

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);
  const close = useCallback((result) => {
    setDialog(null);
    resolver.current?.(result);
    resolver.current = null;
  }, []);
  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve;
    setDialog({ kind: 'confirm', ...options });
  }), []);
  const alert = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve;
    setDialog({ kind: 'alert', ...options });
  }), []);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [dialog, close]);

  const value = { confirm, alert };
  return <DialogContext.Provider value={value}>{children}{dialog && createPortal(
    <div className="ig-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(false); }}>
      <section className={`ig-dialog ${dialog.tone === 'danger' ? 'is-danger' : ''}`} role={dialog.kind === 'confirm' ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="ig-dialog-title" aria-describedby="ig-dialog-message">
        <span className="ig-dialog-icon" aria-hidden="true"><Icon className={`fa-solid ${dialog.icon || (dialog.tone === 'danger' ? 'fa-triangle-exclamation' : dialog.tone === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info')}`}/></span>
        <div className="ig-dialog-copy"><h2 id="ig-dialog-title">{dialog.title || (dialog.kind === 'confirm' ? 'Konfirmasi' : 'Informasi')}</h2><p id="ig-dialog-message">{dialog.message}</p></div>
        <div className="ig-dialog-actions">{dialog.kind === 'confirm' && <button type="button" className="ig-dialog-cancel" onClick={() => close(false)} autoFocus>{dialog.cancelLabel || 'Batal'}</button>}<button type="button" className={`ig-dialog-accept ${dialog.tone === 'danger' ? 'is-danger' : ''}`} onClick={() => close(true)} autoFocus={dialog.kind === 'alert'}>{dialog.confirmLabel || (dialog.kind === 'confirm' ? 'Lanjutkan' : 'Mengerti')}</button></div>
      </section>
    </div>, document.body,
  )}</DialogContext.Provider>;
}
