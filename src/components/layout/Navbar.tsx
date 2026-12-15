import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Home, LogOut, User as UserIcon, Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNotifications } from '../../context/NotificationContext';
import { useClickOutside } from '../../hooks/useClickOutside';
import Avatar from '../ui/Avatar';
import NotificationItem from '../ui/NotificationItem';
import PropertySwitcher from './PropertySwitcher';
import BottomNav from './BottomNav';
import logo from '../../../public/images/logo.png';

const Navbar = () => {
  const { pathname } = useLocation();
  const { propertyId } = useParams();
  const { user, logout } = useAuth();
  const { strings } = useLanguage();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useClickOutside(profileRef, () => setIsProfileOpen(false), isProfileOpen);
  useClickOutside(notifRef, () => setIsNotificationsOpen(false), isNotificationsOpen);

  const isInsideProperty = !!propertyId;

  const linkClass = (active: boolean) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all ${active
      ? 'text-lof-600 bg-lof-50 font-bold'
      : 'text-slate-600 hover:text-lof-600 hover:bg-slate-50 font-medium'
    }`;

  return (
    <>
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4">
          <div className={`flex justify-between items-center gap-3 h-16 ${isInsideProperty ? 'lg:h-14' : ''}`}>

            {/* Izquierda: logo + (selector de propiedad) */}
            <div className={`flex items-center gap-3 min-w-0 ${isInsideProperty ? 'lg:hidden' : ''}`}>
              {/* En móvil, dentro de una propiedad el espacio es para el selector */}
              <Link to="/" className={`flex-shrink-0 ${isInsideProperty ? 'hidden sm:block' : ''}`}>
                <img src={logo} alt="Lof App" className="h-10 w-auto" />
              </Link>
              {isInsideProperty && <PropertySwitcher />}
            </div>

            {/* Fuera de una propiedad hay un solo atajo; dentro, la navegación vive en
                el menú lateral (escritorio) y la barra inferior (móvil/tablet). */}
            {!isInsideProperty && (
              <div className="hidden md:flex items-center gap-1">
                <Link to="/" className={linkClass(pathname === '/')}>
                  <Home size={16} /> {strings.nav.properties}
                </Link>
              </div>
            )}

            {/* Derecha: notificaciones + perfil */}
            <div className="flex items-center gap-1 sm:gap-3 flex-shrink-0 ml-auto">

              {/* Notificaciones */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen(o => !o)}
                  aria-label={strings.nav.notificationsLabel}
                  aria-expanded={isNotificationsOpen}
                  className={`p-2 rounded-full transition-all relative ${isNotificationsOpen ? 'bg-slate-100 text-lof-600' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  <Bell size={22} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-danger-500 text-[10px] font-bold text-white border-2 border-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {isNotificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-slate-100 overflow-hidden animate-fade-in-down max-h-[400px] flex flex-col">
                    <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                      <h3 className="text-sm font-bold text-slate-800">{strings.notifications.title}</h3>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllAsRead()}
                          className="text-xs text-lof-600 hover:underline flex items-center gap-1 font-medium"
                        >
                          <CheckCheck size={14} /> {strings.notifications.markAllAsRead}
                        </button>
                      )}
                    </div>

                    <div className="overflow-y-auto">
                      {notifications.length > 0 ? (
                        notifications.map(n => (
                          <NotificationItem key={n.id} notification={n} onMarkAsRead={markAsRead} />
                        ))
                      ) : (
                        <div className="px-4 py-8 text-center">
                          <p className="text-sm text-slate-400">{strings.notifications.empty}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Perfil */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setIsProfileOpen(o => !o)}
                  aria-label={strings.nav.userMenuLabel}
                  aria-expanded={isProfileOpen}
                  className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-lof-500 rounded-full hover:opacity-80 transition-opacity"
                >
                  <Avatar src={user?.photoURL} name={user?.displayName || 'U'} size="md" />
                </button>

                {isProfileOpen && (
                  <div role="menu" className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-100 py-1 animate-fade-in-down">
                    <div className="px-4 py-3 border-b border-slate-50">
                      <p className="text-sm font-bold text-slate-800 truncate">{user?.displayName}</p>
                      <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    </div>

                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-lof-600"
                    >
                      <UserIcon size={16} /> {strings.nav.profile}
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        logout();
                        setIsProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-danger-600 hover:bg-danger-50 text-left border-t border-slate-50 mt-1"
                    >
                      <LogOut size={16} /> {strings.nav.logout}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Navegación inferior (solo móvil, solo dentro de una propiedad) */}
      {isInsideProperty && <BottomNav />}
    </>
  );
};

export default Navbar;
