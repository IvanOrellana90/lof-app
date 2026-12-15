import { Receipt, Trash2, RefreshCw, Zap } from 'lucide-react';
import { formatCLP } from '../../lib/format';
import type { SharedExpense } from '../../services/expensesService';

interface ExpenseListProps {
  title: string;
  hint: string;
  emptyText: string;
  /** Fijo = se repite cada mes; imprevisto = una sola vez. Cambia el ícono. */
  variant: 'fixed' | 'unexpected';
  expenses: SharedExpense[];
  total: number;
  /** Solo los admins pueden eliminar gastos. */
  canDelete: boolean;
  deleteLabel: string;
  onDelete: (id: string) => void;
}

/**
 * Una lista de gastos comunes del mes (fijos o imprevistos). La ven todos los miembros:
 * es la transparencia sobre el origen de la cuota.
 */
const ExpenseList = ({ title, hint, emptyText, variant, expenses, total, canDelete, deleteLabel, onDelete }: ExpenseListProps) => {
  const Icon = variant === 'fixed' ? RefreshCw : Zap;

  return (
    <section className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200">
      <div className="flex justify-between items-start gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="font-bold text-lg text-slate-900 flex items-center gap-2">
            <Icon size={18} className={variant === 'fixed' ? 'text-lof-600' : 'text-ember-500'} />
            {title}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{hint}</p>
        </div>
        <span className="figure text-xl text-slate-900 whitespace-nowrap">{formatCLP(total)}</span>
      </div>

      {expenses.length === 0 ? (
        <div className="text-center py-10 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <Receipt className="mx-auto mb-2 opacity-50" size={32} />
          <p className="text-sm font-medium">{emptyText}</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {expenses.map(expense => (
            <li key={expense.id} className="flex items-center justify-between gap-3 py-3">
              <span className="font-medium text-slate-800 break-words min-w-0">{expense.name}</span>
              <div className="flex items-center gap-1 flex-shrink-0">
                <span className="font-semibold text-slate-900 tabular-nums">{formatCLP(expense.amount)}</span>
                {/* Siempre visible (antes solo con hover: invisible en táctil y teclado) */}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(expense.id)}
                    title={deleteLabel}
                    aria-label={`${deleteLabel}: ${expense.name}`}
                    className="p-2.5 -mr-2 text-slate-400 hover:text-danger-600 hover:bg-danger-50 rounded-lg transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default ExpenseList;
