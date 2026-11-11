import type { ReactNode } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { currentPeriod, formatPeriod, shiftPeriod } from '../../lib/format';

interface MonthSwitcherProps {
  /** "YYYY-MM" */
  period: string;
  onChange: (period: string) => void;
  /** Texto pequeño sobre el mes (opcional). */
  caption?: string;
  /** Acciones a la derecha (exportar, actualizar…). */
  trailing?: ReactNode;
}

/** Navegador de mes compartido por Gastos y Cobranza (antes cada uno tenía su propia copia). */
const MonthSwitcher = ({ period, onChange, caption, trailing }: MonthSwitcherProps) => {
  const { strings, language } = useLanguage();
  const isCurrent = period === currentPeriod();

  return (
    <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <Calendar className="text-lof-600 flex-shrink-0" size={24} aria-hidden />
        <div className="min-w-0">
          {caption && <p className="text-sm text-slate-600 font-medium">{caption}</p>}
          <p className="text-lg font-bold text-slate-900 capitalize truncate">{formatPeriod(period, language)}</p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={() => onChange(shiftPeriod(period, -1))}
          title={strings.expenses.prevMonth}
          aria-label={strings.expenses.prevMonth}
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ChevronLeft size={20} className="text-slate-600" />
        </button>
        <button
          type="button"
          onClick={() => onChange(currentPeriod())}
          disabled={isCurrent}
          className="px-3 py-2 text-sm font-medium text-lof-600 hover:bg-lof-50 rounded-lg transition-colors disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {strings.common.today}
        </button>
        <button
          type="button"
          onClick={() => onChange(shiftPeriod(period, 1))}
          title={strings.expenses.nextMonth}
          aria-label={strings.expenses.nextMonth}
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ChevronRight size={20} className="text-slate-600" />
        </button>

        {trailing && (
          <>
            <div className="w-px h-6 bg-slate-200 mx-1 hidden sm:block" />
            {trailing}
          </>
        )}
      </div>
    </div>
  );
};

export default MonthSwitcher;
