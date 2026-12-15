import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Paperclip, Check, X, Users, CheckCircle2, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../../context/LanguageContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import {
  getPropertyStatements,
  syncMonthlyExpensesToPayments,
  markPaymentAsPaid,
  clearPaymentReport,
  getPaymentProofUrl,
} from '../../services/paymentsService';
import { getAllUsers, type UserData } from '../../services/userService';
import { currentPeriod, formatCLP, formatIsoDate, formatShortDate, todayIso } from '../../lib/format';
import MonthSwitcher from '../../components/ui/MonthSwitcher';
import type { PaymentRecord } from '../../types';
import Avatar from '../../components/ui/Avatar';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import { STATE_PRIORITY, statementState, type StatementState } from './statement';
import StatementBadge from './StatementBadge';

type PendingAction = { kind: 'confirm' | 'reject'; payment: PaymentRecord };

/** Orden de los grupos (y de los tramos de la barra): lo que pide acción del admin primero. */
const GROUP_ORDER: StatementState[] = ['reported', 'overdue', 'pending', 'paid'];
const OPEN_STATES: StatementState[] = ['reported', 'overdue', 'pending'];

// Celeste = en revisión · rojo = vencido · ámbar = pendiente · verde = pagado (igual que StatementBadge).
const STYLE: Record<StatementState, { dot: string; bar: string; card: string; amount: string }> = {
  reported: { dot: 'bg-lof-500', bar: 'bg-lof-500', card: 'bg-lof-50 border-lof-200', amount: 'text-lof-700' },
  overdue: { dot: 'bg-danger-500', bar: 'bg-danger-500', card: 'bg-white border-danger-200', amount: 'text-danger-700' },
  pending: { dot: 'bg-warning-400', bar: 'bg-warning-400', card: 'bg-white border-slate-200', amount: 'text-slate-900' },
  paid: { dot: 'bg-success-500', bar: 'bg-success-500', card: 'bg-slate-50 border-slate-100', amount: 'text-slate-500' },
};

/**
 * Cobranza (solo admins): el estado de cobro de TODOS los miembros en un mes.
 * Lo que pide acción del admin ("por confirmar") aparece primero.
 */
const Collections = () => {
  const { propertyId } = useParams();
  const { strings, language } = useLanguage();
  const a = strings.account;

  const [period, setPeriod] = useState(currentPeriod);
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<PendingAction | null>(null);
  const [acting, setActing] = useState(false);
  const [showPaid, setShowPaid] = useState(false);

  const { data: loaded, loading, reload } = useAsyncData<PaymentRecord[]>(
    () => (propertyId ? getPropertyStatements(propertyId, period) : Promise.resolve([])),
    [propertyId, period]
  );
  // Mientras llega otro mes (o se recarga) mostramos el esqueleto, no los datos del mes anterior.
  const rows = loading ? undefined : loaded;

  const { data: users } = useAsyncData<UserData[]>(getAllUsers, []);

  const userByEmail = useMemo(() => {
    const map = new Map<string, UserData>();
    (users ?? []).forEach(u => u.email && map.set(u.email.toLowerCase(), u));
    return map;
  }, [users]);

  const sorted = useMemo(() => {
    if (!rows) return [];
    return [...rows].sort((x, y) => {
      const byState = STATE_PRIORITY[statementState(x)] - STATE_PRIORITY[statementState(y)];
      return byState !== 0 ? byState : (x.memberEmail ?? '').localeCompare(y.memberEmail ?? '');
    });
  }, [rows]);

  // Cuotas por estado, con sus subtotales y el avance de cobro.
  const groups = useMemo(() => {
    const byState: Record<StatementState, PaymentRecord[]> = { reported: [], overdue: [], pending: [], paid: [] };
    for (const row of sorted) byState[statementState(row)].push(row);
    const sum = (list: PaymentRecord[]) => list.reduce((total, r) => total + r.amount, 0);
    const totals: Record<StatementState, number> = {
      reported: sum(byState.reported),
      overdue: sum(byState.overdue),
      pending: sum(byState.pending),
      paid: sum(byState.paid),
    };
    const total = GROUP_ORDER.reduce((t, state) => t + totals[state], 0);
    return { byState, totals, total, percent: total > 0 ? Math.round((totals.paid / total) * 100) : 0 };
  }, [sorted]);

  // Si no queda nada por atender, las pagadas son lo único que hay: van abiertas.
  const hasOpen = OPEN_STATES.some(state => groups.byState[state].length > 0);
  const paidOpen = showPaid || !hasOpen;

  const displayName = (row: PaymentRecord) =>
    userByEmail.get(row.memberEmail ?? '')?.displayName || row.memberEmail || row.title;

  const handleRefresh = async () => {
    if (!propertyId) return;
    const [year, month] = period.split('-').map(Number);
    setRefreshing(true);
    const result = await syncMonthlyExpensesToPayments(propertyId, year, month);
    setRefreshing(false);

    if (!result.success) {
      toast.error(a.refreshError);
      return;
    }
    if (result.created === 0 && result.updated === 0) toast.info(a.refreshedNone);
    else toast.success(a.refreshed(result.created, result.updated));
    reload();
  };

  const handleConfirmAction = async () => {
    if (!action) return;
    setActing(true);
    const { success } =
      action.kind === 'confirm'
        ? await markPaymentAsPaid(action.payment.id, todayIso())
        : await clearPaymentReport(action.payment.id);
    setActing(false);
    setAction(null);

    if (!success) {
      toast.error(a.actionError);
      return;
    }
    toast.success(action.kind === 'confirm' ? a.confirmedToast : a.rejectedToast);
    reload();
  };

  const openProof = async (path: string) => {
    try {
      window.open(await getPaymentProofUrl(path), '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.error('Error opening proof:', error);
      toast.error(a.actionError);
    }
  };

  const sumLabel = (state: StatementState) => formatCLP(groups.totals[state]);

  // Encabezado de grupo: punto de color + nombre + cuántas + subtotal.
  const groupHeader = (state: StatementState, trailing?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3 px-1">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
        <span className={`h-2.5 w-2.5 rounded-full ${STYLE[state].dot}`} />
        {a.groups[state]}
        <span className="font-semibold text-slate-400 tabular-nums">{groups.byState[state].length}</span>
      </h3>
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 tabular-nums">{sumLabel(state)}</span>
        {trailing}
      </div>
    </div>
  );

  // Cuota que pide algo del admin (por confirmar / vencida / pendiente): grande y con color.
  const renderActionRow = (row: PaymentRecord, state: StatementState) => {
    const user = userByEmail.get(row.memberEmail ?? '');
    const name = displayName(row);
    const style = STYLE[state];

    return (
      <li key={row.id} className={`relative overflow-hidden rounded-2xl border shadow-sm p-4 pl-5 ${style.card}`}>
        <span className={`absolute inset-y-0 left-0 w-1.5 ${style.bar}`} aria-hidden />
        <div className="flex items-center gap-3">
          <Avatar src={user?.photoURL} name={name} size="lg" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-slate-900 truncate">{name}</p>
            <p className="text-xs text-slate-500 truncate">
              {state === 'reported' && row.reportedPaidAt?.toDate
                ? a.reportedAt(formatShortDate(row.reportedPaidAt.toDate(), language))
                : row.memberEmail}
            </p>
          </div>
          <div className="text-right flex-shrink-0 space-y-1">
            <p className={`text-xl font-bold tabular-nums ${style.amount}`}>{formatCLP(row.amount)}</p>
            <StatementBadge state={state} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-black/5">
          {row.proofPath && (
            <button
              type="button"
              onClick={() => openProof(row.proofPath as string)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white/70 hover:bg-white border border-slate-200"
            >
              <Paperclip size={14} /> {a.viewProof}
            </button>
          )}
          <div className="flex-1" />
          {state === 'reported' && (
            <button
              type="button"
              onClick={() => setAction({ kind: 'reject', payment: row })}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-danger-600 hover:bg-danger-50"
            >
              <X size={14} /> {a.rejectReport}
            </button>
          )}
          <button
            type="button"
            onClick={() => setAction({ kind: 'confirm', payment: row })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-success-600 hover:bg-success-700"
          >
            <Check size={14} /> {state === 'reported' ? a.confirmPayment : a.status.paid}
          </button>
        </div>
      </li>
    );
  };

  // Cuota ya pagada: fila compacta y apagada, para que no compita con lo pendiente.
  const renderPaidRow = (row: PaymentRecord) => {
    const user = userByEmail.get(row.memberEmail ?? '');
    const name = displayName(row);
    return (
      <li key={row.id} className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
        <Avatar src={user?.photoURL} name={name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-700 truncate">{name}</p>
          {row.paidDate && <p className="text-xs text-slate-400">{a.paidOn(formatIsoDate(row.paidDate, language))}</p>}
        </div>
        <span className="text-sm font-medium text-slate-500 tabular-nums">{formatCLP(row.amount)}</span>
        <CheckCircle2 size={18} className="text-success-500 flex-shrink-0" aria-label={a.status.paid} />
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {/* Selector de mes + actualizar */}
      <MonthSwitcher
        period={period}
        onChange={setPeriod}
        trailing={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-semibold text-sm shadow-sm disabled:opacity-60"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">{refreshing ? a.refreshing : a.refresh}</span>
          </button>
        }
      />

      {/* Resumen: cuánto llevamos cobrado y cómo se reparte lo que falta */}
      {rows === undefined ? (
        <div className="h-32 rounded-2xl bg-slate-200/60 animate-pulse" aria-busy="true" />
      ) : sorted.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{a.collected}</p>
              <p className="mt-1 text-3xl font-bold text-slate-900 tabular-nums">
                {formatCLP(groups.totals.paid)}{' '}
                <span className="text-base font-medium text-slate-400">{a.collectedOf(formatCLP(groups.total))}</span>
              </p>
            </div>
            <p className="text-3xl font-bold text-success-600 tabular-nums">{groups.percent}%</p>
          </div>

          <div
            className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={groups.percent}
          >
            {GROUP_ORDER.map(state =>
              groups.totals[state] > 0 ? (
                <div
                  key={state}
                  className={`${STYLE[state].bar} first:rounded-l-full last:rounded-r-full`}
                  style={{ width: `${(groups.totals[state] / groups.total) * 100}%` }}
                />
              ) : null
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {GROUP_ORDER.map(state =>
              groups.byState[state].length > 0 ? (
                <span key={state} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <span className={`h-2 w-2 rounded-full ${STYLE[state].dot}`} />
                  <span className="font-bold tabular-nums">{groups.byState[state].length}</span> {a.groups[state]}
                </span>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Lista agrupada por estado: lo que pide acción primero */}
      {rows === undefined ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-2xl bg-slate-200/60 animate-pulse" />)}
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300">
          <Users className="mx-auto mb-3 text-slate-300" size={40} />
          <p className="font-semibold text-slate-700">{a.collectionsEmpty}</p>
          <p className="text-sm text-slate-500 mt-1">{a.collectionsEmptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {OPEN_STATES.map(state =>
            groups.byState[state].length > 0 ? (
              <section key={state} className="space-y-2">
                {groupHeader(state)}
                <ul className="space-y-3">{groups.byState[state].map(row => renderActionRow(row, state))}</ul>
              </section>
            ) : null
          )}

          {groups.byState.paid.length > 0 && (
            <section className="space-y-2">
              {hasOpen ? (
                <button
                  type="button"
                  onClick={() => setShowPaid(v => !v)}
                  aria-expanded={paidOpen}
                  className="w-full text-left rounded-lg hover:bg-slate-100/70"
                >
                  {groupHeader('paid', (
                    <ChevronDown size={16} className={`text-slate-400 transition-transform ${paidOpen ? 'rotate-180' : ''}`} />
                  ))}
                </button>
              ) : (
                groupHeader('paid')
              )}
              {paidOpen && (
                <ul className="grid gap-2 sm:grid-cols-2">{groups.byState.paid.map(renderPaidRow)}</ul>
              )}
            </section>
          )}
        </div>
      )}

      <ConfirmationModal
        isOpen={!!action}
        isLoading={acting}
        type={action?.kind === 'reject' ? 'danger' : 'info'}
        title={action?.kind === 'reject' ? a.rejectTitle : a.confirmTitle}
        description={
          action
            ? action.kind === 'reject'
              ? a.rejectDesc
              : a.confirmDesc(displayName(action.payment), formatCLP(action.payment.amount))
            : ''
        }
        confirmLabel={action?.kind === 'reject' ? a.rejectReport : a.confirmPayment}
        cancelLabel={strings.common.cancel}
        onClose={() => !acting && setAction(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};

export default Collections;
