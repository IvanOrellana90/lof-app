import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Calendar, ChevronRight } from 'lucide-react';
import type { Booking } from '../../services/bookingService';
import { useLanguage } from '../../context/LanguageContext';
import { daysFromToday, formatShortDate } from '../../lib/format';
import BookingDetailModal from '../../components/BookingDetailModal';

interface HouseStatusProps {
  bookings: Booking[];
  loading: boolean;
}

/**
 * Hero de la Home: responde "¿está libre la casa? ¿quién la usa? ¿cuándo?".
 * Es presentacional: recibe las reservas desde la Home (una sola consulta).
 */
const HouseStatus = ({ bookings, loading }: HouseStatusProps) => {
  const { strings, language } = useLanguage();
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const t = strings.houseStatus;

  const { current, upcoming } = useMemo(() => {
    const confirmed = bookings.filter(b => b.status === 'confirmed');

    const current = confirmed.find(
      b => daysFromToday(b.startDate) <= 0 && daysFromToday(b.endDate) >= 0
    ) ?? null;

    const upcoming = confirmed
      .filter(b => daysFromToday(b.startDate) > 0)
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
      .slice(0, 3);

    return { current, upcoming };
  }, [bookings]);

  const relativeDay = (date: Date) => {
    const days = daysFromToday(date);
    if (days === 0) return t.today;
    if (days === 1) return t.tomorrow;
    return t.inDays(days);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6" aria-busy="true">
        <div className="animate-pulse space-y-3">
          <div className="h-3 bg-slate-200 rounded w-1/3" />
          <div className="h-8 bg-slate-200 rounded w-1/2" />
          <div className="h-4 bg-slate-200 rounded w-2/3" />
          <div className="h-11 bg-slate-200 rounded-xl mt-4" />
        </div>
      </div>
    );
  }

  const subline = current
    ? `${current.userName} · ${t.until(formatShortDate(current.endDate, language))}`
    : upcoming[0]
      ? t.freeUntil(formatShortDate(upcoming[0].startDate, language))
      : strings.home.nobodyHome;

  // Estado: disponible = success; ocupada = brasa (el punto naranja del logo: "pasa ahora").
  const tone = current
    ? { bg: 'bg-ember-400/10', dot: 'bg-ember-500' }
    : { bg: 'bg-success-50', dot: 'bg-success-500' };

  const headerContent = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {strings.home.houseStatusTitle}
      </p>
      <div className="mt-1 flex items-center gap-2.5">
        <span className="relative flex h-3 w-3">
          {current && (
            <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping ${tone.dot}`} />
          )}
          <span className={`relative inline-flex h-3 w-3 rounded-full ${tone.dot}`} />
        </span>
        <h2 className="font-display text-3xl text-slate-900">
          {current ? t.occupied : t.available}
        </h2>
      </div>
      <p className="text-sm text-slate-600 mt-1 flex items-center gap-1">
        <span className="truncate">{subline}</span>
        {current && <ChevronRight size={14} className="flex-shrink-0 text-slate-400" />}
      </p>
    </>
  );

  const headerClass = `w-full text-left px-6 py-5 ${tone.bg}`;

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {current ? (
        <button
          type="button"
          onClick={() => setSelectedBooking(current)}
          className={`${headerClass} block hover:brightness-95 transition`}
        >
          {headerContent}
        </button>
      ) : (
        <div className={headerClass}>{headerContent}</div>
      )}

      {upcoming.length > 0 && (
        <div className="px-6 pt-5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
            {t.upcomingBookings}
          </h3>
          <ul className="space-y-2">
            {upcoming.map(booking => (
              <li key={booking.id}>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(booking)}
                  className="w-full flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100 hover:border-lof-200 hover:bg-white transition-all text-left group"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 bg-lof-100 rounded-full flex items-center justify-center flex-shrink-0 group-hover:bg-lof-600 transition-colors">
                      <Calendar size={14} className="text-lof-600 group-hover:text-white" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-800 truncate">{booking.userName}</span>
                      <span className="block text-xs text-slate-500">
                        {formatShortDate(booking.startDate, language)} – {formatShortDate(booking.endDate, language)}
                      </span>
                    </span>
                  </span>
                  <span className="text-xs font-medium text-lof-600 bg-lof-50 px-2 py-1 rounded flex-shrink-0">
                    {relativeDay(booking.startDate)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="p-6">
        <Link
          to="bookings"
          className="w-full flex items-center justify-center gap-2 bg-lof-600 hover:bg-lof-700 text-white py-3 px-4 rounded-xl font-semibold transition-all shadow-lg shadow-lof-500/20"
        >
          <CalendarPlus size={20} />
          {strings.home.btnNewBooking}
        </Link>
      </div>

      {selectedBooking && (
        <BookingDetailModal booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
      )}
    </section>
  );
};

export default HouseStatus;
