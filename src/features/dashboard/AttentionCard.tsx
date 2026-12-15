import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, ChevronRight } from 'lucide-react';
import type { Booking } from '../../services/bookingService';
import type { PaymentRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { currentPeriod, formatCLP, formatIsoDate, formatShortDate } from '../../lib/format';
import { statementState } from '../account/statement';
import { canCloseStay } from '../bookings/stay';
import StayFeedbackSheet from '../bookings/StayFeedbackSheet';

interface AttentionCardProps {
  bookings: Booking[];
  isAdmin: boolean;
  /** Cuotas del propio usuario en esta propiedad. */
  myStatements: PaymentRecord[];
  /** Admin: cuántas cuotas del mes tienen un aviso de pago por confirmar. */
  paymentsToConfirm: number;
  /** Se llama cuando una reserva cambia (p. ej. se cerró la estadía) para recargar la lista. */
  onBookingUpdated: () => void;
}

type Row = { key: string; text: string; action: string; to?: string; onClick?: () => void; urgent?: boolean };

/**
 * "Pendiente de tu atención": lo accionable, no lo informativo.
 * - Todos: su cuota del mes, y cuotas vencidas.
 * - Admin: solicitudes de reserva y pagos por confirmar.
 * - Miembro: sus reservas esperando aprobación.
 * Si no hay nada pendiente, no ocupa espacio.
 */
const AttentionCard = ({ bookings, isAdmin, myStatements, paymentsToConfirm, onBookingUpdated }: AttentionCardProps) => {
  const { user } = useAuth();
  const { strings, language } = useLanguage();
  const h = strings.home;
  const [closing, setClosing] = useState<Booking | null>(null);

  const rows: Row[] = [];

  // ── Dinero (lo más importante para quien debe) ──
  const period = currentPeriod();
  const overdue = myStatements.filter(s => statementState(s) === 'overdue');
  const currentDue = myStatements.find(s => s.period === period && statementState(s) === 'pending');

  if (overdue.length > 0) {
    rows.push({
      key: 'overdue',
      text: h.myOverdue(formatCLP(overdue.reduce((sum, s) => sum + s.amount, 0))),
      action: h.viewAccount,
      to: 'account',
      urgent: true,
    });
  }
  if (currentDue) {
    rows.push({
      key: 'due',
      text: currentDue.dueDate
        ? h.myDue(formatCLP(currentDue.amount), formatIsoDate(currentDue.dueDate, language))
        : h.myDueNoDate(formatCLP(currentDue.amount)),
      action: h.viewAccount,
      to: 'account',
    });
  }

  // ── Tareas de admin ──
  const pending = bookings.filter(b => b.status === 'pending');

  if (isAdmin && paymentsToConfirm > 0) {
    rows.push({
      key: 'confirm-payments',
      text: h.paymentsToConfirm(paymentsToConfirm),
      action: h.reviewRequests,
      to: 'account?tab=collections',
    });
  }
  const changes = bookings.filter(b => b.pendingChange);
  if (isAdmin && changes.length > 0) {
    rows.push({ key: 'changes', text: h.pendingChanges(changes.length), action: h.reviewRequests, to: 'bookings' });
  }
  if (isAdmin && pending.length > 0) {
    rows.push({ key: 'requests', text: h.pendingRequests(pending.length), action: h.reviewRequests, to: 'bookings' });
  }

  // ── Mis reservas esperando aprobación ──
  // Un admin que pidió su propia reserva ya la ve contada arriba; evitamos duplicar.
  if (!isAdmin) {
    pending
      .filter(b => b.userId === user?.uid)
      .forEach(b =>
        rows.push({
          key: b.id,
          text: h.myPendingBooking(`${formatShortDate(b.startDate, language)} – ${formatShortDate(b.endDate, language)}`),
          action: h.viewBooking,
          to: 'bookings',
        })
      );
  }

  // ── Mis cambios en revisión ──
  changes
    .filter(b => b.userId === user?.uid && !isAdmin)
    .forEach(b =>
      rows.push({
        key: `change-${b.id}`,
        text: h.myPendingChange(`${formatShortDate(b.startDate, language)} – ${formatShortDate(b.endDate, language)}`),
        action: h.viewBooking,
        to: 'bookings',
      })
    );

  // ── Estadías terminadas que falta cerrar (para todos, incluido admin) ──
  bookings
    .filter(b => canCloseStay(b, user?.uid))
    .forEach(b =>
      rows.push({
        key: `close-${b.id}`,
        text: strings.stay.attention(`${formatShortDate(b.startDate, language)} – ${formatShortDate(b.endDate, language)}`),
        action: strings.stay.cta,
        onClick: () => setClosing(b),
      })
    );

  if (rows.length === 0 && !closing) return null;

  return (
    <section className="bg-warning-50 border border-warning-200 rounded-2xl p-5" aria-label={h.attentionTitle}>
      <h3 className="font-bold text-warning-900 flex items-center gap-2 mb-3">
        <BellRing size={18} className="text-warning-600" />
        {h.attentionTitle}
      </h3>
      <ul className="space-y-2">
        {rows.map(row => {
          const rowClass = `w-full text-left flex items-center justify-between gap-3 bg-white/70 hover:bg-white border rounded-xl px-4 py-3 transition-colors group ${row.urgent ? 'border-danger-200' : 'border-warning-100'}`;
          const content = (
            <>
              <span className={`text-sm font-medium ${row.urgent ? 'text-danger-700' : 'text-slate-800'}`}>{row.text}</span>
              <span className={`flex items-center gap-1 text-xs font-bold flex-shrink-0 ${row.urgent ? 'text-danger-700' : 'text-warning-700'}`}>
                {row.action}
                <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </>
          );
          return (
            <li key={row.key}>
              {row.to ? (
                <Link to={row.to} className={rowClass}>{content}</Link>
              ) : (
                <button type="button" onClick={row.onClick} className={rowClass}>{content}</button>
              )}
            </li>
          );
        })}
      </ul>

      {closing && (
        <StayFeedbackSheet
          key={closing.id}
          booking={closing}
          onClose={() => setClosing(null)}
          onSaved={() => {
            setClosing(null);
            onBookingUpdated();
          }}
        />
      )}
    </section>
  );
};

export default AttentionCard;
