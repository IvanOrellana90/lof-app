import { useCallback, useState, type ReactNode } from 'react';
import ConfirmationModal, { type ConfirmationType } from '../components/ui/ConfirmationModal';
import { useLanguage } from '../context/LanguageContext';

export interface ConfirmRequest {
  title: string;
  description: string;
  type?: ConfirmationType;
  confirmLabel?: string;
  /** Puede ser async: el modal muestra "cargando" hasta que termine y entonces se cierra. */
  onConfirm: () => void | Promise<void>;
}

/**
 * Reemplaza el bloque de ~25 líneas de estado `confirmModal` que estaba copiado en cada
 * pantalla. Uso:
 *
 *   const { ask, modal } = useConfirmation();
 *   ask({ title, description, type: 'danger', onConfirm: async () => { ... } });
 *   return <>...{modal}</>;
 */
export const useConfirmation = (): { ask: (request: ConfirmRequest) => void; modal: ReactNode } => {
  const { strings } = useLanguage();
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = useCallback((next: ConfirmRequest) => setRequest(next), []);

  const handleConfirm = async () => {
    if (!request) return;
    setBusy(true);
    try {
      await request.onConfirm();
    } finally {
      setBusy(false);
      setRequest(null);
    }
  };

  const modal = (
    <ConfirmationModal
      isOpen={!!request}
      isLoading={busy}
      title={request?.title ?? ''}
      description={request?.description ?? ''}
      type={request?.type ?? 'warning'}
      confirmLabel={request?.confirmLabel}
      cancelLabel={strings.common.cancel}
      onClose={() => { if (!busy) setRequest(null); }}
      onConfirm={handleConfirm}
    />
  );

  return { ask, modal };
};
