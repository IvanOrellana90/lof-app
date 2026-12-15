import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createProperty, getUserProperties, type Property } from '../services/propertyService';
import { getUserBookings, type Booking } from '../services/bookingService';
import { getUserStatements } from '../services/paymentsService';
import { Plus, Home, Loader2, ArrowRight, Calendar, Edit2, Receipt, Wallet, CalendarCheck, CheckCircle2, MessageSquareHeart, ChevronDown } from 'lucide-react';
import { canCloseStay } from '../features/bookings/stay';
import StayFeedbackSheet from '../features/bookings/StayFeedbackSheet';
import { format, differenceInDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { toast } from 'sonner';
import { useLanguage } from '../context/LanguageContext';
import { currentPeriod, daysFromToday, formatCLP, formatPeriod, formatShortDate } from '../lib/format';
import type { PaymentRecord } from '../types';
import { statementState } from '../features/account/statement';
import StatementBadge from '../features/account/StatementBadge';

/** Cuántas filas se ven antes de "Ver más". La próxima estadía va aparte, grande. */
const MAX_UPCOMING_ROWS = 3;
const MAX_HISTORY_ROWS = 5;

const PropertiesDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { strings, language } = useLanguage();

  const [properties, setProperties] = useState<Property[]>([]);
  const [userBookings, setUserBookings] = useState<(Booking & { propertyName?: string })[]>([]);
  const [statements, setStatements] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [newPropName, setNewPropName] = useState("");
  const [closingStay, setClosingStay] = useState<Booking | null>(null);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  useEffect(() => {
    if (user?.uid) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    if (!user?.uid) return;
    setLoading(true);

    const [propsData, bookingsData, statementsData] = await Promise.all([
      getUserProperties(user.uid, user.email),
      getUserBookings(user.uid),
      // Solo las cuotas PROPIAS (memberEmail == mi correo); las reglas no permiten más.
      user.email ? getUserStatements(user.email) : Promise.resolve([] as PaymentRecord[])
    ]);

    setProperties(propsData);
    setUserBookings(bookingsData);
    setStatements(statementsData);
    setLoading(false);
  };

  const loadProperties = async () => {
    if (!user?.uid) return;
    const data = await getUserProperties(user.uid, user.email);
    setProperties(data);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPropName.trim() || !user?.email) return;

    setIsCreating(true);
    const result = await createProperty(newPropName, { uid: user.uid, email: user.email });

    if (result.success) {
      toast.success(strings.dashboard.toastCreated);
      setNewPropName("");
      loadProperties();
    } else {
      toast.error(strings.dashboard.toastError);
    }
    setIsCreating(false);
  };

  const handleSelectProperty = (id: string) => {
    navigate(`/property/${id}`);
  };

  const handleEditBooking = (propertyId: string, bookingId: string) => {
    navigate(`/property/${propertyId}/bookings?edit=${bookingId}`);
  };

  const propertyName = (propertyId: string, fallback: string) =>
    properties.find(p => p.id === propertyId)?.name ?? fallback;

  // ── Resumen personal: lo que debo y cuándo vuelvo ──
  const summary = useMemo(() => {
    const unpaid = statements.filter(s => statementState(s) !== 'paid');
    const owed = unpaid.reduce((sum, s) => sum + s.amount, 0);
    const propertiesOwed = new Set(unpaid.map(s => s.propertyId)).size;
    const hasOverdue = unpaid.some(s => statementState(s) === 'overdue');

    const nextStay = userBookings
      .filter(b => b.status === 'confirmed' && daysFromToday(b.endDate) >= 0)
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())[0];

    return { owed, propertiesOwed, hasOverdue, nextStay };
  }, [statements, userBookings]);

  // Cuotas a mostrar: todo lo impago + lo del mes actual (aunque ya esté pagado).
  const visibleStatements = useMemo(() => {
    const period = currentPeriod();
    return statements
      .filter(s => statementState(s) !== 'paid' || s.period === period)
      .slice(0, 6);
  }, [statements]);

  // Mis reservas: la próxima (destacada), las siguientes, las que faltan cerrar y el historial.
  const bookingGroups = useMemo(() => {
    const isActive = (b: Booking) => b.status !== 'rejected' && daysFromToday(b.endDate) >= 0;
    const byStart = (dir: 1 | -1) => (a: Booking, b: Booking) =>
      dir * (new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    const active = userBookings.filter(isActive).sort(byStart(1));
    const past = userBookings.filter(b => !isActive(b)).sort(byStart(-1));
    const toClose = past.filter(b => canCloseStay(b, user?.uid));
    return {
      featured: active[0],
      rest: active.slice(1),
      toClose,
      history: past.filter(b => !toClose.includes(b)),
    };
  }, [userBookings, user?.uid]);

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="animate-spin text-lof-600" /></div>;

  const ma = strings.dashboard.myAccounts;
  // Sin estadías vigentes ni por cerrar, el historial es lo único que hay: va abierto.
  const historyForcedOpen = !bookingGroups.featured && bookingGroups.toClose.length === 0;
  const historyOpen = showHistory || historyForcedOpen;

  const mb = strings.dashboard.myBookings;
  const dfLocale = language === 'es' ? es : undefined;

  const statusOf = (b: Booking) => {
    if (b.status === 'pending') return { badge: 'bg-warning-100 text-warning-700', text: strings.bookings.statusPending };
    if (b.status === 'rejected') return { badge: 'bg-danger-100 text-danger-700', text: strings.bookings.statusRejected };
    return { badge: 'bg-success-100 text-success-700', text: strings.bookings.statusConfirmed };
  };

  const countdown = (b: Booking) => {
    const toStart = daysFromToday(b.startDate);
    if (toStart < 0) return { label: mb.inProgress, live: true };
    if (toStart === 0) return { label: mb.startsToday, live: true };
    if (toStart === 1) return { label: mb.tomorrow, live: false };
    return { label: mb.inDays(toStart), live: false };
  };

  const editButton = (b: Booking, tone: 'light' | 'dark') => (
    <button
      onClick={() => handleEditBooking(b.propertyId, b.id)}
      className={`p-2 rounded-lg transition-colors ${tone === 'dark' ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-lof-600 hover:bg-lof-50'}`}
      title={mb.editBooking}
      aria-label={mb.editBooking}
    >
      <Edit2 size={18} />
    </button>
  );

  // Cierre de estadía + marca de "ya cerrada" (igual para todas las variantes de tarjeta).
  const stayFooter = (b: Booking) => (
    <>
      {canCloseStay(b, user?.uid) && (
        <button
          type="button"
          onClick={() => setClosingStay(b)}
          className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lof-600 hover:bg-lof-700 text-white text-sm font-bold transition-colors"
        >
          <MessageSquareHeart size={16} /> {strings.stay.cta}
        </button>
      )}
      {b.feedback && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-success-700">
          <CheckCircle2 size={14} /> {strings.stay.closed}
        </p>
      )}
    </>
  );

  // Fila compacta (próximas siguientes e historial). `past` la atenúa.
  const renderRow = (booking: Booking & { propertyName?: string }, past = false) => {
    const { badge, text } = statusOf(booking);
    const rejected = booking.status === 'rejected';
    const showBadge = !(past && booking.status === 'confirmed');
    return (
      <div
        key={booking.id}
        className={`rounded-2xl border p-3 transition-shadow ${past ? 'bg-slate-50 border-slate-100' : 'bg-white border-slate-200 shadow-sm hover:shadow-md'}`}
      >
        <div className="flex items-center gap-3">
          <div className={`shrink-0 w-14 h-14 rounded-xl flex flex-col items-center justify-center leading-none ${past ? 'bg-slate-200 text-slate-500' : 'bg-lof-50 text-lof-700'}`}>
            <span className="text-xl font-bold tabular-nums">{format(booking.startDate, 'd')}</span>
            <span className="text-[10px] uppercase font-bold mt-1">{format(booking.startDate, 'MMM', { locale: dfLocale })}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className={`font-bold truncate ${past ? 'text-slate-600' : 'text-slate-900'} ${rejected ? 'line-through' : ''}`}>{booking.propertyName}</h4>
              {showBadge && (
                <span className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badge}`}>{text}</span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {formatShortDate(booking.startDate, language)} → {formatShortDate(booking.endDate, language)} · {mb.nights(differenceInDays(booking.endDate, booking.startDate))}
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-1">
            <span className={`text-sm font-bold tabular-nums ${past ? 'text-slate-500' : 'text-lof-600'}`}>{formatCLP(booking.totalCost)}</span>
            {editButton(booking, 'light')}
          </div>
        </div>
        {stayFooter(booking)}
      </div>
    );
  };

  // La próxima estadía: grande, con cuenta regresiva.
  const renderFeatured = (booking: Booking & { propertyName?: string }) => {
    const pending = booking.status === 'pending';
    const cd = countdown(booking);
    const nightsLabel = mb.nights(differenceInDays(booking.endDate, booking.startDate));
    const chip = cd.live
      ? 'bg-ember-500 text-white'
      : pending ? 'bg-warning-200 text-warning-800' : 'bg-white/15 text-white';
    return (
      <div
        key={booking.id}
        className={`rounded-3xl p-6 shadow-lg ${pending ? 'bg-warning-50 border border-warning-200 text-slate-900' : 'bg-gradient-to-br from-lof-600 to-lof-800 text-white'}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] font-bold uppercase tracking-widest ${pending ? 'text-warning-700' : 'text-lof-200'}`}>
              {pending ? `${mb.nextStay} · ${strings.bookings.statusPending}` : mb.nextStay}
            </p>
            <h4 className="text-2xl font-bold mt-1 truncate">{booking.propertyName}</h4>
          </div>
          <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${chip}`}>{cd.label}</span>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <div>
            <p className={`text-[10px] uppercase font-bold ${pending ? 'text-slate-400' : 'text-lof-200'}`}>{strings.bookings.checkIn}</p>
            <p className="text-3xl font-bold tabular-nums leading-tight">{format(booking.startDate, 'd MMM', { locale: dfLocale })}</p>
          </div>
          <ArrowRight size={20} className={pending ? 'text-slate-300' : 'text-lof-300'} />
          <div>
            <p className={`text-[10px] uppercase font-bold ${pending ? 'text-slate-400' : 'text-lof-200'}`}>{strings.bookings.checkOut}</p>
            <p className="text-3xl font-bold tabular-nums leading-tight">{format(booking.endDate, 'd MMM', { locale: dfLocale })}</p>
          </div>
        </div>

        <div className={`mt-6 pt-4 border-t flex items-center justify-between gap-3 text-sm ${pending ? 'border-warning-200' : 'border-white/15'}`}>
          <span className={pending ? 'text-slate-600' : 'text-lof-100'}>
            {nightsLabel} · {booking.adults} {strings.bookings.adultsLabel}, {booking.children} {strings.bookings.childrenLabel}
          </span>
          <div className="flex items-center gap-1">
            <span className="text-lg font-bold tabular-nums">{formatCLP(booking.totalCost)}</span>
            {editButton(booking, pending ? 'light' : 'dark')}
          </div>
        </div>
        {stayFooter(booking)}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl md:text-4xl text-slate-900">
            {strings.dashboard.greeting(user?.displayName?.split(' ')[0] ?? '')}
          </h1>
        </div>

        {/* Resumen personal: responde "¿cuánto debo?" y "¿cuándo voy?" de un vistazo */}
        {(properties.length > 0 || statements.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            <div className={`rounded-2xl border p-5 flex items-center gap-4 ${summary.owed === 0
              ? 'bg-success-50 border-success-200'
              : summary.hasOverdue
                ? 'bg-danger-50 border-danger-200'
                : 'bg-warning-50 border-warning-200'
              }`}>
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${summary.owed === 0
                ? 'bg-success-100 text-success-600'
                : summary.hasOverdue
                  ? 'bg-danger-100 text-danger-600'
                  : 'bg-warning-100 text-warning-600'
                }`}>
                {summary.owed === 0 ? <CheckCircle2 size={24} /> : <Wallet size={24} />}
              </div>
              <div className="min-w-0">
                {summary.owed === 0 ? (
                  <>
                    <p className="font-bold text-success-800">{ma.allPaid}</p>
                    <p className="text-sm text-success-700">{ma.allPaidDesc}</p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{ma.owedTotal}</p>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{formatCLP(summary.owed)}</p>
                    <p className="text-xs text-slate-600">
                      {ma.owedAcross(summary.propertiesOwed)}
                      {summary.hasOverdue && ` · ${ma.hasOverdue}`}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-lof-100 text-lof-600 flex items-center justify-center flex-shrink-0">
                <CalendarCheck size={24} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{ma.nextStay}</p>
                {summary.nextStay ? (
                  <>
                    <p className="text-lg font-bold text-slate-900 truncate">
                      {formatShortDate(summary.nextStay.startDate, language)} – {formatShortDate(summary.nextStay.endDate, language)}
                    </p>
                    <p className="text-sm text-slate-600 truncate">{summary.nextStay.propertyName}</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500 mt-1">{ma.noNextStay}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Lista de Propiedades */}
        <h2 className="text-2xl font-bold text-slate-900 mb-4">{strings.dashboard.title}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">

          {/* Cards: Propiedades Existentes */}
          {properties.map(prop => {
            const isAdmin = prop.admins.includes(user?.uid || '');

            return (
              <div key={prop.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden">

                {/* Badge opcional de Rol */}
                <div className={`absolute top-0 right-0 px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-bl-xl ${isAdmin ? 'bg-lof-100 text-lof-700' : 'bg-slate-100 text-slate-500'}`}>
                  {isAdmin ? strings.dashboard.roleAdmin : strings.dashboard.roleMember}
                </div>

                <div>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${isAdmin ? 'bg-lof-100 text-lof-700' : 'bg-slate-100 text-slate-600'}`}>
                    <Home size={24} />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 truncate">{prop.name}</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    {prop.allowedEmails?.length || 0} {strings.dashboard.membersCount}
                  </p>
                </div>

                <button
                  onClick={() => handleSelectProperty(prop.id)}
                  className="mt-6 w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold py-3 rounded-xl transition-colors"
                >
                  {strings.dashboard.enter} <ArrowRight size={18} />
                </button>
              </div>
            );
          })}

          {/* Card: Crear Nueva (al final: es una acción rara, no debe ocupar el mejor lugar) */}
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-6 flex flex-col justify-center items-center text-center hover:border-lof-500 transition-colors group">
            <div className="bg-slate-100 p-4 rounded-full mb-4 group-hover:bg-lof-50 transition-colors">
              <Plus className="text-slate-400 group-hover:text-lof-600" size={32} />
            </div>
            <h3 className="font-bold text-slate-700 mb-2">{strings.dashboard.createTitle}</h3>
            <form onSubmit={handleCreate} className="w-full mt-2 space-y-2">
              <input
                type="text"
                placeholder={strings.dashboard.createPlaceholder}
                value={newPropName}
                onChange={e => setNewPropName(e.target.value)}
                className="w-full text-sm p-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-lof-500 outline-none"
              />
              <button
                disabled={isCreating || !newPropName}
                className="w-full py-2 bg-lof-600 text-white rounded-lg text-sm font-bold hover:bg-lof-700 disabled:opacity-50"
              >
                {isCreating ? strings.dashboard.creating : strings.dashboard.btnCreate}
              </button>
            </form>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-12">
          {/* Sección: Mis Reservas */}
          <div>
            <div className="flex items-center gap-2 mb-6">
              <Calendar className="text-lof-600" size={24} />
              <h2 className="text-2xl font-bold text-slate-900">{mb.title}</h2>
            </div>

            {userBookings.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center">
                <p className="text-slate-500">{mb.noBookings}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* La próxima estadía, grande */}
                {bookingGroups.featured && renderFeatured(bookingGroups.featured)}

                {/* Las siguientes, compactas y con tope */}
                {bookingGroups.rest.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.1em] px-1">{mb.upcoming}</h3>
                    {(showAllUpcoming ? bookingGroups.rest : bookingGroups.rest.slice(0, MAX_UPCOMING_ROWS)).map(b => renderRow(b))}
                    {bookingGroups.rest.length > MAX_UPCOMING_ROWS && (
                      <button
                        type="button"
                        onClick={() => setShowAllUpcoming(v => !v)}
                        className="w-full py-2 text-sm font-semibold text-lof-600 hover:text-lof-700"
                      >
                        {showAllUpcoming ? mb.showLess : mb.showMore(bookingGroups.rest.length - MAX_UPCOMING_ROWS)}
                      </button>
                    )}
                  </div>
                )}

                {/* Estadías terminadas sin cierre: no se esconden en el historial */}
                {bookingGroups.toClose.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.1em] px-1">{mb.toClose}</h3>
                    {bookingGroups.toClose.map(b => renderRow(b, true))}
                  </div>
                )}

                {/* Historial: colapsado, atenuado y con tope */}
                {bookingGroups.history.length > 0 && (
                  <div>
                    {!historyForcedOpen && (
                      <button
                        type="button"
                        onClick={() => setShowHistory(v => !v)}
                        aria-expanded={historyOpen}
                        className="w-full flex items-center justify-between px-1 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700"
                      >
                        {historyOpen ? mb.hideHistory : mb.showHistory(bookingGroups.history.length)}
                        <ChevronDown size={16} className={`transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                    {historyOpen && (
                      <div className="space-y-2 mt-1">
                        {(showAllHistory ? bookingGroups.history : bookingGroups.history.slice(0, MAX_HISTORY_ROWS)).map(b => renderRow(b, true))}
                        {bookingGroups.history.length > MAX_HISTORY_ROWS && (
                          <button
                            type="button"
                            onClick={() => setShowAllHistory(v => !v)}
                            className="w-full py-2 text-sm font-semibold text-lof-600 hover:text-lof-700"
                          >
                            {showAllHistory ? mb.showLess : mb.showMore(bookingGroups.history.length - MAX_HISTORY_ROWS)}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sección: Mis Cuentas (cuotas propias, en todas mis propiedades) */}
          <div>
            <div className="flex items-center gap-2 mb-6">
              <Receipt className="text-lof-600" size={24} />
              <h2 className="text-2xl font-bold text-slate-900">{ma.title}</h2>
            </div>

            {visibleStatements.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center">
                <p className="text-slate-500">{ma.empty}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleStatements.map(s => (
                  <div key={s.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 truncate">{propertyName(s.propertyId, s.title)}</h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {s.period ? formatPeriod(s.period, language) : ''}
                        </p>
                      </div>
                      <StatementBadge state={statementState(s)} />
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 flex items-center justify-between mt-4">
                      <span className="text-xl font-bold text-slate-900 tabular-nums">{formatCLP(s.amount)}</span>
                      <button
                        onClick={() => navigate(`/property/${s.propertyId}/account`)}
                        className="flex items-center gap-1 text-sm font-semibold text-lof-600 hover:text-lof-700"
                      >
                        {ma.viewAccount} <ArrowRight size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {closingStay && (
        <StayFeedbackSheet
          key={closingStay.id}
          booking={closingStay}
          onClose={() => setClosingStay(null)}
          onSaved={() => {
            setClosingStay(null);
            loadData();
          }}
        />
      )}
    </div>
  );
};

export default PropertiesDashboard;
