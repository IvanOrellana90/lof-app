import { useRef, useState, type ChangeEvent } from 'react';
import { Paperclip, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { reportPaymentMade, uploadPaymentProof } from '../../services/paymentsService';
import { formatCLP } from '../../lib/format';
import type { PaymentRecord } from '../../types';
import BottomSheet from '../../components/ui/BottomSheet';

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

interface ReportPaymentSheetProps {
  statement: PaymentRecord;
  onClose: () => void;
  onReported: () => void;
}

/** Hoja para "Ya pagué": comprobante opcional y aviso al admin. */
const ReportPaymentSheet = ({ statement, onClose, onReported }: ReportPaymentSheetProps) => {
  const { user } = useAuth();
  const { strings } = useLanguage();
  const a = strings.account;
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = ''; // permite volver a elegir el mismo archivo
    if (!picked) return;

    if (!picked.type.startsWith('image/') && picked.type !== 'application/pdf') {
      toast.error(a.proofInvalid);
      return;
    }
    if (picked.size > MAX_PROOF_BYTES) {
      toast.error(a.proofTooBig);
      return;
    }
    setFile(picked);
  };

  const handleSend = async () => {
    if (!user) return;
    setSending(true);

    try {
      const proofPath = file
        ? await uploadPaymentProof(statement.propertyId, user.uid, statement.id, file)
        : undefined;

      const { success } = await reportPaymentMade(
        statement,
        { uid: user.uid, name: user.displayName || user.email || 'Usuario' },
        proofPath
      );

      if (!success) throw new Error('report failed');

      toast.success(a.reportSent);
      onReported();
    } catch (error) {
      console.error('Error reporting payment:', error);
      toast.error(a.reportError);
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={sending}
      size="md"
      title={a.reportTitle}
      description={a.reportDesc}
      footer={
        <button
          type="button"
          onClick={handleSend}
          disabled={sending}
          className="w-full flex items-center justify-center gap-2 bg-lof-600 hover:bg-lof-700 disabled:opacity-60 text-white py-3 rounded-xl font-bold transition-colors shadow-lg shadow-lof-500/20"
        >
          {sending && <Loader2 size={18} className="animate-spin" />}
          {sending ? a.sending : a.sendReport}
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3">
          <span className="text-sm font-medium text-slate-600">{a.total}</span>
          <span className="text-xl font-bold text-slate-900">{formatCLP(statement.amount)}</span>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-700 mb-2">{a.attachProof}</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={handleFile}
          />
          {file ? (
            <div className="flex items-center justify-between gap-2 border border-slate-200 rounded-xl px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-slate-700 min-w-0">
                <Paperclip size={16} className="text-slate-400 flex-shrink-0" />
                <span className="truncate">{file.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setFile(null)}
                disabled={sending}
                aria-label={strings.common.delete}
                className="p-1 text-slate-400 hover:text-danger-600"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-lof-500 hover:text-lof-600 text-slate-500 rounded-xl px-4 py-4 text-sm font-medium transition-colors"
            >
              <Paperclip size={16} /> {a.attachProof}
            </button>
          )}
          <p className="text-xs text-slate-400 mt-1.5">{a.attachHint}</p>
        </div>
      </div>
    </BottomSheet>
  );
};

export default ReportPaymentSheet;
