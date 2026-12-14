import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Phone, MessageCircle, Pencil, Trash2, BookUser } from 'lucide-react';

import { useLanguage } from '../context/LanguageContext';
import { usePropertyContext } from '../context/PropertyContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useConfirmation } from '../hooks/useConfirmation';
import {
  getContacts,
  createContact,
  updateContact,
  deleteContact,
  type ContactInput,
  type PropertyContact,
} from '../services/contactsService';
import ContactFormSheet from '../features/contacts/ContactFormSheet';
import { CATEGORY_ICONS, CATEGORY_ORDER, telHref, whatsappHref } from '../features/contacts/contactUtils';

/**
 * Contactos útiles de la propiedad (lavandería, gasfíter, médico…).
 * Todos los miembros los ven y los llaman con un toque; solo los admins los editan.
 */
const Contacts = () => {
  const { propertyId } = useParams<{ propertyId: string }>();
  const { strings } = useLanguage();
  const c = strings.contacts;
  const isAdmin = !!usePropertyContext()?.isAdmin;

  const { data, reload } = useAsyncData<PropertyContact[]>(
    () => (propertyId ? getContacts(propertyId) : Promise.resolve([])),
    [propertyId]
  );

  // `undefined` = cerrado, `null` = alta nueva, objeto = edición.
  const [editing, setEditing] = useState<PropertyContact | null | undefined>(undefined);
  const { ask, modal } = useConfirmation();

  const groups = useMemo(
    () =>
      CATEGORY_ORDER
        .map(category => ({ category, items: (data ?? []).filter(item => item.category === category) }))
        .filter(group => group.items.length > 0),
    [data]
  );

  const handleSave = async (input: ContactInput) => {
    if (!propertyId) return;
    const { success } = editing
      ? await updateContact(editing.id, input)
      : await createContact(propertyId, input);

    if (success) {
      toast.success(c.saved);
      setEditing(undefined);
      reload();
    } else {
      toast.error(c.saveError);
    }
  };

  const handleDelete = (contact: PropertyContact) => {
    ask({
      title: c.confirmDelete,
      description: contact.name,
      type: 'danger',
      confirmLabel: strings.common.delete,
      onConfirm: async () => {
        const { success } = await deleteContact(contact.id);
        if (success) {
          toast.success(c.deleted);
          reload();
        } else {
          toast.error(c.saveError);
        }
      },
    });
  };

  const iconButton =
    'p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors';

  return (
    <div className="px-4 py-6 md:py-8 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl text-slate-900">{c.title}</h1>
          <p className="text-slate-600 mt-1">{c.subtitle}</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold text-sm transition-colors self-start"
          >
            <Plus size={16} /> {c.add}
          </button>
        )}
      </div>

      {data === undefined ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-2xl bg-slate-200/60 animate-pulse" />)}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <BookUser className="mx-auto mb-3 text-slate-300" size={40} />
          <p className="font-semibold text-slate-700">{c.empty}</p>
          <p className="text-sm text-slate-500 mt-1">{isAdmin ? c.emptyAdmin : c.emptyMember}</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(({ category, items }) => {
            const Icon = CATEGORY_ICONS[category];
            return (
              <section key={category} aria-labelledby={`cat-${category}`}>
                <h2 id={`cat-${category}`} className="flex items-center gap-2 text-lg font-bold text-slate-800 mb-3">
                  <Icon size={18} className="text-lof-600" /> {c.categories[category]}
                </h2>
                <ul className="grid gap-3 md:grid-cols-2">
                  {items.map(contact => (
                    <li key={contact.id} className="bg-white rounded-2xl border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{contact.name}</p>
                          <p className="text-sm text-slate-600 tabular-nums">{contact.phone}</p>
                        </div>
                        {isAdmin && (
                          <div className="flex flex-shrink-0 -mr-1 -mt-1">
                            <button type="button" onClick={() => setEditing(contact)} aria-label={`${strings.common.edit}: ${contact.name}`} className={iconButton}>
                              <Pencil size={16} />
                            </button>
                            <button type="button" onClick={() => handleDelete(contact)} aria-label={`${strings.common.delete}: ${contact.name}`} className={`${iconButton} hover:text-danger-600`}>
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </div>

                      {contact.notes && <p className="text-sm text-slate-500 mt-2 whitespace-pre-line">{contact.notes}</p>}

                      <div className="grid grid-cols-2 gap-2 mt-4">
                        <a
                          href={telHref(contact.phone)}
                          className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lof-50 text-lof-700 hover:bg-lof-100 text-sm font-semibold transition-colors"
                        >
                          <Phone size={16} /> {c.call}
                        </a>
                        <a
                          href={whatsappHref(contact.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-success-50 text-success-700 hover:bg-success-100 text-sm font-semibold transition-colors"
                        >
                          <MessageCircle size={16} /> {c.whatsapp}
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {editing !== undefined && (
        <ContactFormSheet
          key={editing?.id ?? 'new'}
          initial={editing ?? undefined}
          onClose={() => setEditing(undefined)}
          onSave={handleSave}
        />
      )}
      {modal}
    </div>
  );
};

export default Contacts;
