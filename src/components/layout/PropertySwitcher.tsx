import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Home, LayoutGrid } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePropertyContext } from '../../context/PropertyContext';
import { getUserProperties, type Property } from '../../services/propertyService';
import { useClickOutside } from '../../hooks/useClickOutside';

/**
 * Muestra en qué propiedad estás y permite cambiar sin volver al listado.
 * Solo se renderiza dentro de una propiedad.
 */
const PropertySwitcher = ({ fullWidth = false }: { fullWidth?: boolean }) => {
  const ctx = usePropertyContext();
  const { user } = useAuth();
  const { strings } = useLanguage();
  const [open, setOpen] = useState(false);
  const [properties, setProperties] = useState<Property[] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useClickOutside(containerRef, () => setOpen(false), open);

  // Carga perezosa: solo al abrir por primera vez.
  useEffect(() => {
    if (!open || properties || !user) return;
    let cancelled = false;
    getUserProperties(user.uid, user.email).then(list => {
      if (!cancelled) setProperties(list);
    });
    return () => {
      cancelled = true;
    };
  }, [open, properties, user]);

  if (!ctx) return null;
  const currentId = ctx.property?.id;

  return (
    <div className={`relative min-w-0 ${fullWidth ? 'w-full' : ''}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={strings.nav.switchProperty}
        className={`flex items-center gap-2 ${fullWidth ? 'w-full py-2.5' : 'max-w-[11rem] sm:max-w-xs py-1.5'} px-3 rounded-lg border text-sm font-semibold transition-colors ${open
          ? 'bg-lof-50 border-lof-100 text-lof-700'
          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
          }`}
      >
        <Home size={16} className="text-lof-600 flex-shrink-0" />
        {ctx.loading && !ctx.property ? (
          <span className="h-4 w-20 rounded bg-slate-200 animate-pulse" />
        ) : (
          <span className="truncate">{ctx.property?.name ?? '—'}</span>
        )}
        <ChevronDown size={14} className={`${fullWidth ? 'ml-auto' : ''} flex-shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute left-0 mt-2 ${fullWidth ? 'w-full' : 'w-64'} bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-50 animate-fade-in-down`}
        >
          <p className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {strings.nav.switchProperty}
          </p>

          <div className="max-h-64 overflow-y-auto">
            {properties === null ? (
              <div className="px-4 py-3 space-y-2" aria-hidden>
                <div className="h-4 w-3/4 rounded bg-slate-100 animate-pulse" />
                <div className="h-4 w-1/2 rounded bg-slate-100 animate-pulse" />
              </div>
            ) : (
              properties.map(p => (
                <Link
                  key={p.id}
                  to={`/property/${p.id}`}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={`flex items-center justify-between gap-2 px-4 py-2 text-sm hover:bg-slate-50 ${p.id === currentId ? 'font-bold text-lof-700' : 'text-slate-700'}`}
                >
                  <span className="truncate">{p.name}</span>
                  {p.id === currentId && <Check size={16} className="flex-shrink-0 text-lof-600" />}
                </Link>
              ))
            )}
          </div>

          <Link
            to="/"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 border-t border-slate-100 mt-1"
          >
            <LayoutGrid size={16} className="text-slate-400" />
            {strings.nav.allProperties}
          </Link>
        </div>
      )}
    </div>
  );
};

export default PropertySwitcher;
