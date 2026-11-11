import { Tag } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCLP } from '../../lib/format';
import type { MemberShare, MemberTag } from '../../services/expensesService';

interface TagSummaryProps {
  tags: MemberTag[];
  shares: MemberShare[];
  allowedEmails: string[];
  totalExpenses: number;
}

/**
 * Cuánto recauda cada tag en el mes (% variable del total + cuota fija por miembro).
 * Solo admins: expone la estructura de cuotas y cuántos miembros hay en cada una.
 */
const TagSummary = ({ tags, shares, allowedEmails, totalExpenses }: TagSummaryProps) => {
  const { strings } = useLanguage();
  const e = strings.expenses;

  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
      <h2 className="font-bold text-xl text-slate-800 mb-6 flex items-center gap-2">
        <Tag size={22} className="text-lof-600" />
        {e.tagSummaryTitle}
      </h2>

      {tags.length === 0 ? (
        <p className="text-center text-slate-400 py-8 text-sm">{e.noTags}</p>
      ) : (
        <ul className="space-y-3">
          {tags.map(tag => {
            const membersInTag = allowedEmails.filter(email =>
              shares.find(s => s.memberEmail === email)?.tagId === tag.id
            ).length;

            const variableTotal = (totalExpenses * tag.sharePercentage) / 100;
            const fixedTotal = (tag.fixedFee || 0) * membersInTag;
            const grandTotal = Math.round(variableTotal + fixedTotal);

            return (
              <li key={tag.id} className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex justify-between items-start mb-3 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-3 h-3 rounded-full bg-lof-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 truncate block">{tag.name}</span>
                      <p className="text-xs text-slate-600 mt-0.5">{e.membersCount(membersInTag)}</p>
                    </div>
                  </div>
                  <span className="font-bold text-xl text-slate-900 tabular-nums">{formatCLP(grandTotal)}</span>
                </div>

                <div className="flex gap-2 text-xs">
                  <span className="bg-white px-2 py-1 rounded text-slate-700 border border-slate-100">
                    {tag.sharePercentage}% {e.variable}
                  </span>
                  {(tag.fixedFee ?? 0) > 0 && (
                    <span className="bg-white px-2 py-1 rounded text-slate-700 border border-slate-100">
                      {formatCLP(fixedTotal)} {e.fixed}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default TagSummary;
