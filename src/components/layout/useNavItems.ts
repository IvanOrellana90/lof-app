import { useLocation, useParams } from 'react-router-dom';
import {
  LayoutDashboard, Calendar, Wallet, MessageSquare, Receipt, Settings,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { usePropertyContext } from '../../context/PropertyContext';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}

/**
 * Destinos de la navegación dentro de una propiedad. Una sola definición para el menú lateral
 * (escritorio) y la barra inferior (móvil/tablet): antes cada uno tenía su copia.
 *
 * - `tabs`: lo que se usa a diario (4 destinos).
 * - `adminItems`: gastos y configuración. Para un miembro, "Gastos de la casa" cuelga de "Cuenta".
 */
export const useNavItems = () => {
  const { pathname } = useLocation();
  const { propertyId } = useParams();
  const { strings } = useLanguage();
  const isAdmin = !!usePropertyContext()?.isAdmin;

  const base = `/property/${propertyId}`;
  const isCurrent = (to: string, exact = false) =>
    exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);

  const onExpenses = isCurrent(`${base}/expenses`);

  const tabs: NavItem[] = [
    { to: base, label: strings.nav.dashboard, icon: LayoutDashboard, active: isCurrent(base, true) },
    { to: `${base}/bookings`, label: strings.nav.bookings, icon: Calendar, active: isCurrent(`${base}/bookings`) },
    { to: `${base}/account`, label: strings.nav.account, icon: Wallet, active: isCurrent(`${base}/account`) || (!isAdmin && onExpenses) },
    { to: `${base}/community`, label: strings.nav.community, icon: MessageSquare, active: isCurrent(`${base}/community`) },
  ];

  const adminItems: NavItem[] = [
    { to: `${base}/expenses`, label: strings.nav.houseExpenses, icon: Receipt, active: onExpenses },
    { to: `${base}/settings`, label: strings.nav.settings, icon: Settings, active: isCurrent(`${base}/settings`) },
  ];

  return { base, isAdmin, tabs, adminItems, onExpenses, isCurrent };
};
