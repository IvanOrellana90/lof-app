import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Paperclip, Check, X, Users } from 'lucide-react';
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
import { currentPeriod, formatCLP, formatShortDate, todayIso } from '../../lib/format';
import MonthSwitcher from '../../components/ui/MonthSwitcher';
import type { PaymentRecord } from '../../types';
import Avatar from '../../components/ui/Avatar';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import { STATE_PRIORITY, statementState } from './statement';
import StatementBadge from './StatementBadge';

type PendingAction = { kind: 'confirm' | 'reject'; payment: PaymentRecord };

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

  const summary = useMemo(() => {
    let expected = 0;
    let collected = 0;
    let toConfirm = 0;
    for (const row of rows ?? []) {
      const state = statementState(row);
      if (state === 'paid') collected += row.amount;
      else expected += row.amount;
      if (state === 'reported') toConfirm++;
    }
    return { expected, collected, toConfirm };
  }, [rows]);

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

      {/* Resumen */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">{a.expected}</p>
          <p className="text-xl md:text-2xl font-bold text-warning-700 tabular-nums mt-1">{formatCLP(summary.expected)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">{a.collected}</p>
          <p className="text-xl md:text-2xl font-bold text-success-700 tabular-nums mt-1">{formatCLP(summary.collected)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">{a.toConfirm}</p>
          <p className="text-xl md:text-2xl font-bold text-lof-700 tabular-nums mt-1">{summary.toConfirm}</p>
        </div>
      </div>

      {/* Lista */}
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
        <ul className="space-y-3">
          {sorted.map(row => {
            const state = statementState(row);
            const user = userByEmail.get(row.memberEmail ?? '');
            const name = displayName(row);

            return (
              <li key={row.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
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
                  <div className="text-right flex-shrink-0">
                    <p className="font-bold text-slate-900 tabular-nums">{formatCLP(row.amount)}</p>
                    <StatementBadge state={state} />
                  </div>
                </div>

                {state !== 'paid' && (
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                    {row.proofPath && (
                      <button
                        type="button"
                        onClick={() => openProof(row.proofPath as string)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100"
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
                )}
              </li>
            );
          })}
        </ul>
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
