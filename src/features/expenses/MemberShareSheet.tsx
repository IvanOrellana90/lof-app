import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCLP } from '../../lib/format';
import type { MemberTag } from '../../services/expensesService';
import BottomSheet from '../../components/ui/BottomSheet';

export interface ShareDraft {
  useTag: boolean;
  tagId: string;
  customAmount: string;
}

interface MemberShareSheetProps {
  memberName: string;
  tags: MemberTag[];
  initial: ShareDraft;
  onClose: () => void;
  onSave: (draft: ShareDraft) => Promise<void>;
}

/** Cómo se calcula la cuota de un miembro: por tag (% + cuota fija) o con un monto fijo manual. */
const MemberShareSheet = ({ memberName, tags, initial, onClose, onSave }: MemberShareSheetProps) => {
  const { strings } = useLanguage();
  const e = strings.expenses;
  const [draft, setDraft] = useState<ShareDraft>(initial);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  const segment = (active: boolean) =>
    `flex-1 py-2 text-sm font-medium rounded-lg transition-all ${active ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`;

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={saving}
      size="md"
      title={e.editShareTitle}
      description={memberName}
      footer={
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 py-3 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold transition-all disabled:opacity-60"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {e.saveShareBtn}
        </button>
      }
    >
      <div className="space-y-5 pb-2">
        <div className="flex p-1 bg-slate-100 rounded-xl" role="radiogroup">
          <button type="button" role="radio" aria-checked={draft.useTag} className={segment(draft.useTag)} onClick={() => setDraft({ ...draft, useTag: true })}>
            {e.useTag}
          </button>
          <button type="button" role="radio" aria-checked={!draft.useTag} className={segment(!draft.useTag)} onClick={() => setDraft({ ...draft, useTag: false })}>
            {e.fixedAmount}
          </button>
        </div>

        {draft.useTag ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">{e.selectTag}</p>
            {tags.length > 0 ? (
              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label={e.selectTag}>
                {tags.map(tag => {
                  const active = draft.tagId === tag.id;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDraft({ ...draft, tagId: tag.id })}
                      className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${active ? 'border-lof-500 bg-lof-50 ring-1 ring-lof-500' : 'border-slate-200 hover:border-slate-300'}`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-3 h-3 rounded-full bg-lof-500 flex-shrink-0" />
                        <span className="font-medium text-slate-700 truncate">{tag.name}</span>
                      </span>
                      <span className="text-sm text-slate-500 flex-shrink-0">
                        {tag.sharePercentage}%{tag.fixedFee ? ` + ${formatCLP(tag.fixedFee)}` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-danger-700 bg-danger-50 p-3 rounded-lg">{e.noTags}</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">{e.fixedAmount} ($)</label>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="0"
              value={draft.customAmount}
              onChange={ev => setDraft({ ...draft, customAmount: ev.target.value })}
              className="w-full p-3 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-lof-500"
            />
            <p className="text-xs text-slate-500">{e.manualOverrideDesc}</p>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};

export default MemberShareSheet;
