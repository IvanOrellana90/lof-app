import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import TopicsBoard from '../features/community/TopicsBoard';
import ContactsSection from '../features/contacts/ContactsSection';

type Tab = 'topics' | 'contacts';

/**
 * Comunidad: lo que se conversa (temas) y a quién llamar (contactos).
 * La pestaña vive en la URL (?tab=contacts) para poder enlazarla.
 */
const Community = () => {
  const { strings } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const c = strings.community;

  const tab: Tab = searchParams.get('tab') === 'contacts' ? 'contacts' : 'topics';

  const selectTab = (next: Tab) => {
    setSearchParams(next === 'topics' ? {} : { tab: next }, { replace: true });
  };

  const tabClass = (active: boolean) =>
    `px-4 py-2 rounded-lg text-sm font-semibold transition-all ${active
      ? 'bg-white shadow-sm text-slate-900'
      : 'text-slate-500 hover:text-slate-700'
    }`;

  return (
    <div className="px-4 py-6 md:py-8 pb-24">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl text-slate-900">{c.title}</h1>
          <p className="text-slate-600 mt-1">{c.subtitle}</p>
        </div>

        <div className="flex p-1 bg-slate-100 rounded-xl self-start" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'topics'} onClick={() => selectTab('topics')} className={tabClass(tab === 'topics')}>
            {c.tabTopics}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'contacts'} onClick={() => selectTab('contacts')} className={tabClass(tab === 'contacts')}>
            {c.tabContacts}
          </button>
        </div>
      </div>

      {tab === 'contacts' ? <ContactsSection /> : <TopicsBoard />}
    </div>
  );
};

export default Community;
