import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import BottomSheet from '../../components/ui/BottomSheet';

export interface NewExpense {
  name: string;
  amount: number;
  frequency: 'monthly' | 'one-time';
}

const inputClass =
  'w-full p-3 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-lof-500';

interface ExpenseFormSheetProps {
  onClose: () => void;
  /** Resuelve al terminar de guardar; la página decide si cierra la hoja (no la cierra si falló). */
  onSubmit: (expense: NewExpense) => Promise<void>;
}

/** Alta de un gasto compartido. Se monta solo mientras está abierto, así su estado siempre parte limpio. */
const ExpenseFormSheet = ({ onClose, onSubmit }: ExpenseFormSheetProps) => {
  const { strings } = useLanguage();
  const e = strings.expenses;
  const [form, setForm] = useState<NewExpense>({ name: '', amount: 0, frequency: 'monthly' });
  const [saving, setSaving] = useState(false);

  const canSave = form.name.trim() !== '' && form.amount > 0 && !saving;

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSubmit({ ...form, name: form.name.trim() });
    } finally {
      setSaving(false);
    }
  };

  const options: { value: NewExpense['frequency']; title: string; hint: string }[] = [
    { value: 'monthly', title: e.frequencies.monthly, hint: e.frequencyHints.monthly },
    { value: 'one-time', title: e.frequencies.oneTime, hint: e.frequencyHints.oneTime },
  ];

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={saving}
      size="md"
      title={e.newExpenseTitle}
      footer={
        <button
          type="button"
          onClick={submit}
          disabled={!canSave}
          className="w-full flex items-center justify-center gap-2 py-3 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold transition-all disabled:opacity-50"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {e.createExpenseBtn}
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">{strings.common.name}</label>
          <input
            type="text"
            placeholder={e.expenseNamePlaceholder}
            value={form.name}
            onChange={ev => setForm({ ...form, name: ev.target.value })}
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">{strings.common.amount} ($)</label>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="0"
            value={form.amount || ''}
            onChange={ev => setForm({ ...form, amount: Number(ev.target.value) })}
            className={inputClass}
          />
        </div>

        <div>
          <p className="block text-sm font-medium text-slate-700 mb-2">{strings.common.frequency}</p>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={strings.common.frequency}>
            {options.map(option => {
              const active = form.frequency === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setForm({ ...form, frequency: option.value })}
                  className={`p-3 rounded-xl border text-left transition-all ${active
                    ? 'bg-lof-50 border-lof-500 ring-1 ring-lof-500'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                >
                  <span className="block text-sm font-bold text-slate-900">{option.title}</span>
                  <span className="block text-xs text-slate-500">{option.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
};

export default ExpenseFormSheet;
