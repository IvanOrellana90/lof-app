import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { usePropertyContext } from '../context/PropertyContext';
import MyAccount from '../features/account/MyAccount';
import Collections from '../features/account/Collections';

type Tab = 'mine' | 'collections';

/**
 * Cuenta de la propiedad.
 *  - Miembro: solo "Mi cuenta" (lo suyo, nada de los demás).
 *  - Admin: "Mi cuenta" + "Cobranza" (estado de todos los miembros).
 * La pestaña vive en la URL (?tab=collections) para poder enlazarla desde la Home.
 */
const Account = () => {
  const { strings } = useLanguage();
  const ctx = usePropertyContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const a = strings.account;

  const isAdmin = !!ctx?.isAdmin;
  // Un miembro nunca ve la pestaña de cobranza, aunque edite la URL.
  const tab: Tab = isAdmin && searchParams.get('tab') === 'collections' ? 'collections' : 'mine';

  const selectTab = (next: Tab) => {
    setSearchParams(next === 'mine' ? {} : { tab: next }, { replace: true });
  };

  const tabClass = (active: boolean) =>
    `px-4 py-2 rounded-lg text-sm font-semibold transition-all ${active
      ? 'bg-white shadow-sm text-slate-900'
      : 'text-slate-500 hover:text-slate-700'
    }`;

  return (
    <div className="px-4 py-6 md:py-8 pb-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">{a.title}</h1>
          <p className="text-slate-600 mt-1">{a.subtitle}</p>
        </div>

        {isAdmin && (
          <div className="flex p-1 bg-slate-100 rounded-xl self-start" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => selectTab('mine')} className={tabClass(tab === 'mine')}>
              {a.tabMine}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'collections'} onClick={() => selectTab('collections')} className={tabClass(tab === 'collections')}>
              {a.tabCollections}
            </button>
          </div>
        )}
      </div>

      {tab === 'collections' ? <Collections /> : <MyAccount />}
    </div>
  );
};

export default Account;
