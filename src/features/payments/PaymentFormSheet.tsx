import { useState } from 'react';
import { format } from 'date-fns';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { todayIso } from '../../lib/format';
import type { CreatePaymentPayload } from '../../services/paymentsService';
import type { PaymentRecord, PaymentType } from '../../types';
import BottomSheet from '../../components/ui/BottomSheet';
import DatePickerField from '../../components/ui/DatePickerField';
import { PAYMENT_TYPES, TYPE_VISUAL } from './paymentTypes';

interface FormState {
  title: string;
  description: string;
  amount: number;
  type: PaymentType;
  category: string;
  dueDate: string;
  paidDate: string;
  notes: string;
  isPaid: boolean;
  createdAtDate: string;
}

const buildForm = (editing: PaymentRecord | null): FormState => {
  if (!editing) {
    return {
      title: '', description: '', amount: 0, type: 'outgoing_unique', category: '',
      dueDate: '', paidDate: '', notes: '', isPaid: false, createdAtDate: todayIso(),
    };
  }
  return {
    title: editing.title,
    description: editing.description || '',
    amount: editing.amount,
    type: editing.type,
    category: editing.category || '',
    dueDate: editing.dueDate || '',
    paidDate: editing.paidDate || '',
    notes: editing.notes || '',
    isPaid: !!editing.paidDate,
    createdAtDate: editing.createdAt?.toDate ? format(editing.createdAt.toDate(), 'yyyy-MM-dd') : todayIso(),
  };
};

const inputClass =
  'w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-lof-500';

interface PaymentFormSheetProps {
  /** null = crear uno nuevo. */
  editing: PaymentRecord | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: CreatePaymentPayload) => void;
}

/**
 * Formulario de crear/editar un pago. Mantiene su propio estado: la página solo recibe el resultado.
 * Se monta SOLO mientras está abierto (con `key` por pago), así el estado siempre parte limpio
 * sin necesidad de un efecto que lo reinicie.
 */
const PaymentFormSheet = ({ editing, saving, onClose, onSubmit }: PaymentFormSheetProps) => {
  const { strings } = useLanguage();
  const s = strings.payments;
  const f = s.form;
  const [form, setForm] = useState<FormState>(() => buildForm(editing));

  const patch = (changes: Partial<FormState>) => setForm(prev => ({ ...prev, ...changes }));
  const canSave = form.title.trim() !== '' && form.amount > 0 && !saving;

  const handleSubmit = () => {
    if (!canSave) return;
    onSubmit({
      title: form.title.trim(),
      description: form.description || undefined,
      amount: form.amount,
      type: form.type,
      category: form.category || undefined,
      dueDate: form.dueDate || undefined,
      paidDate: form.isPaid ? (form.paidDate || todayIso()) : undefined,
      notes: form.notes || undefined,
      createdAtOverride: form.createdAtDate,
    });
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={saving}
      title={editing ? s.editPayment : s.newPayment}
      footer={
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSave}
          className="w-full flex items-center justify-center gap-2 py-3 bg-lof-600 text-white rounded-xl font-bold text-sm hover:bg-lof-700 disabled:opacity-50 transition-colors shadow-md shadow-lof-500/25"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {saving ? f.saving : f.save}
        </button>
      }
    >
      <div className="space-y-5 pb-2">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">{f.title} *</label>
          <input
            type="text"
            placeholder={f.titlePlaceholder}
            value={form.title}
            onChange={e => patch({ title: e.target.value })}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">{f.amount} *</label>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="0"
              value={form.amount || ''}
              onChange={e => patch({ amount: Number(e.target.value) })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">{f.category}</label>
            <input
              type="text"
              placeholder={f.categoryPlaceholder}
              value={form.category}
              onChange={e => patch({ category: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-700 mb-2">{f.type}</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={f.type}>
            {PAYMENT_TYPES.map(t => {
              const active = form.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ type: t })}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium text-left transition-all ${active
                    ? 'bg-lof-50 text-lof-700 border-lof-500 ring-1 ring-lof-500'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                >
                  <span className={`flex-shrink-0 ${active ? 'text-lof-600' : TYPE_VISUAL[t].text}`}>{TYPE_VISUAL[t].icon}</span>
                  <span>{s.types[t]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <DatePickerField
          label={f.dueDate}
          value={form.dueDate}
          onChange={dueDate => patch({ dueDate })}
          clearable
        />

        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
          <button
            type="button"
            role="switch"
            aria-checked={form.isPaid}
            aria-label={f.isPaid}
            onClick={() => patch({ isPaid: !form.isPaid, paidDate: !form.isPaid ? todayIso() : '' })}
            className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${form.isPaid ? 'bg-success-500' : 'bg-slate-300'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${form.isPaid ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
          <span className="text-sm font-medium text-slate-700">{f.isPaid}</span>
        </div>

        {form.isPaid && (
          <DatePickerField label={f.paidDate} value={form.paidDate} onChange={paidDate => patch({ paidDate })} />
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">{f.description}</label>
          <textarea
            placeholder={f.descriptionPlaceholder}
            value={form.description}
            onChange={e => patch({ description: e.target.value })}
            className={`${inputClass} min-h-[80px] resize-y`}
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">{f.notes}</label>
          <textarea
            rows={3}
            placeholder={f.notesPlaceholder}
            value={form.notes}
            onChange={e => patch({ notes: e.target.value })}
            className={`${inputClass} resize-none`}
          />
        </div>

        {/* Poco frecuente: antes ocupaba un lugar fijo del formulario principal. */}
        <details className="group">
          <summary className="cursor-pointer list-none flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700">
            <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
            {f.advanced}
          </summary>
          <div className="mt-3">
            <DatePickerField label={f.createdAt} value={form.createdAtDate} onChange={createdAtDate => patch({ createdAtDate })} />
          </div>
        </details>
      </div>
    </BottomSheet>
  );
};

export default PaymentFormSheet;
