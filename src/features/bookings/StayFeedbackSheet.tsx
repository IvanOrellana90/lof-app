import { useState } from 'react';
import { Loader2, Smile, Meh, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import BottomSheet from '../../components/ui/BottomSheet';
import { useLanguage } from '../../context/LanguageContext';
import { formatShortDate } from '../../lib/format';
import { submitStayFeedback, type Booking, type StayMood } from '../../services/bookingService';

interface StayFeedbackSheetProps {
  booking: Booking;
  onClose: () => void;
  /** Se llama tras guardar, para que la pantalla recargue sus reservas. */
  onSaved: () => void;
}

const MOODS: { value: StayMood; icon: typeof Smile; tone: string }[] = [
  { value: 'great', icon: Smile, tone: 'border-success-500 bg-success-50 text-success-800' },
  { value: 'ok', icon: Meh, tone: 'border-warning-500 bg-warning-50 text-warning-800' },
  { value: 'issues', icon: TriangleAlert, tone: 'border-danger-500 bg-danger-50 text-danger-800' },
];

/** Cierre de estadía: "¿cómo estuvo?" con un estado y un comentario. Montar solo cuando se necesita. */
const StayFeedbackSheet = ({ booking, onClose, onSaved }: StayFeedbackSheetProps) => {
  const { strings, language } = useLanguage();
  const s = strings.stay;

  const [mood, setMood] = useState<StayMood | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  // Si hubo problemas, el comentario deja de ser opcional: es lo que le sirve al admin.
  const needsComment = mood === 'issues' && comment.trim() === '';
  const canSubmit = mood !== null && !needsComment && !saving;

  const dates = `${formatShortDate(booking.startDate, language)} – ${formatShortDate(booking.endDate, language)}`;

  const submit = async () => {
    if (!mood || needsComment) return;
    setSaving(true);
    const { success } = await submitStayFeedback(booking.id, mood, comment);
    setSaving(false);

    if (success) {
      toast.success(s.sent);
      onSaved();
    } else {
      toast.error(s.error);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      busy={saving}
      size="md"
      title={s.title}
      description={s.forDates(dates)}
      footer={
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="w-full flex items-center justify-center gap-2 py-3 bg-lof-600 text-white rounded-xl hover:bg-lof-700 font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {s.submit}
        </button>
      }
    >
      <fieldset className="mb-5">
        <legend className="text-sm font-semibold text-slate-700 mb-2">{s.moodLabel}</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {MOODS.map(({ value, icon: Icon, tone }) => {
            const active = mood === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMood(value)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-center text-sm font-semibold transition-colors ${active ? tone : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
              >
                <Icon size={24} />
                {s.moods[value]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="text-sm font-semibold text-slate-700">{s.commentLabel}</span>
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder={s.commentPlaceholder}
          className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-lof-500 focus:outline-none focus:ring-2 focus:ring-lof-500/30"
        />
      </label>
      {needsComment && <p className="mt-2 text-sm text-danger-600">{s.commentRequired}</p>}
    </BottomSheet>
  );
};

export default StayFeedbackSheet;
