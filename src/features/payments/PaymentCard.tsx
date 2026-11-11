import { CheckCircle2, Pencil, Trash2, Tag, Calendar, MessageSquare, Clock, Hourglass } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { daysFromToday, formatCLP, formatIsoDate, parseIsoDate } from '../../lib/format';
import type { PaymentRecord, PaymentStatus } from '../../types';
import { TYPE_VISUAL } from './paymentTypes';

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-success-100 text-success-700 border-success-200',
  pending: 'bg-warning-100 text-warning-700 border-warning-200',
  overdue: 'bg-danger-100 text-danger-700 border-danger-200',
};

interface PaymentCardProps {
  payment: PaymentRecord;
  /** Vencido de un mes anterior que se muestra aunque el filtro sea otro mes. */
  carriedOver?: boolean;
  onMarkPaid: (id: string) => void;
  onEdit: (payment: PaymentRecord) => void;
  onDelete: (id: string) => void;
}

const PaymentCard = ({ payment: p, carriedOver = false, onMarkPaid, onEdit, onDelete }: PaymentCardProps) => {
  const { strings, language } = useLanguage();
  const s = strings.payments;
  const visual = TYPE_VISUAL[p.type];

  const statusLabel: Record<PaymentStatus, string> = {
    paid: s.statusPaid,
    pending: s.statusPending,
    overdue: s.statusOverdue,
  };

  // Aviso de "vence pronto" (0–3 días). Antes: función definida DENTRO del componente de página.
  const daysLeft = p.dueDate ? daysFromToday(parseIsoDate(p.dueDate)) : null;
  const dueSoon = p.status !== 'paid' && daysLeft !== null && daysLeft >= 0 && daysLeft <= 3;

  // Cuota mensual de un miembro que ya avisó su pago y espera confirmación del admin.
  const awaitingConfirmation = !!p.reportedPaidAt && !p.paidDate;

  const iconButton = 'p-2 rounded-lg transition-colors';

  return (
    <div className={`bg-white border rounded-2xl p-4 hover:shadow-md transition-all ${p.status === 'overdue' ? 'border-danger-200 bg-danger-50/30' : 'border-slate-200'}`}>
      <div className="flex items-start gap-4">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border ${visual.chip}`}>
          {visual.icon}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="font-bold text-slate-900 leading-tight">{p.title}</h3>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_STYLES[p.status]}`}>
              {statusLabel[p.status]}
            </span>
            {awaitingConfirmation && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-lof-100 text-lof-700 border-lof-500/30">
                <Hourglass size={11} /> {strings.account.status.reported}
              </span>
            )}
            {dueSoon && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-warning-100 text-warning-700 border border-warning-200">
                <Clock size={11} /> {s.reminderSoon} ({daysLeft}d)
              </span>
            )}
            {carriedOver && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                {s.carriedOver}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className={`font-semibold ${visual.text}`}>{s.types[p.type]}</span>
            {p.category && (
              <span className="flex items-center gap-1"><Tag size={12} /> {p.category}</span>
            )}
            {p.dueDate && (
              <span className="flex items-center gap-1"><Calendar size={12} /> {s.dueDate}: {formatIsoDate(p.dueDate, language)}</span>
            )}
            {p.paidDate && (
              <span className="flex items-center gap-1 text-success-600"><CheckCircle2 size={12} /> {s.paidOn}: {formatIsoDate(p.paidDate, language)}</span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span className={`text-lg font-bold tabular-nums ${p.type === 'incoming' ? 'text-success-600' : 'text-slate-800'}`}>
            {p.type === 'incoming' ? '+' : '−'}{formatCLP(p.amount)}
          </span>

          {/* Siempre visibles: antes solo aparecían al pasar el mouse (invisibles en táctil y teclado). */}
          <div className="flex items-center">
            {p.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onMarkPaid(p.id)}
                title={s.markAsPaid}
                aria-label={s.markAsPaid}
                className={`${iconButton} text-success-500 hover:bg-success-50 hover:text-success-700`}
              >
                <CheckCircle2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(p)}
              title={s.editPayment}
              aria-label={s.editPayment}
              className={`${iconButton} text-slate-400 hover:bg-slate-100 hover:text-slate-700`}
            >
              <Pencil size={18} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(p.id)}
              title={strings.common.delete}
              aria-label={strings.common.delete}
              className={`${iconButton} text-slate-400 hover:bg-danger-50 hover:text-danger-600`}
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      </div>

      {p.description && (
        <div className="mt-3 p-3 bg-slate-50 rounded-xl text-sm text-slate-600 border border-slate-100 whitespace-pre-wrap">
          {p.description}
        </div>
      )}

      {p.notes && (
        <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500 italic flex items-start gap-1.5">
          <MessageSquare size={12} className="mt-0.5 flex-shrink-0" /> {p.notes}
        </div>
      )}
    </div>
  );
};

export default PaymentCard;
