import { useState } from 'react';
import TomMascot from './TomMascot';

const storageKey = id => `tom-tip:${id}`;

function wasSeen(id) {
  try { return localStorage.getItem(storageKey(id)) === '1'; } catch { return false; }
}

// Dica de primeira visita: aparece uma vez por tela e some ao ser dispensada.
export default function TomTip({ id, title, children, className = '' }) {
  const [open, setOpen] = useState(() => !wasSeen(id));
  if (!open) return null;
  const dismiss = () => {
    try { localStorage.setItem(storageKey(id), '1'); } catch { /* modo privado: só fecha */ }
    setOpen(false);
  };
  return (
    <aside aria-label="Dica" className={`flex items-end gap-1 ${className}`}>
      <TomMascot mood="guide" size={104} className="-mb-1" />
      <div className="relative mb-3 min-w-0 flex-1 rounded-2xl rounded-bl-md border border-edge-subtle bg-surface-raised p-3 shadow-lg">
        <p className="text-sm font-bold text-content-primary">{title}</p>
        <div className="mt-1 text-sm leading-relaxed text-content-secondary">{children}</div>
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={dismiss}
            className="min-h-11 rounded-full px-4 text-sm font-semibold text-brand hover:bg-brand-subtleBg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            Entendi
          </button>
        </div>
      </div>
    </aside>
  );
}
