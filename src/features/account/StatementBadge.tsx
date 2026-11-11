import { useLanguage } from '../../context/LanguageContext';
import type { StatementState } from './statement';

// Semántica de color (ver tailwind.config.js):
// verde = pagado · celeste = informativo/en revisión · ámbar = pendiente · rojo = vencido
const STYLES: Record<StatementState, string> = {
  paid: 'bg-success-100 text-success-700 border-success-200',
  reported: 'bg-lof-100 text-lof-700 border-lof-500/30',
  pending: 'bg-warning-100 text-warning-700 border-warning-200',
  overdue: 'bg-danger-100 text-danger-700 border-danger-200',
};

const StatementBadge = ({ state }: { state: StatementState }) => {
  const { strings } = useLanguage();

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STYLES[state]}`}>
      {strings.account.status[state]}
    </span>
  );
};

export default StatementBadge;
