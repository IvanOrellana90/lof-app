import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Receipt, Home, ArrowRight, Hourglass, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getMemberStatements } from '../../services/paymentsService';
import { currentPeriod, formatCLP, formatIsoDate, formatPeriod } from '../../lib/format';
import type { PaymentRecord } from '../../types';
import { statementState } from './statement';
import StatementBadge from './StatementBadge';
import TransferDetails from './TransferDetails';
import ReportPaymentSheet from './ReportPaymentSheet';

/**
 * "Mi cuenta": responde la pregunta del miembro, "¿cuánto debo y a dónde pago?".
 * Lee SOLO las cuotas del propio usuario (memberEmail == su correo).
 */
const MyAccount = () => {
  const { propertyId } = useParams();
  const { user } = useAuth();
  const { strings, language } = useLanguage();
  const a = strings.account;

  const [reporting, setReporting] = useState<PaymentRecord | null>(null);

  const email = user?.email;
  const { data: statements, reload } = useAsyncData<PaymentRecord[]>(
    () => (propertyId && email ? getMemberStatements(propertyId, email) : Promise.resolve([])),
    [propertyId, email]
  );

  if (statements === undefined) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-48 rounded-2xl bg-slate-200/60 animate-pulse" />
        <div className="h-40 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  const period = currentPeriod();
  const current = statements.find(s => s.period === period) ?? null;
  const previous = statements.filter(s => s.period !== period);
  const previousUnpaid = previous.filter(s => statementState(s) !== 'paid');
  const state = current ? statementState(current) : null;
  const canPay = state === 'pending' || state === 'overdue';

  const heroTone =
    state === 'paid' ? 'bg-success-50'
      : state === 'overdue' ? 'bg-danger-50'
        : state === 'reported' ? 'bg-lof-50'
          : 'bg-warning-50';

  const hasBreakdown =
    current && (current.sharedAmount !== undefined || current.bookingAmount !== undefined);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-start">

        {/* ── Columna principal: este mes ── */}
        <div className="md:col-span-3 space-y-6">
          {current && state ? (
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className={`px-6 py-5 ${heroTone}`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {formatPeriod(period, language)}
                </p>
                <div className="flex items-end justify-between gap-3 mt-2">
                  <div>
                    <p className="text-sm text-slate-600">{state === 'paid' ? a.total : a.youOwe}</p>
                    <p className="text-4xl font-bold text-slate-900 tabular-nums">{formatCLP(current.amount)}</p>
                  </div>
                  <StatementBadge state={state} />
                </div>
                <p className="text-sm text-slate-600 mt-3">
                  {state === 'paid' && current.paidDate
                    ? a.paidOn(formatIsoDate(current.paidDate, language))
                    : current.dueDate
                      ? a.dueOn(formatIsoDate(current.dueDate, language))
                      : ''}
                </p>
              </div>

              {hasBreakdown && (
                <div className="px-6 py-4 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{a.breakdown}</p>
                  {current.sharedAmount !== undefined && (
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-600">
                        <Receipt size={15} className="text-lof-500" /> {a.sharedExpenses}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatCLP(current.sharedAmount)}</span>
                    </div>
                  )}
                  {current.bookingAmount !== undefined && current.bookingAmount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-600">
                        <Home size={15} className="text-lof-500" /> {a.stays}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatCLP(current.bookingAmount)}</span>
                    </div>
                  )}
                </div>
              )}

              {state === 'reported' && (
                <div className="mx-6 mb-6 flex items-start gap-3 rounded-xl bg-lof-50 border border-lof-100 p-4">
                  <Hourglass size={18} className="text-lof-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-lof-800">{a.reportedBanner}</p>
                </div>
              )}

              {state === 'paid' && (
                <div className="mx-6 mb-6 flex items-center gap-3 rounded-xl bg-success-50 border border-success-100 p-4">
                  <CheckCircle2 size={18} className="text-success-600 flex-shrink-0" />
                  <p className="text-sm text-success-800">{a.status.paid}</p>
                </div>
              )}

              {canPay && (
                <div className="px-6 pb-6">
                  <button
                    type="button"
                    onClick={() => setReporting(current)}
                    className="w-full flex items-center justify-center gap-2 bg-lof-600 hover:bg-lof-700 text-white py-3 rounded-xl font-bold transition-colors shadow-lg shadow-lof-500/20"
                  >
                    <CheckCircle2 size={18} /> {a.iPaid}
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
              <Receipt className="mx-auto mb-3 text-slate-300" size={40} />
              <p className="font-semibold text-slate-700">{a.noStatement}</p>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">{a.noStatementDesc}</p>
            </section>
          )}

          {canPay && <TransferDetails />}
        </div>

        {/* ── Columna lateral: atrasos + historial ── */}
        <div className="md:col-span-2 space-y-6">
          {previousUnpaid.length > 0 && (
            <section className="bg-danger-50 border border-danger-200 rounded-2xl p-5">
              <h3 className="font-bold text-danger-800 flex items-center gap-2 mb-1">
                <AlertTriangle size={18} className="text-danger-600" />
                {a.previousPending(previousUnpaid.length)}
              </h3>
              <p className="text-sm text-danger-700">
                {formatCLP(previousUnpaid.reduce((sum, s) => sum + s.amount, 0))}
              </p>
            </section>
          )}

          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="font-bold text-slate-800 mb-3">{a.history}</h3>
            {previous.length === 0 ? (
              <p className="text-sm text-slate-400">{a.noHistory}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {previous.map(s => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 capitalize">
                        {s.period ? formatPeriod(s.period, language) : s.title}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">{formatCLP(s.amount)}</p>
                    </div>
                    <StatementBadge state={statementState(s)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Link
            to={`/property/${propertyId}/expenses`}
            className="flex items-center justify-between gap-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl p-5 transition-colors group"
          >
            <div>
              <p className="font-bold text-slate-800">{a.houseExpenses}</p>
              <p className="text-xs text-slate-500 mt-0.5">{a.houseExpensesDesc}</p>
            </div>
            <ArrowRight size={18} className="text-slate-400 group-hover:text-lof-600 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
          </Link>
        </div>
      </div>

      {reporting && (
        <ReportPaymentSheet
          statement={reporting}
          onClose={() => setReporting(null)}
          onReported={() => {
            setReporting(null);
            reload();
          }}
        />
      )}
    </>
  );
};

export default MyAccount;
