import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../../context/LanguageContext';
import { formatCLP } from '../../lib/format';
import type { MemberTag } from '../../services/expensesService';
import BottomSheet from '../../components/ui/BottomSheet';

export interface NewTag {
  name: string;
  sharePercentage: number;
  fixedFee: number;
  color: string;
}

const inputClass =
  'w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-lof-500';

interface TagsSheetProps {
  tags: MemberTag[];
  onClose: () => void;
  /** Resuelve true si se creó (la hoja limpia el formulario). */
  onCreate: (tag: NewTag) => Promise<boolean>;
  onDelete: (id: string) => void;
}

const emptyTag = (): NewTag => ({ name: '', sharePercentage: 0, fixedFee: 0, color: 'blue' });

/** Gestión de tags de miembros: % variable + cuota fija. Solo admins. */
const TagsSheet = ({ tags, onClose, onCreate, onDelete }: TagsSheetProps) => {
  const { strings } = useLanguage();
  const e = strings.expenses;
  const [draft, setDraft] = useState<NewTag>(emptyTag);

  const create = async () => {
    if (!draft.name.trim()) return;
    if (draft.sharePercentage < 0 || draft.sharePercentage > 100) {
      toast.error(e.validationPercentage);
      return;
    }
    if (await onCreate({ ...draft, name: draft.name.trim() })) setDraft(emptyTag());
  };

  return (
    <BottomSheet open onClose={onClose} size="md" title={e.tagsTitle}>
      <div className="space-y-4 pb-4">
        <div className="bg-slate-50 p-4 rounded-xl space-y-3">
          <label className="block text-sm font-medium text-slate-700">{e.newTag}</label>
          <input
            type="text"
            placeholder={e.tagNamePlaceholder}
            value={draft.name}
            onChange={ev => setDraft({ ...draft, name: ev.target.value })}
            className={inputClass}
          />
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-xs text-slate-500 mb-1 block">{e.variablePct}</label>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="%"
                value={draft.sharePercentage || ''}
                onChange={ev => setDraft({ ...draft, sharePercentage: Number(ev.target.value) })}
                className={inputClass}
              />
            </div>
            <div className="flex-1">
              <label className="text-xs text-slate-500 mb-1 block">{e.fixedFee}</label>
              <input
                type="number"
                min="0"
                placeholder="$"
                value={draft.fixedFee || ''}
                onChange={ev => setDraft({ ...draft, fixedFee: Number(ev.target.value) })}
                className={inputClass}
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={create}
                disabled={!draft.name.trim()}
                className="h-[38px] px-4 bg-lof-600 text-white rounded-lg hover:bg-lof-700 disabled:opacity-50 font-medium text-sm"
              >
                {strings.common.add}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="block text-sm font-medium text-slate-700">{e.existingTags}</p>
          {tags.length === 0 ? (
            <p className="text-sm text-slate-400 italic">{e.noTags}</p>
          ) : (
            <ul className="space-y-2">
              {tags.map(tag => (
                <li key={tag.id} className="flex justify-between items-center p-3 border border-slate-100 rounded-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-3 h-3 rounded-full bg-lof-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">{tag.name}</p>
                      <p className="text-xs text-slate-500">
                        {tag.sharePercentage}% {e.variable}
                        {tag.fixedFee ? ` + ${formatCLP(tag.fixedFee)} ${e.fixed}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(tag.id)}
                    title={strings.common.delete}
                    aria-label={strings.common.delete}
                    className="text-slate-400 hover:text-danger-600 hover:bg-danger-50 p-2 rounded-lg flex-shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </BottomSheet>
  );
};

export default TagsSheet;
