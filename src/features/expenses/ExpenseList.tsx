import { DollarSign, Receipt, Trash2, RefreshCw, Zap } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCLP } from '../../lib/format';
import type { SharedExpense } from '../../services/expensesService';

interface ExpenseListProps {
  expenses: SharedExpense[];
  total: number;
  /** Solo los admins pueden eliminar gastos. */
  canDelete: boolean;
  onDelete: (id: string) => void;
}

/** Lista de gastos comunes del mes. La ven todos los miembros (transparencia sobre el origen de la cuota). */
const ExpenseList = ({ expenses, total, canDelete, onDelete }: ExpenseListProps) => {
  const { strings } = useLanguage();
  const e = strings.expenses;

  const frequencyLabel: Record<SharedExpense['frequency'], string> = {
    monthly: e.frequencies.monthly,
    quarterly: e.frequencies.quarterly,
    yearly: e.frequencies.yearly,
    'one-time': e.frequencies.oneTime,
  };

  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
      <div className="flex justify-between items-center gap-3 mb-6">
        <h2 className="font-bold text-xl text-slate-800 flex items-center gap-2">
          <Receipt size={22} className="text-lof-600" />
          {e.expenseListTitle}
        </h2>
        <div className="text-sm font-bold text-lof-700 bg-lof-50 px-4 py-2 rounded-full tabular-nums">
          {formatCLP(total)}
        </div>
      </div>

      {expenses.length === 0 ? (
        <div className="text-center py-16 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <Receipt className="mx-auto mb-3 opacity-50" size={40} />
          <p className="font-medium">{e.noExpenses}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {expenses.map(expense => (
            <li key={expense.id} className="p-4 bg-white rounded-xl border border-slate-100 hover:border-lof-100 hover:shadow-md transition-all">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-lof-50 flex items-center justify-center text-lof-600 flex-shrink-0">
                  <DollarSign size={22} strokeWidth={2.5} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <h4 className="font-bold text-slate-900 leading-tight break-words">{expense.name}</h4>

                    {/* Siempre visible (antes solo con hover: invisible en táctil y teclado) */}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(expense.id)}
                        title={e.deleteExpenseHint}
                        aria-label={e.deleteExpenseHint}
                        className="p-2 -mr-2 -mt-1 text-slate-400 hover:text-danger-600 hover:bg-danger-50 rounded-lg transition-colors flex-shrink-0"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 mt-2">
                    <span className="flex items-center gap-1.5 text-xs text-slate-500 uppercase font-semibold tracking-wide">
                      {expense.frequency === 'one-time' ? <Zap size={12} /> : <RefreshCw size={12} />}
                      {frequencyLabel[expense.frequency]}
                    </span>
                    <span className="font-bold text-xl text-slate-900 whitespace-nowrap tabular-nums">
                      {formatCLP(expense.amount)}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default ExpenseList;
