import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, RotateCcw, TrendingDown } from 'lucide-react';
import type { PaymentType } from '../../types';

export const PAYMENT_TYPES: PaymentType[] = [
  'outgoing_external',
  'outgoing_recurring',
  'outgoing_unique',
  'incoming',
];

interface TypeVisual {
  icon: ReactNode;
  /** Clases del cuadro del ícono. */
  chip: string;
  /** Color del texto del tipo / monto. */
  text: string;
}

// Semántica: el dinero que ENTRA es verde (success). Los egresos son neutros: un gasto
// normal no es un error, así que no usa rojo/ámbar (reservados a vencido/pendiente).
// El tipo se distingue por ícono y etiqueta, no por una paleta de tres tonos.
const INCOMING: Pick<TypeVisual, 'chip' | 'text'> = {
  chip: 'bg-success-50 text-success-600 border-success-200',
  text: 'text-success-600',
};
const OUTGOING: Pick<TypeVisual, 'chip' | 'text'> = {
  chip: 'bg-slate-100 text-slate-600 border-slate-200',
  text: 'text-slate-600',
};

export const TYPE_VISUAL: Record<PaymentType, TypeVisual> = {
  incoming: { ...INCOMING, icon: <ArrowDownLeft size={16} /> },
  outgoing_external: { ...OUTGOING, icon: <ArrowUpRight size={16} /> },
  outgoing_recurring: { ...OUTGOING, icon: <RotateCcw size={16} /> },
  outgoing_unique: { ...OUTGOING, icon: <TrendingDown size={16} /> },
};
