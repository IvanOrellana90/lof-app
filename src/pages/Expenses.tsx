import { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { Plus, Tag, Home, DollarSign, Wallet, ChevronRight, Download, RefreshCw, Zap } from 'lucide-react';

import { useLanguage } from '../context/LanguageContext';
import { usePropertyContext } from '../context/PropertyContext';
import {
  getSharedExpenses, getMemberTags, getMemberShares,
  createMemberTag, deleteMemberTag, createSharedExpense, deleteSharedExpense,
  createMemberShare, updateMemberShare, calculateMemberPayments,
  type SharedExpense, type MemberTag, type MemberShare,
} from '../services/expensesService';
import { getBookings, type Booking } from '../services/bookingService';
import { getAllUsers, type UserData } from '../services/userService';
import { getPropertyById } from '../services/propertyService';
import { isExpenseActiveInMonth, bookingTouchesMonth, adjustmentsForPeriod } from '../lib/billing';
import { currentPeriod, formatCLP, formatPeriod } from '../lib/format';
import { useConfirmation } from '../hooks/useConfirmation';

import BookingDetailModal from '../components/BookingDetailModal';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import StatCard from '../components/ui/StatCard';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import ExpenseList from '../features/expenses/ExpenseList';
import ExpenseFormSheet, { type NewExpense } from '../features/expenses/ExpenseFormSheet';
import TagsSheet, { type NewTag } from '../features/expenses/TagsSheet';
import MemberShareSheet, { type ShareDraft } from '../features/expenses/MemberShareSheet';
import TagSummary from '../features/expenses/TagSummary';
import MemberBills, { type MemberBill } from '../features/expenses/MemberBills';
import RentalRates from '../features/expenses/RentalRates';

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/**
 * Gastos de la casa.
 *  - Miembro: solo la lista de gastos comunes (su cuota personal está en "Mi cuenta").
 *  - Admin: además tags, cuota de cada miembro y exportación.
 * La página orquesta datos y acciones; la presentación vive en features/expenses.
 */
const Expenses = () => {
  const { propertyId } = useParams();
  const { strings, language } = useLanguage();
  const e = strings.expenses;
  const propertyCtx = usePropertyContext();
  const isAdmin = !!propertyCtx?.isAdmin;
  const adminLoading = propertyCtx?.loading ?? true;
  const { ask, modal } = useConfirmation();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Datos ──
  const [expenses, setExpenses] = useState<SharedExpense[]>([]);
  const [tags, setTags] = useState<MemberTag[]>([]);
  const [shares, setShares] = useState<MemberShare[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<UserData[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // ── UI ──
  const [period, setPeriod] = useState(currentPeriod);
  const [showTags, setShowTags] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editingShare, setEditingShare] = useState<{ email: string; initial: ShareDraft } | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    // Esperamos a conocer el rol: un miembro NO debe pedir datos de otros miembros
    // (shares, tags, usuarios, reservas ajenas). Es privado, y las reglas de Firestore
    // se lo negarían.
    if (adminLoading || !propertyId) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        // Gastos comunes: los ve todo miembro (transparencia sobre el origen de la cuota).
        const expensesData = await getSharedExpenses(propertyId);
        if (cancelled) return;
        setExpenses(expensesData);

        if (!isAdmin) return;

        const [tagsData, sharesData, propData, bookingsData, usersData] = await Promise.all([
          getMemberTags(propertyId),
          getMemberShares(propertyId),
          getPropertyById(propertyId),
          getBookings(propertyId),
          getAllUsers(),
        ]);
        if (cancelled) return;

        setTags(tagsData);
        setShares(sharesData);
        setBookings(bookingsData);
        setUsers(usersData);
        setAllowedEmails(propData?.allowedEmails ?? []);
      } catch (error) {
        console.error('Error loading expenses data:', error);
        if (!cancelled) toast.error(e.loadError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [propertyId, adminLoading, isAdmin, e.loadError]);

  // ── Cálculos (derivados: antes eran estado + efecto, con un render de más) ──
  const [year, month] = period.split('-').map(Number);

  const monthExpenses = useMemo(
    () => expenses.filter(exp => isExpenseActiveInMonth(exp, year, month)),
    [expenses, year, month]
  );

  const sharedByEmail = useMemo(
    () => calculateMemberPayments(monthExpenses, shares, tags, allowedEmails),
    [monthExpenses, shares, tags, allowedEmails]
  );

  const bills = useMemo<MemberBill[]>(() => {
    return allowedEmails.map(email => {
      const user = users.find(u => u.email?.toLowerCase() === email.toLowerCase());
      const share = shares.find(s => s.memberEmail === email);
      const memberBookings = user
        ? bookings.filter(b => b.userId === user.uid && b.status === 'confirmed' && bookingTouchesMonth(b, year, month))
        : [];

      return {
        email,
        name: user?.displayName || email,
        photoURL: user?.photoURL || null,
        tagName: share?.tagId ? tags.find(t => t.id === share.tagId)?.name ?? null : null,
        sharedAmount: sharedByEmail[email] || 0,
        rentalAmount:
          sum(memberBookings.map(b => b.totalCost || 0)) +
          (user
            ? adjustmentsForPeriod(
                bookings.filter(b => b.userId === user.uid && b.status === 'confirmed'),
                `${year}-${String(month).padStart(2, '0')}`
              )
            : 0),
        bookings: memberBookings,
      };
    });
  }, [allowedEmails, users, shares, tags, bookings, sharedByEmail, year, month]);

  const totalExpenses = sum(monthExpenses.map(exp => exp.amount));
  const totalShared = sum(Object.values(sharedByEmail));
  const totalRentals = sum(bills.map(b => b.rentalAmount));
  const confirmedStays = sum(bills.map(b => b.bookings.length));

  // Costo fijo = se cobra cada mes; imprevisto = una sola vez. Es la misma "frecuencia" de siempre
  // (mensual / única), solo que con nombres que se entienden.
  const fixedExpenses = monthExpenses.filter(exp => exp.frequency !== 'one-time');
  const unexpectedExpenses = monthExpenses.filter(exp => exp.frequency === 'one-time');
  const totalFixed = sum(fixedExpenses.map(exp => exp.amount));
  const totalUnexpected = sum(unexpectedExpenses.map(exp => exp.amount));

  // Un miembro solo ve los costos; el admin tiene Resumen, Costos y Cuotas/arriendos (en la URL).
  type Tab = 'summary' | 'costs' | 'fees';
  const urlTab = searchParams.get('tab');
  const tab: Tab = !isAdmin ? 'costs' : urlTab === 'costs' || urlTab === 'fees' ? urlTab : 'summary';
  const selectTab = (next: Tab) => setSearchParams(next === 'summary' ? {} : { tab: next }, { replace: true });

  // ── Tags ──
  const handleCreateTag = async (tag: NewTag): Promise<boolean> => {
    if (!propertyId) return false;
    try {
      await createMemberTag(propertyId, tag);
      toast.success(e.tagCreated);
      setTags(await getMemberTags(propertyId));
      return true;
    } catch (error) {
      console.error(error);
      toast.error(e.errorCreateTag);
      return false;
    }
  };

  const handleDeleteTag = (id: string) => {
    ask({
      title: e.confirmDeleteTag,
      description: e.irreversible,
      type: 'danger',
      confirmLabel: strings.common.delete,
      onConfirm: async () => {
        try {
          await deleteMemberTag(id);
          toast.success(e.tagDeleted);
          setTags(prev => prev.filter(t => t.id !== id));
        } catch {
          toast.error(e.errorDeleteTag);
        }
      },
    });
  };

  // ── Gastos ──
  const handleCreateExpense = async (expense: NewExpense) => {
    if (!propertyId) return;
    try {
      await createSharedExpense(propertyId, expense);
      toast.success(e.expenseCreated);
      setShowExpenseForm(false);
      setExpenses(await getSharedExpenses(propertyId));
    } catch (error) {
      console.error(error);
      toast.error(e.errorCreateExpense);
    }
  };

  const handleDeleteExpense = (id: string) => {
    ask({
      title: e.confirmDeleteExpense,
      description: e.deleteExpenseDesc,
      type: 'danger',
      confirmLabel: strings.common.delete,
      onConfirm: async () => {
        try {
          await deleteSharedExpense(id);
          toast.success(e.expenseDeleted);
          setExpenses(prev => prev.filter(exp => exp.id !== id));
        } catch (error) {
          console.error(error);
          toast.error(e.errorDeleteExpense);
        }
      },
    });
  };

  // ── Cuota de cada miembro ──
  const openEditShare = (email: string) => {
    const share = shares.find(s => s.memberEmail === email);
    setEditingShare({
      email,
      initial: share
        ? { tagId: share.tagId || '', customAmount: share.customAmount?.toString() || '', useTag: !!share.tagId }
        : { tagId: '', customAmount: '', useTag: true },
    });
  };

  const handleSaveShare = async (draft: ShareDraft) => {
    if (!propertyId || !editingShare) return;
    const memberEmail = editingShare.email;

    // Validación
    let payload: { memberEmail: string; propertyId: string; tagId: string | null; customAmount: number | null };
    if (draft.useTag) {
      if (!draft.tagId) {
        toast.error(e.validationTagRequired);
        return;
      }
      payload = { memberEmail, propertyId, tagId: draft.tagId, customAmount: null };
    } else {
      const amount = Number(draft.customAmount);
      if (draft.customAmount.trim() === '' || isNaN(amount) || amount < 0) {
        toast.error(e.validationAmount);
        return;
      }
      payload = { memberEmail, propertyId, tagId: null, customAmount: amount };
    }

    try {
      // ¿Ya existe esta asignación? Con tag: mismo correo + mismo tag. Con monto manual: mismo correo con monto.
      const existing = draft.useTag
        ? shares.find(s => s.memberEmail === memberEmail && s.tagId === draft.tagId && s.propertyId === propertyId)
        : shares.find(s => s.memberEmail === memberEmail && s.propertyId === propertyId && s.customAmount != null);

      if (existing) {
        const { success } = await updateMemberShare(existing.id, payload);
        if (!success) throw new Error('update failed');
        toast.success(e.shareUpdated);
      } else {
        // Antes de crear, verificamos duplicados en la base (la lista local puede estar desactualizada)
        const fresh = await getMemberShares(propertyId);
        const duplicate = fresh.find(s => s.memberEmail === memberEmail && s.tagId === payload.tagId && s.propertyId === propertyId);
        if (duplicate) {
          toast.error(e.duplicateTag);
          return;
        }
        const { success } = await createMemberShare(propertyId, payload);
        if (!success) throw new Error('create failed');
        toast.success(e.shareCreated);
      }

      setEditingShare(null);
      const [newShares, newTags] = await Promise.all([getMemberShares(propertyId), getMemberTags(propertyId)]);
      setShares(newShares);
      setTags(newTags);
    } catch (error) {
      console.error(error);
      toast.error(e.errorUpdateShare);
    }
  };

  // ── Exportación (incluye lo que debe cada miembro: solo admins) ──
  const handleExport = () => {
    if (!bills.length) return;
    const x = e.exportSheets;

    const members = bills.map(bill => ({
      [strings.common.name]: bill.name,
      [x.email]: bill.email,
      [x.tag]: bill.tagName ?? strings.common.none,
      [e.commonExpenses]: bill.sharedAmount,
      [strings.nav.bookings]: bill.rentalAmount,
      [strings.common.total]: bill.sharedAmount + bill.rentalAmount,
    }));

    const expenseRows = monthExpenses.map(exp => ({
      [strings.common.name]: exp.name,
      [strings.common.amount]: exp.amount,
      [strings.common.frequency]: exp.frequency,
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(members), x.members);
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(expenseRows), x.expenses);
    XLSX.writeFile(workbook, `${x.members.replace(/\s+/g, '_')}_${propertyId}_${period}.xlsx`);
  };

  if (loading || adminLoading) {
    return <div className="p-8 text-center text-slate-500">{strings.common.loading}</div>;
  }

  const exportButton = isAdmin && tab === 'summary' ? (
    <button
      type="button"
      onClick={handleExport}
      title={strings.bookings.btnExport}
      className="flex items-center gap-1.5 px-3 py-2 bg-success-50 text-success-700 hover:bg-success-100 rounded-lg text-xs font-bold transition-colors border border-success-200"
    >
      <Download size={14} />
      <span className="hidden sm:inline">{strings.bookings.btnExport}</span>
    </button>
  ) : undefined;

  const costLists = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <ExpenseList
        variant="fixed"
        title={e.fixedTitle}
        hint={e.fixedHint}
        emptyText={e.noFixed}
        expenses={fixedExpenses}
        total={totalFixed}
        canDelete={isAdmin}
        deleteLabel={e.deleteExpenseHint}
        onDelete={handleDeleteExpense}
      />
      <ExpenseList
        variant="unexpected"
        title={e.unexpectedTitle}
        hint={e.unexpectedHint}
        emptyText={e.noUnexpected}
        expenses={unexpectedExpenses}
        total={totalUnexpected}
        canDelete={isAdmin}
        deleteLabel={e.deleteExpenseHint}
        onDelete={handleDeleteExpense}
      />
    </div>
  );

  return (
    <div className="px-4 py-6 md:py-8 pb-24">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl text-slate-900">{isAdmin ? e.title : strings.nav.houseExpenses}</h1>
          <p className="text-slate-600 mt-1">{e.subtitle}</p>
        </div>

        {/* En móvil el alta es el botón flotante de abajo. */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowExpenseForm(true)}
            className="hidden md:flex items-center gap-2 px-5 py-2.5 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold text-sm transition-colors"
          >
            <Plus size={16} /> {e.newExpense}
          </button>
        )}
      </div>

      {/* Miembro: su cuota personal vive en "Mi cuenta" */}
      {!isAdmin && (
        <Link
          to={`/property/${propertyId}/account`}
          className="flex items-center justify-between gap-3 bg-lof-50 hover:bg-lof-100 border border-lof-100 rounded-2xl p-4 mb-6 transition-colors"
        >
          <span className="flex items-center gap-3 text-lof-800 font-semibold">
            <Wallet size={20} className="text-lof-600" />
            {strings.account.title}
          </span>
          <ChevronRight size={18} className="text-lof-600" />
        </Link>
      )}

      {/* Botón flotante móvil (queda sobre la barra inferior) */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => setShowExpenseForm(true)}
          aria-label={e.newExpense}
          className="md:hidden fixed bottom-24 right-4 w-14 h-14 bg-lof-600 text-white rounded-full shadow-xl shadow-lof-600/40 flex items-center justify-center z-50 hover:scale-105 transition-transform"
        >
          <Plus size={28} />
        </button>
      )}

      <div className="mb-4">
        <MonthSwitcher period={period} onChange={setPeriod} caption={e.labels.periodSelected} trailing={exportButton} />
      </div>

      {isAdmin && (
        <SegmentedTabs
          className="mb-6"
          value={tab}
          onChange={selectTab}
          tabs={[
            { id: 'summary', label: e.tabSummary },
            { id: 'costs', label: e.tabCosts },
            { id: 'fees', label: e.tabFees },
          ]}
        />
      )}

      {/* Resumen: cuánto hay que cobrar este mes y a quién (solo admins) */}
      {isAdmin && tab === 'summary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label={e.statMonthTotal}
              value={formatCLP(totalShared + totalRentals)}
              tone="info"
              icon={<DollarSign size={18} />}
              hint={e.labels.expensesAndRentals}
            />
            <StatCard label={e.statFixed} value={formatCLP(totalFixed)} icon={<RefreshCw size={18} />} hint={e.fixedHint} />
            <StatCard label={e.statUnexpected} value={formatCLP(totalUnexpected)} tone="warning" icon={<Zap size={18} />} hint={e.unexpectedHint} />
            <StatCard
              label={e.statRentals}
              value={formatCLP(totalRentals)}
              icon={<Home size={18} />}
              hint={`${confirmedStays} ${e.labels.confirmedReservations}`}
            />
          </div>

          <MemberBills
            bills={bills}
            monthLabel={formatPeriod(period, language)}
            total={totalShared + totalRentals}
            onEdit={openEditShare}
            onOpenBooking={setSelectedBooking}
          />
        </div>
      )}

      {/* Costos del mes: fijos e imprevistos (los ven todos) */}
      {tab === 'costs' && costLists}

      {/* Cuotas por porcentaje y valores de arriendo (solo admins) */}
      {isAdmin && tab === 'fees' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-bold text-lg text-slate-900">{e.feesTitle}</h2>
              <p className="text-sm text-slate-500">{e.feesHint}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowTags(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-semibold text-sm transition-colors self-start"
            >
              <Tag size={16} className="text-lof-600" /> {e.manageTags}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <TagSummary tags={tags} shares={shares} allowedEmails={allowedEmails} totalExpenses={totalExpenses} />
            <RentalRates settingsPath={`/property/${propertyId}/settings`} canEdit={isAdmin} />
          </div>
        </div>
      )}

      {/* Hojas y modales: solo existen mientras están abiertos (su estado siempre parte limpio) */}
      {showTags && (
        <TagsSheet tags={tags} onClose={() => setShowTags(false)} onCreate={handleCreateTag} onDelete={handleDeleteTag} />
      )}
      {showExpenseForm && (
        <ExpenseFormSheet onClose={() => setShowExpenseForm(false)} onSubmit={handleCreateExpense} />
      )}
      {editingShare && (
        <MemberShareSheet
          key={editingShare.email}
          memberName={bills.find(b => b.email === editingShare.email)?.name ?? editingShare.email}
          tags={tags}
          initial={editingShare.initial}
          onClose={() => setEditingShare(null)}
          onSave={handleSaveShare}
        />
      )}

      {/* Sin `onEdit`: aquí la reserva no es editable. */}
      {selectedBooking && <BookingDetailModal booking={selectedBooking} onClose={() => setSelectedBooking(null)} />}

      {modal}
    </div>
  );
};

export default Expenses;
