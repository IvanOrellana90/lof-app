import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createProperty, getUserProperties, type Property } from '../services/propertyService';
import { getUserBookings, type Booking } from '../services/bookingService';
import { getUserStatements } from '../services/paymentsService';
import { Plus, Home, Loader2, ArrowRight, Calendar, Edit2, Receipt, Wallet, CalendarCheck, CheckCircle2, MessageSquareHeart } from 'lucide-react';
import { canCloseStay } from '../features/bookings/stay';
import StayFeedbackSheet from '../features/bookings/StayFeedbackSheet';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { toast } from 'sonner';
import { useLanguage } from '../context/LanguageContext';
import { currentPeriod, daysFromToday, formatCLP, formatPeriod, formatShortDate } from '../lib/format';
import type { PaymentRecord } from '../types';
import { statementState } from '../features/account/statement';
import StatementBadge from '../features/account/StatementBadge';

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

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="animate-spin text-lof-600" /></div>;

  const ma = strings.dashboard.myAccounts;

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-4xl mx-auto">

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
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${isAdmin ? 'bg-lof-100 text-lof-700' : 'bg-purple-100 text-purple-600'}`}>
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
              <h2 className="text-2xl font-bold text-slate-900">{strings.dashboard.myBookings.title}</h2>
            </div>

            {userBookings.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center">
                <p className="text-slate-500">{strings.dashboard.myBookings.noBookings}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {userBookings.map(booking => {
                  const isPending = booking.status === 'pending';
                  const isRejected = booking.status === 'rejected';

                  let statusBadge = 'bg-success-100 text-success-700';
                  let statusText = strings.bookings.statusConfirmed;

                  if (isPending) {
                    statusBadge = 'bg-warning-100 text-warning-700';
                    statusText = strings.bookings.statusPending;
                  } else if (isRejected) {
                    statusBadge = 'bg-danger-100 text-danger-700';
                    statusText = strings.bookings.statusRejected;
                  }

                  return (
                    <div key={booking.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h4 className="font-bold text-slate-900">{booking.propertyName}</h4>
                          <div className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase mt-1 ${statusBadge}`}>
                            {statusText}
                          </div>
                        </div>
                        <button
                          onClick={() => handleEditBooking(booking.propertyId, booking.id)}
                          className="p-2 text-lof-600 hover:bg-lof-50 rounded-lg transition-colors"
                          title={strings.dashboard.myBookings.editBooking}
                          aria-label={strings.dashboard.myBookings.editBooking}
                        >
                          <Edit2 size={18} />
                        </button>
                      </div>

                      <div className="flex items-center gap-4 text-sm text-slate-600">
                        <div className="flex flex-col">
                          <span className="text-[10px] uppercase font-bold text-slate-400">{strings.bookings.checkIn}</span>
                          <span className="font-medium">{format(booking.startDate, 'dd MMM yyyy', { locale: language === 'es' ? es : undefined })}</span>
                        </div>
                        <ArrowRight size={14} className="text-slate-300" />
                        <div className="flex flex-col">
                          <span className="text-[10px] uppercase font-bold text-slate-400">{strings.bookings.checkOut}</span>
                          <span className="font-medium">{format(booking.endDate, 'dd MMM yyyy', { locale: language === 'es' ? es : undefined })}</span>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-slate-50 flex justify-between items-center text-sm">
                        <span className="text-slate-500">{booking.adults} {strings.bookings.adultsLabel}, {booking.children} {strings.bookings.childrenLabel}</span>
                        <span className="font-bold text-lof-600">{formatCLP(booking.totalCost)}</span>
                      </div>

                      {canCloseStay(booking, user?.uid) && (
                        <button
                          type="button"
                          onClick={() => setClosingStay(booking)}
                          className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lof-600 hover:bg-lof-700 text-white text-sm font-bold transition-colors"
                        >
                          <MessageSquareHeart size={16} /> {strings.stay.cta}
                        </button>
                      )}
                      {booking.feedback && (
                        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-success-700">
                          <CheckCircle2 size={14} /> {strings.stay.closed}
                        </p>
                      )}
                    </div>
                  );
                })}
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
