import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Calendar, Wallet, MessageSquare, MoreHorizontal,
  CreditCard, Settings, Home, User as UserIcon, LogOut, Receipt,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePropertyContext } from '../../context/PropertyContext';

/**
 * Navegación inferior para móvil (dentro de una propiedad).
 * 4 destinos frecuentes + "Más" para lo secundario y administración.
 */
const BottomNav = ({ propertyId }: { propertyId: string }) => {
  const { pathname } = useLocation();
  const { logout } = useAuth();
  const { strings } = useLanguage();
  const ctx = usePropertyContext();
  const [moreOpen, setMoreOpen] = useState(false);

  const base = `/property/${propertyId}`;
  const isAdmin = !!ctx?.isAdmin;

  const isCurrent = (to: string, exact?: boolean) =>
    exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);

  // "Gastos de la casa" cuelga de "Cuenta" (y vive en "Más" para todos).
  const tabs = [
    { to: base, label: strings.nav.dashboard, icon: LayoutDashboard, active: isCurrent(base, true) },
    { to: `${base}/bookings`, label: strings.nav.bookings, icon: Calendar, active: isCurrent(`${base}/bookings`) },
    { to: `${base}/account`, label: strings.nav.account, icon: Wallet, active: isCurrent(`${base}/account`) },
    { to: `${base}/community`, label: strings.nav.community, icon: MessageSquare, active: isCurrent(`${base}/community`) },
  ];

  const moreActive =
    isCurrent(`${base}/expenses`) || isCurrent(`${base}/payments`) || isCurrent(`${base}/settings`);

  const tabClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${active ? 'text-lof-600' : 'text-slate-500'
    }`;

  const sheetLink =
    'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100';

  return (
    <>
      {/* El backdrop cierra la hoja. Queda por debajo de la barra (z-55 < z-60),
          así el botón "Más" sigue siendo clickeable y alterna sin rebotes. */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/30 z-[55]"
          onClick={() => setMoreOpen(false)}
          aria-hidden
        />
      )}

      {moreOpen && (
        <div
          role="menu"
          className="md:hidden fixed left-0 right-0 bottom-16 z-[60] mx-3 mb-2 bg-white rounded-2xl shadow-2xl border border-slate-100 p-2 animate-slide-up"
          style={{ marginBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
        >
          <Link to={`${base}/expenses`} role="menuitem" onClick={() => setMoreOpen(false)} className={sheetLink}>
            <Receipt size={18} className="text-lof-600" /> {strings.nav.houseExpenses}
          </Link>

          {isAdmin && (
            <>
              <p className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {strings.nav.adminSection}
              </p>
              <Link to={`${base}/payments`} role="menuitem" onClick={() => setMoreOpen(false)} className={sheetLink}>
                <CreditCard size={18} className="text-lof-600" /> {strings.nav.payments}
              </Link>
              <Link to={`${base}/settings`} role="menuitem" onClick={() => setMoreOpen(false)} className={sheetLink}>
                <Settings size={18} className="text-lof-600" /> {strings.nav.settings}
              </Link>
              <div className="my-1 border-t border-slate-100" />
            </>
          )}

          <Link to="/" role="menuitem" onClick={() => setMoreOpen(false)} className={sheetLink}>
            <Home size={18} className="text-slate-400" /> {strings.nav.properties}
          </Link>
          <Link to="/profile" role="menuitem" onClick={() => setMoreOpen(false)} className={sheetLink}>
            <UserIcon size={18} className="text-slate-400" /> {strings.nav.profile}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => { setMoreOpen(false); logout(); }}
            className={`${sheetLink} w-full text-left text-danger-600 hover:bg-danger-50`}
          >
            <LogOut size={18} /> {strings.nav.logout}
          </button>
        </div>
      )}

      <nav
        aria-label={strings.nav.mainNavLabel}
        className="md:hidden fixed bottom-0 inset-x-0 z-[60] bg-white border-t border-slate-200"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex h-16">
          {tabs.map(({ to, label, icon: Icon, active }) => {
            return (
              <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={tabClass(active)}>
                <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                <span>{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(o => !o)}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            className={tabClass(moreOpen || moreActive)}
          >
            <MoreHorizontal size={22} strokeWidth={moreOpen || moreActive ? 2.4 : 2} />
            <span>{strings.nav.more}</span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default BottomNav;
