import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import PropertySwitcher from './PropertySwitcher';
import { useNavItems, type NavItem } from './useNavItems';
import logo from '../../../public/images/logo.png';

/**
 * Menú lateral de escritorio (desde `lg`). En móvil y tablet la navegación es la barra inferior.
 * Un panel de administración necesita ver todas sus secciones a la vez, no un desplegable.
 */
const Sidebar = () => {
  const { strings } = useLanguage();
  const { tabs, adminItems, isAdmin, onExpenses } = useNavItems();

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${active
      ? 'bg-lof-50 text-lof-700 font-semibold'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
    }`;

  const renderItem = ({ to, label, icon: Icon, active }: NavItem) => (
    <li key={to}>
      <Link to={to} aria-current={active ? 'page' : undefined} className={itemClass(active)}>
        <Icon size={18} className={active ? 'text-lof-600' : 'text-slate-400'} />
        {label}
      </Link>
    </li>
  );

  // Un miembro solo ve "Gastos de la casa" (cuelga de Cuenta); la configuración es de admins.
  const visibleAdminItems = isAdmin ? adminItems : adminItems.filter(item => item.to.endsWith('/expenses'));

  return (
    <aside
      aria-label={strings.nav.mainNavLabel}
      className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col bg-white border-r border-slate-200"
    >
      <Link to="/" className="flex items-center h-16 px-5 flex-shrink-0">
        <img src={logo} alt="Lof App" className="h-10 w-auto -ml-2" />
      </Link>

      <div className="px-3 pb-4 flex-shrink-0">
        <PropertySwitcher fullWidth />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <ul className="space-y-1">{tabs.map(renderItem)}</ul>

        <p className="px-3 pt-6 pb-2 text-xs font-semibold text-slate-400">
          {isAdmin ? strings.nav.adminSection : strings.nav.more}
        </p>
        <ul className="space-y-1">
          {visibleAdminItems.map(item => renderItem({ ...item, active: item.active || (!isAdmin && onExpenses) }))}
        </ul>
      </nav>

      <div className="px-3 py-4 border-t border-slate-100 flex-shrink-0">
        <Link to="/" className={itemClass(false)}>
          <Home size={18} className="text-slate-400" />
          {strings.nav.properties}
        </Link>
      </div>
    </aside>
  );
};

export default Sidebar;
