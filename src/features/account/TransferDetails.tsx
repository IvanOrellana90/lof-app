import { Copy, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../../context/LanguageContext';
import { useSettings } from '../../context/SettingsContext';

/**
 * Datos para transferir, pensados para el momento de pagar:
 * un botón copia TODO el bloque (ideal para pegar en la app del banco o en WhatsApp),
 * y cada campo se puede copiar por separado.
 */
const TransferDetails = () => {
  const { strings } = useLanguage();
  const { settings } = useSettings();
  const a = strings.account;
  const bank = settings.bankDetails;

  // Si el admin aún no configuró los datos bancarios, no mostramos una tarjeta vacía.
  if (!bank || !bank.accountNumber) return null;

  const rows: { label: string; value: string; mono?: boolean }[] = [
    { label: strings.common.name, value: bank.accountName },
    { label: 'RUT', value: bank.rut },
    { label: strings.bankCard.bankLabel, value: [bank.bankName, bank.accountType].filter(Boolean).join(' · ') },
    { label: strings.bankCard.accountLabel, value: bank.accountNumber, mono: true },
    { label: strings.common.emailLabel, value: bank.email },
  ].filter(row => !!row.value);

  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      // clipboard puede no estar disponible (http, permisos). No fallar en silencio.
      toast.error(a.actionError);
    }
  };

  const copyAllText = rows.map(row => `${row.label}: ${row.value}`).join('\n');

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5" aria-label={a.howToPay}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Landmark size={18} className="text-lof-600" />
          {a.howToPay}
        </h3>
        <button
          type="button"
          onClick={() => copy(copyAllText, a.copiedAll)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-lof-50 text-lof-700 hover:bg-lof-100 text-xs font-bold transition-colors"
        >
          <Copy size={14} /> {a.copyAll}
        </button>
      </div>

      <dl className="divide-y divide-slate-100">
        {rows.map(row => (
          <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{row.label}</dt>
              <dd className={`text-sm text-slate-800 truncate ${row.mono ? 'font-mono tracking-wider' : 'font-medium'}`}>
                {row.value}
              </dd>
            </div>
            <button
              type="button"
              onClick={() => copy(row.value, strings.bankCard.copiedMsg)}
              aria-label={`${a.copyField} ${row.label}`}
              className="p-2 rounded-lg text-slate-400 hover:text-lof-600 hover:bg-slate-50 transition-colors flex-shrink-0"
            >
              <Copy size={16} />
            </button>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default TransferDetails;
