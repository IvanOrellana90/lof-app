import { Home, Info, Receipt, Tag, Users } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCLP, formatShortDate } from '../../lib/format';
import type { Booking } from '../../services/bookingService';
import Avatar from '../../components/ui/Avatar';

export interface MemberBill {
  email: string;
  name: string;
  photoURL: string | null;
  tagName: string | null;
  sharedAmount: number;
  rentalAmount: number;
  bookings: Booking[];
}

interface MemberBillsProps {
  bills: MemberBill[];
  monthLabel: string;
  total: number;
  onEdit: (email: string) => void;
  onOpenBooking: (booking: Booking) => void;
}

/**
 * Lo que debe cada miembro en el mes (cuota de gastos comunes + estadías).
 * SOLO ADMINS: muestra nombre, correo y montos de todos. Un miembro ve lo suyo en "Mi cuenta".
 */
const MemberBills = ({ bills, monthLabel, total, onEdit, onOpenBooking }: MemberBillsProps) => {
  const { strings, language } = useLanguage();
  const e = strings.expenses;

  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 xl:sticky xl:top-20">
      <div className="flex items-center justify-between gap-3 mb-6">
        <h2 className="font-bold text-xl text-slate-800 flex items-center gap-2 capitalize">
          <Users size={22} className="text-lof-600" />
          {e.labels.monthlyPayments} {monthLabel}
        </h2>
        <div className="text-sm font-bold text-lof-700 bg-lof-50 px-4 py-2 rounded-full tabular-nums whitespace-nowrap">
          {strings.common.total}: {formatCLP(total)}
        </div>
      </div>

      {bills.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Users className="mx-auto mb-3 opacity-50" size={40} />
          <p className="font-medium">{e.noMembers}</p>
        </div>
      ) : (
        <ul className="space-y-4 xl:max-h-[800px] overflow-y-auto pr-1">
          {bills.map(bill => {
            const totalToPay = bill.sharedAmount + bill.rentalAmount;

            return (
              <li key={bill.email} className="p-5 bg-white rounded-2xl border border-slate-200 hover:border-lof-100 hover:shadow-md transition-all">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Avatar src={bill.photoURL} name={bill.name} size="lg" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{bill.name}</p>
                      <p className="text-xs text-slate-500 truncate">{bill.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEdit(bill.email)}
                    className="text-lof-600 hover:text-lof-700 text-sm font-semibold px-3 py-1.5 hover:bg-lof-50 rounded-lg transition-all flex-shrink-0"
                  >
                    {strings.common.edit}
                  </button>
                </div>

                {bill.tagName && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-lof-700 bg-lof-50 px-3 py-1.5 rounded-full mb-4">
                    <Tag size={12} /> {bill.tagName}
                  </span>
                )}

                <div className="space-y-3 bg-slate-50 rounded-xl p-4 border border-slate-100">
                  {bill.sharedAmount > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-slate-600 flex items-center gap-2">
                        <Receipt size={14} className="text-lof-500" /> {e.commonExpenses}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatCLP(bill.sharedAmount)}</span>
                    </div>
                  )}

                  {bill.rentalAmount > 0 && (
                    <>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 flex items-center gap-2">
                          <Home size={14} className="text-lof-500" /> {strings.nav.bookings} ({bill.bookings.length})
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">{formatCLP(bill.rentalAmount)}</span>
                      </div>

                      <ul className="ml-6 space-y-1">
                        {bill.bookings.map(booking => (
                          <li key={booking.id}>
                            <button
                              type="button"
                              onClick={() => onOpenBooking(booking)}
                              className="w-full flex justify-between items-center text-xs text-slate-500 hover:text-lof-600 hover:bg-white p-1 rounded transition-colors group/item"
                            >
                              <span className="flex items-center gap-1">
                                {formatShortDate(booking.startDate, language)} – {formatShortDate(booking.endDate, language)}
                                <Info size={10} className="opacity-0 group-hover/item:opacity-100 group-focus-visible/item:opacity-100" />
                              </span>
                              <span className="font-medium tabular-nums">{formatCLP(booking.totalCost || 0)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                  <div className="flex justify-between items-center pt-3 border-t-2 border-slate-200">
                    <span className="text-sm font-bold text-slate-700 uppercase">{e.labels.totalFor} {monthLabel}</span>
                    <span className="font-bold text-2xl text-lof-600 tabular-nums">{formatCLP(totalToPay)}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default MemberBills;
