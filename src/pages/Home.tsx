import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePropertyContext } from '../context/PropertyContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { getBookings, type Booking } from '../services/bookingService';
import { getMemberStatements, getPropertyStatements } from '../services/paymentsService';
import { currentPeriod } from '../lib/format';
import type { PaymentRecord } from '../types';

import HouseStatus from '../features/dashboard/HouseStatus';
import AttentionCard from '../features/dashboard/AttentionCard';
import PinnedTopics from '../features/dashboard/PinnedTopics';
import BankCard from '../features/dashboard/BankCard';
import PricingRules from '../features/dashboard/PricingRules';

/**
 * Home de la propiedad.
 * Antes: 4-5 cards de "accesos directos" que duplicaban el navbar y no informaban nada.
 * Ahora: estado de la casa (hero) → lo que requiere atención → contexto de apoyo.
 * La navegación vive en el Navbar / barra inferior.
 */
const Home = () => {
  const { propertyId } = useParams();
  const { user } = useAuth();
  const { strings } = useLanguage();
  const propertyCtx = usePropertyContext();

  const propertyName = propertyCtx?.property?.name || 'el Lof';
  const isAdmin = !!propertyCtx?.isAdmin;
  const email = user?.email;

  // Una única consulta de reservas para HouseStatus y AttentionCard.
  const { data: bookings, loading: loadingBookings, reload: reloadBookings } = useAsyncData<Booking[]>(
    () => (propertyId ? getBookings(propertyId) : Promise.resolve([])),
    [propertyId]
  );

  // Dinero: SOLO las cuotas propias (un miembro no puede leer las de otros).
  const { data: myStatements } = useAsyncData<PaymentRecord[]>(
    () => (propertyId && email ? getMemberStatements(propertyId, email) : Promise.resolve([])),
    [propertyId, email]
  );

  // Un admin además cuenta cuántos avisos de pago del mes esperan su confirmación.
  const { data: monthStatements } = useAsyncData<PaymentRecord[]>(
    () => (propertyId && isAdmin ? getPropertyStatements(propertyId, currentPeriod()) : Promise.resolve([])),
    [propertyId, isAdmin]
  );
  const paymentsToConfirm = isAdmin
    ? (monthStatements ?? []).filter(s => !s.paidDate && !!s.reportedPaidAt).length
    : 0;

  return (
    <div className="px-4 py-6 md:py-8 pb-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
          {strings.common.welcomeTitle}
        </h1>
        <p className="text-slate-600 mt-1">
          {strings.common.welcomeSubtitle(propertyName)}
        </p>
      </div>

      {/* En móvil el orden del DOM es el orden de lectura:
          estado → atención → comunidad → datos de pago → tarifas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="space-y-6">
          <HouseStatus bookings={bookings ?? []} loading={loadingBookings && bookings === undefined} />
          {bookings !== undefined && (
            <AttentionCard
              bookings={bookings}
              isAdmin={isAdmin}
              myStatements={myStatements ?? []}
              paymentsToConfirm={paymentsToConfirm}
              onBookingUpdated={reloadBookings}
            />
          )}
        </div>

        <div className="space-y-6">
          <PinnedTopics />
          <BankCard />
          <PricingRules />
        </div>
      </div>
    </div>
  );
};

export default Home;
