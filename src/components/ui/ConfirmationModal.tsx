import React from 'react';
import { AlertCircle, X, HelpCircle, AlertTriangle } from 'lucide-react';

export type ConfirmationType = 'danger' | 'warning' | 'info' | 'question';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  type?: ConfirmationType;
  isLoading?: boolean;
}

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  type = 'warning',
  isLoading = false,
}) => {
  if (!isOpen) return null;

  const getTypeStyles = () => {
    switch (type) {
      case 'danger':
        return {
          icon: <AlertCircle size={32} />,
          iconContainer: 'bg-red-100 text-red-600',
          confirmBtn: 'bg-red-600 hover:bg-red-700 shadow-red-500/30',
        };
      case 'question':
        return {
          icon: <HelpCircle size={32} />,
          iconContainer: 'bg-blue-100 text-blue-600',
          confirmBtn: 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/30',
        };
      case 'info':
        return {
          icon: <AlertCircle size={32} />,
          iconContainer: 'bg-indigo-100 text-indigo-600',
          confirmBtn: 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/30',
        };
      case 'warning':
      default:
        return {
          icon: <AlertTriangle size={32} />,
          iconContainer: 'bg-amber-100 text-amber-600',
          confirmBtn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/30',
        };
    }
  };

  const styles = getTypeStyles();

  return (
    <div className="fixed inset-0 bg-black/60 z-[1000] flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-white rounded-3xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
        >
          <X size={20} />
        </button>

        <div className="p-8 text-center">
          <div className={`w-16 h-16 ${styles.iconContainer} rounded-full flex items-center justify-center mx-auto mb-6`}>
            {styles.icon}
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">
            {title}
          </h3>
          <p className="text-slate-500 text-sm mb-8">
            {description}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={onClose}
              disabled={isLoading}
              className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onConfirm();
              }}
              disabled={isLoading}
              className={`py-3 px-4 text-white rounded-xl font-bold transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 ${styles.confirmBtn}`}
            >
              {isLoading && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationModal;
