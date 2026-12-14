import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import BottomSheet from '../../components/ui/BottomSheet';
import { useLanguage } from '../../context/LanguageContext';
import type { ContactCategory, ContactInput } from '../../services/contactsService';
import { CATEGORY_ORDER, isValidPhone } from './contactUtils';

interface ContactFormSheetProps {
  /** Contacto a editar; undefined = nuevo. */
  initial?: ContactInput;
  onClose: () => void;
  onSave: (input: ContactInput) => Promise<void>;
}

const field =
  'mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-lof-500 focus:outline-none focus:ring-2 focus:ring-lof-500/30';

/** Alta y edición de un contacto. Montar solo cuando se necesita (con `key`) para partir de cero. */
const ContactFormSheet = ({ initial, onClose, onSave }: ContactFormSheetProps) => {
  const { strings } = useLanguage();
  const c = strings.contacts;

  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<ContactCategory>(initial?.category ?? 'other');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const nameError = name.trim() === '' ? c.validationName : null;
  const phoneError = !isValidPhone(phone) ? c.validationPhone : null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (nameError || phoneError) return;

    setSaving(true);
    try {
      await onSave({ name: name.trim(), category, phone: phone.trim(), notes: notes.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={saving}
      size="md"
      title={initial ? c.editTitle : c.newTitle}
      footer={
        <button
          type="submit"
          form="contact-form"
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 py-3 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold transition-colors disabled:opacity-60"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {c.save}
        </button>
      }
    >
      <form id="contact-form" onSubmit={submit} className="space-y-4" noValidate>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">{c.category}</span>
          <select value={category} onChange={e => setCategory(e.target.value as ContactCategory)} className={field}>
            {CATEGORY_ORDER.map(key => (
              <option key={key} value={key}>{c.categories[key]}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-slate-700">{c.name}</span>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={c.namePlaceholder}
            className={field}
            aria-invalid={touched && !!nameError}
          />
          {touched && nameError && <span className="text-sm text-danger-600">{nameError}</span>}
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-slate-700">{c.phone}</span>
          <input
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder={c.phonePlaceholder}
            className={field}
            aria-invalid={touched && !!phoneError}
          />
          {touched && phoneError && <span className="text-sm text-danger-600">{phoneError}</span>}
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-slate-700">{c.notes}</span>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            maxLength={300}
            placeholder={c.notesPlaceholder}
            className={field}
          />
        </label>
      </form>
    </BottomSheet>
  );
};

export default ContactFormSheet;
