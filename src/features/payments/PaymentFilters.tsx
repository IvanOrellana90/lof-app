import { ChevronDown, Filter, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { PaymentStatus, PaymentType } from '../../types';
import { PAYMENT_TYPES } from './paymentTypes';

export type StatusFilter = PaymentStatus | 'all';
export type TypeFilter = PaymentType | 'all';

const STATUS_FILTERS: StatusFilter[] = ['all', 'pending', 'overdue', 'paid'];

interface PaymentFiltersProps {
  month: string;
  status: StatusFilter;
  type: TypeFilter;
  onMonthChange: (month: string) => void;
  onStatusChange: (status: StatusFilter) => void;
  onTypeChange: (type: TypeFilter) => void;
}

const PaymentFilters = ({ month, status, type, onMonthChange, onStatusChange, onTypeChange }: PaymentFiltersProps) => {
  const { strings } = useLanguage();
  const s = strings.payments;

  const statusLabel: Record<StatusFilter, string> = {
    all: s.filterAll,
    pending: s.filterPending,
    overdue: s.filterOverdue,
    paid: s.filterPaid,
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">

        <div className="flex items-center gap-2">
          <Filter size={16} className="text-slate-400 flex-shrink-0" aria-hidden />
          <div className="relative flex items-center">
            <input
              type="month"
              aria-label={s.monthLabel}
              value={month}
              onChange={e => onMonthChange(e.target.value)}
              className={`border rounded-lg pl-3 pr-8 py-1.5 text-sm font-medium outline-none focus:ring-2 focus:ring-lof-500 transition-colors ${month ? 'bg-lof-50 text-lof-700 border-lof-100' : 'text-slate-700 bg-white border-slate-200'}`}
            />
            {month && (
              <button
                type="button"
                onClick={() => onMonthChange('')}
                title={s.allMonths}
                aria-label={s.allMonths}
                className="absolute right-1.5 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-2 flex-wrap" role="group">
          {STATUS_FILTERS.map(st => (
            <button
              key={st}
              type="button"
              aria-pressed={status === st}
              onClick={() => onStatusChange(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${status === st
                ? 'bg-lof-600 text-white border-lof-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
            >
              {statusLabel[st]}
            </button>
          ))}
        </div>

        <div className="relative sm:ml-auto">
          <select
            aria-label={s.form.type}
            value={type}
            onChange={e => onTypeChange(e.target.value as TypeFilter)}
            className="appearance-none pl-3 pr-8 py-1.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-lof-500 bg-white"
          >
            <option value="all">{s.filterAll}</option>
            {PAYMENT_TYPES.map(t => (
              <option key={t} value={t}>{s.types[t]}</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      </div>
    </div>
  );
};

export default PaymentFilters;
