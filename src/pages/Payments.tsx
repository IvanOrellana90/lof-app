import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Plus, CreditCard, TrendingDown, TrendingUp, Download, RefreshCw, Banknote } from 'lucide-react';

import StatCard from '../components/ui/StatCard';
import { useConfirmation } from '../hooks/useConfirmation';
import { useAsyncData } from '../hooks/useAsyncData';
import { useLanguage } from '../context/LanguageContext';
import { usePropertyContext } from '../context/PropertyContext';
import {
  getPayments,
  createPayment,
  updatePayment,
  deletePayment,
  markPaymentAsPaid,
  syncMonthlyExpensesToPayments,
  type CreatePaymentPayload,
} from '../services/paymentsService';
import { currentPeriod, formatCLP, todayIso } from '../lib/format';
import type { PaymentRecord } from '../types';
import PaymentCard from '../features/payments/PaymentCard';
import PaymentFormSheet from '../features/payments/PaymentFormSheet';
import PaymentFilters, { type StatusFilter, type TypeFilter } from '../features/payments/PaymentFilters';

/** Mes ("YYYY-MM") al que pertenece un pago: su vencimiento, o si no tiene, su creación. */
const monthKeyOf = (p: PaymentRecord): string =>
  p.dueDate?.slice(0, 7) || (p.createdAt?.toDate ? format(p.createdAt.toDate(), 'yyyy-MM') : '');

const sum = (items: PaymentRecord[]) => items.reduce((total, p) => total + p.amount, 0);

/**
 * Caja de pagos (solo admins). La página orquesta datos y acciones; la presentación vive en
 * features/payments (PaymentCard, PaymentFormSheet, PaymentFilters) y en components/ui.
 */
const Payments = () => {
  const { propertyId } = useParams<{ propertyId: string }>();
  const { strings } = useLanguage();
  const s = strings.payments;
  const isAdmin = !!usePropertyContext()?.isAdmin;

  const { data: loadedPayments, reload } = useAsyncData<PaymentRecord[]>(
    () => (propertyId ? getPayments(propertyId) : Promise.resolve([])),
    [propertyId]
  );
  const payments = useMemo(() => loadedPayments ?? [], [loadedPayments]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const { ask, modal } = useConfirmation();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [monthFilter, setMonthFilter] = useState(currentPeriod);

  // ── Lista filtrada ──
  // Los vencidos de meses ANTERIORES se muestran siempre (marcados): antes el filtro mensual
  // por defecto los escondía, justo lo que más importa cobrar.
  const rows = useMemo(() => {
    return payments
      .map(p => {
        const key = monthKeyOf(p);
        const inMonth = !monthFilter || key === monthFilter;
        const carriedOver = !!monthFilter && !inMonth && p.status === 'overdue' && key !== '' && key < monthFilter;
        return { payment: p, show: inMonth || carriedOver, carriedOver };
      })
      .filter(({ payment: p, show }) =>
        show &&
        (statusFilter === 'all' || p.status === statusFilter) &&
        (typeFilter === 'all' || p.type === typeFilter)
      );
  }, [payments, statusFilter, typeFilter, monthFilter]);

  // ── Cifras ──
  const stats = useMemo(() => {
    const paid = payments.filter(p => p.status === 'paid');
    const unpaid = payments.filter(p => p.status !== 'paid');
    const isIncoming = (p: PaymentRecord) => p.type === 'incoming';
    // Sin filtro de mes, "balance del mes" pasa a ser el acumulado de todos los meses.
    const inPeriod = (p: PaymentRecord) => !monthFilter || (p.paidDate || p.dueDate || '').startsWith(monthFilter);

    const balanceMonth = sum(paid.filter(p => isIncoming(p) && inPeriod(p))) - sum(paid.filter(p => !isIncoming(p) && inPeriod(p)));
    const totalBalance = sum(paid.filter(isIncoming)) - sum(paid.filter(p => !isIncoming(p)));

    return {
      balanceMonth,
      totalBalance,
      pendingIncoming: sum(unpaid.filter(isIncoming)),
      pendingOutgoing: sum(unpaid.filter(p => !isIncoming(p))),
    };
  }, [payments, monthFilter]);

  const balanceTone = (n: number) => (n > 0 ? 'success' : n < 0 ? 'danger' : 'neutral');

  // ── Acciones ──
  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (payment: PaymentRecord) => {
    setEditing(payment);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSubmit = async (payload: CreatePaymentPayload) => {
    if (!propertyId) return;
    setSaving(true);
    const { success } = editing
      ? await updatePayment(editing.id, payload)
      : await createPayment(propertyId, payload);
    setSaving(false);

    if (success) toast.success(editing ? s.toast.updated : s.toast.created);
    else toast.error(s.toast.error);

    closeForm();
    reload();
  };

  const handleDelete = (id: string) => {
    ask({
      title: s.deleteConfirm,
      description: s.deleteDesc,
      type: 'danger',
      confirmLabel: strings.common.delete,
      onConfirm: async () => {
        const { success } = await deletePayment(id);
        if (success) { toast.success(s.toast.deleted); reload(); }
        else toast.error(s.toast.deleteError);
      },
    });
  };

  const handleMarkAsPaid = (id: string) => {
    ask({
      title: s.markPaidTitle,
      description: s.markPaidDesc,
      type: 'info',
      confirmLabel: s.markAsPaid,
      onConfirm: async () => {
        const { success } = await markPaymentAsPaid(id, todayIso());
        if (success) { toast.success(s.toast.markedPaid); reload(); }
        else toast.error(s.toast.error);
      },
    });
  };

  const handleSync = async () => {
    if (!propertyId) return;
    const [year, month] = (monthFilter || currentPeriod()).split('-').map(Number);
    setSyncing(true);
    const result = await syncMonthlyExpensesToPayments(propertyId, year, month);
    setSyncing(false);

    if (!result.success) toast.error(s.syncError);
    else if (result.created === 0 && result.updated === 0) toast.info(s.syncNone);
    else {
      toast.success(strings.account.refreshed(result.created, result.updated));
      reload();
    }
  };

  const handleExport = () => {
    const x = s.export;
    const statusLabel = { paid: s.statusPaid, pending: s.statusPending, overdue: s.statusOverdue };

    const data = rows.map(({ payment: p }) => ({
      [x.title]: p.title,
      [x.description]: p.description || '',
      [x.amount]: p.amount,
      [x.type]: s.types[p.type],
      [x.category]: p.category || '',
      [x.dueDate]: p.dueDate || '',
      [x.paidDate]: p.paidDate || '',
      [x.status]: statusLabel[p.status],
      [x.notes]: p.notes || '',
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), x.sheet);
    XLSX.writeFile(workbook, `${x.sheet}_${propertyId}_${monthFilter || 'all'}.xlsx`);
  };

  // Spinner solo en la carga inicial; las recargas (guardar, marcar pagado…) no hacen parpadear la página.
  if (loadedPayments === undefined) {
    return (
      <div className="p-8 text-center text-slate-500 flex items-center justify-center gap-2">
        <div className="w-5 h-5 border-2 border-lof-600 border-t-transparent rounded-full animate-spin" />
        {strings.common.loading}
      </div>
    );
  }

  const totalTone = balanceTone(stats.totalBalance);
  const totalChip =
    totalTone === 'success' ? 'bg-success-50 text-success-700 border-success-200'
      : totalTone === 'danger' ? 'bg-danger-50 text-danger-700 border-danger-200'
        : 'bg-slate-50 text-slate-700 border-slate-200';

  return (
    <div className="px-4 py-6 md:py-8 pb-28">

      {/* ── Encabezado ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">{s.title}</h1>
          <p className="text-slate-500 mt-1 mb-2">{s.subtitle}</p>
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold border ${totalChip}`}>
            <Banknote size={14} />
            {s.totalBalance}: {formatCLP(stats.totalBalance)}
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-semibold text-sm transition-all shadow-sm"
          >
            <Download size={16} /> {s.exportExcel}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              title={s.syncTooltip}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-semibold text-sm transition-all shadow-sm disabled:opacity-60"
            >
              <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
              {syncing ? s.syncing : s.syncBtn}
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 px-5 py-2.5 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold text-sm transition-all shadow-lg shadow-lof-500/30"
          >
            <Plus size={18} /> {s.newPayment}
          </button>
        </div>
      </div>

      {/* Botón flotante móvil (queda sobre la barra inferior) */}
      <button
        type="button"
        onClick={openCreate}
        aria-label={s.newPayment}
        className="md:hidden fixed bottom-24 right-4 w-14 h-14 bg-lof-600 text-white rounded-full shadow-xl shadow-lof-500/40 flex items-center justify-center z-50 hover:scale-105 transition-transform"
      >
        <Plus size={26} />
      </button>

      {/* ── Cifras ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard
          label={s.balanceMonth}
          value={formatCLP(stats.balanceMonth)}
          tone={balanceTone(stats.balanceMonth)}
          icon={<Banknote size={18} />}
        />
        <StatCard label={s.pendingIncoming} value={formatCLP(stats.pendingIncoming)} tone="info" icon={<TrendingUp size={18} />} />
        <StatCard label={s.pendingOutgoing} value={formatCLP(stats.pendingOutgoing)} tone="warning" icon={<TrendingDown size={18} />} />
      </div>

      <div className="mb-6">
        <PaymentFilters
          month={monthFilter}
          status={statusFilter}
          type={typeFilter}
          onMonthChange={setMonthFilter}
          onStatusChange={setStatusFilter}
          onTypeChange={setTypeFilter}
        />
      </div>

      {/* ── Lista ── */}
      {rows.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200">
          <CreditCard className="mx-auto mb-4 text-slate-300" size={48} />
          <p className="font-semibold text-slate-600">{s.noPayments}</p>
          <p className="text-sm text-slate-400 mt-1">{s.noPaymentsDesc}</p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-lof-600 text-white rounded-xl font-semibold text-sm hover:bg-lof-700 transition-colors"
          >
            <Plus size={16} /> {s.newPayment}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ payment, carriedOver }) => (
            <PaymentCard
              key={payment.id}
              payment={payment}
              carriedOver={carriedOver}
              onMarkPaid={handleMarkAsPaid}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {formOpen && (
        <PaymentFormSheet
          key={editing?.id ?? 'new'}
          editing={editing}
          saving={saving}
          onClose={closeForm}
          onSubmit={handleSubmit}
        />
      )}

      {modal}
    </div>
  );
};

export default Payments;
