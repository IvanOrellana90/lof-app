import { Link } from 'react-router-dom';
import { Home, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useSettings } from '../../context/SettingsContext';
import { formatCLP } from '../../lib/format';

/**
 * Valores de arriendo vigentes (por día y otros cargos). Estaban escondidos en la Home;
 * acá están junto a las cuotas porque es de donde sale el cobro. Se editan en Configuración.
 */
const RentalRates = ({ settingsPath, canEdit }: { settingsPath: string; canEdit: boolean }) => {
  const { strings } = useLanguage();
  const { settings } = useSettings();
  const e = strings.expenses;
  const charges = settings.fixedCosts || [];

  const row = (label: string, value: string, optional = false) => (
    <div className="flex items-center justify-between gap-3 py-3">
      <span className="text-slate-600">
        {label}
        {optional && (
          <span className="ml-2 text-xs font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{e.rentalOptional}</span>
        )}
      </span>
      <span className="font-semibold text-slate-900 tabular-nums">{value}</span>
    </div>
  );

  return (
    <section className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="font-bold text-lg text-slate-900 flex items-center gap-2">
          <Home size={18} className="text-lof-600" /> {e.rentalsTitle}
        </h2>
        {canEdit && (
          <Link to={settingsPath} className="flex items-center gap-1 text-sm font-semibold text-lof-600 hover:text-lof-700">
            {e.editInSettings} <ArrowRight size={14} />
          </Link>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {row(e.rentalAdult, formatCLP(settings.prices.adultPerDay))}
        {row(e.rentalChild, formatCLP(settings.prices.childPerDay))}
      </div>
      <p className="text-sm text-slate-500 mt-1">{e.rentalChildFree(settings.limits.childMaxAge)}</p>

      {charges.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-slate-700 mt-5 mb-1">{e.rentalOthers}</h3>
          <div className="divide-y divide-slate-100">
            {charges.map(cost => (
              <div key={cost.id}>{row(cost.name, formatCLP(cost.value), cost.isOptional)}</div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default RentalRates;
