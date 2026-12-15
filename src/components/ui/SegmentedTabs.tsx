interface SegmentedTabsProps<T extends string> {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

/**
 * Pestañas en píldora (Cuenta, Comunidad, Gastos). En móvil ocupan todo el ancho y se reparten
 * el espacio, así cada pestaña es un blanco táctil grande.
 */
function SegmentedTabs<T extends string>({ tabs, value, onChange, className = '' }: SegmentedTabsProps<T>) {
  return (
    <div className={`flex p-1 bg-slate-100 rounded-xl ${className}`} role="tablist">
      {tabs.map(tab => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${active
              ? 'bg-white shadow-sm text-slate-900'
              : 'text-slate-500 hover:text-slate-700'
              }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedTabs;
