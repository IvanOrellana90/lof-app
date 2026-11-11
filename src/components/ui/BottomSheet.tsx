import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Zona fija inferior (botón principal). */
  footer?: ReactNode;
  /** Mientras es true no se puede cerrar (p. ej. guardando). */
  busy?: boolean;
  size?: 'md' | 'lg';
}

/**
 * Modal reutilizable: hoja inferior en móvil, diálogo centrado desde `sm`.
 * Reemplaza los modales copiados en Pagos, Gastos y el aviso de pago.
 * Escape y click en el fondo cierran; el scroll de la página queda bloqueado.
 */
const BottomSheet = ({ open, onClose, title, description, children, footer, busy = false, size = 'lg' }: BottomSheetProps) => {
  const { strings } = useLanguage();

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-end sm:items-center justify-center sm:p-4"
      onClick={busy ? undefined : onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-white w-full ${size === 'md' ? 'sm:max-w-md' : 'sm:max-w-lg'} rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] animate-slide-up`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-start gap-3 px-6 pt-6 pb-3 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {description && <p className="text-sm text-slate-500 mt-1">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={strings.common.cancel}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-2">{children}</div>

        {footer && <div className="px-6 pt-3 pb-6 flex-shrink-0">{footer}</div>}
      </div>
    </div>
  );
};

export default BottomSheet;
