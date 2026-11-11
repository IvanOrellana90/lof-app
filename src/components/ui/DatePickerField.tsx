import { useState, type CSSProperties } from 'react';
import { DayPicker } from 'react-day-picker';
import { es, enUS } from 'date-fns/locale';
import { format } from 'date-fns';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { parseIsoDate } from '../../lib/format';

interface DatePickerFieldProps {
  label: string;
  /** Fecha ISO "YYYY-MM-DD" o vacío. */
  value: string;
  onChange: (iso: string) => void;
  /** Permite borrar la fecha (campos opcionales). */
  clearable?: boolean;
  placeholder?: string;
}

// El acento por defecto de react-day-picker no es el de la marca.
const ACCENT = { '--rdp-accent-color': '#0ea5e9' } as CSSProperties;

/**
 * Campo de fecha con calendario emergente. Reemplaza las tres copias del mismo bloque
 * (≈45 líneas cada una) que había en Pagos. El valor es siempre una fecha ISO LOCAL.
 */
const DatePickerField = ({ label, value, onChange, clearable = false, placeholder = 'DD/MM/YYYY' }: DatePickerFieldProps) => {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const selected = value ? parseIsoDate(value) : undefined;

  return (
    <div className="relative">
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">{label}</label>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm flex items-center justify-between hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-lof-500 transition-colors"
        >
          <span className={selected ? 'text-slate-900' : 'text-slate-400'}>
            {selected ? format(selected, 'dd/MM/yyyy') : placeholder}
          </span>
          <CalendarIcon size={16} className="text-slate-400" />
        </button>

        {clearable && selected && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="×"
            className="absolute right-10 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute z-50 top-full left-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 p-3" style={ACCENT}>
            <DayPicker
              mode="single"
              selected={selected}
              onSelect={date => {
                if (date) {
                  onChange(format(date, 'yyyy-MM-dd'));
                  setOpen(false);
                }
              }}
              locale={language === 'es' ? es : enUS}
              className="!m-0"
              modifiersClassNames={{
                selected: 'bg-lof-600 text-white hover:bg-lof-700',
                today: 'text-lof-600 font-bold',
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default DatePickerField;
