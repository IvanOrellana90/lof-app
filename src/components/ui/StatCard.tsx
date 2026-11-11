import type { ReactNode } from 'react';

export type StatTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

// Mapas ESTÁTICOS: Tailwind solo genera clases que aparecen completas en el código.
const TONES: Record<StatTone, { chip: string; value: string }> = {
  success: { chip: 'bg-success-50 text-success-600', value: 'text-success-700' },
  warning: { chip: 'bg-warning-50 text-warning-600', value: 'text-warning-700' },
  danger: { chip: 'bg-danger-50 text-danger-600', value: 'text-danger-700' },
  info: { chip: 'bg-lof-50 text-lof-600', value: 'text-lof-700' },
  neutral: { chip: 'bg-slate-100 text-slate-500', value: 'text-slate-900' },
};

interface StatCardProps {
  label: string;
  value: string;
  tone?: StatTone;
  icon?: ReactNode;
  hint?: string;
}

/**
 * Tarjeta de cifra clave. Fondo blanco y un solo color con significado (ver tailwind.config.js):
 * reemplaza las tarjetas con degradés distintos por pantalla, donde el color no significaba nada.
 */
const StatCard = ({ label, value, tone = 'neutral', icon, hint }: StatCardProps) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
    <div className="flex items-start justify-between gap-3">
      <span className="text-sm font-semibold text-slate-500">{label}</span>
      {icon && <span className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${TONES[tone].chip}`}>{icon}</span>}
    </div>
    <p className={`mt-2 text-2xl font-bold tabular-nums ${TONES[tone].value}`}>{value}</p>
    {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
  </div>
);

export default StatCard;
