import type { PaymentRecord } from '../../types';

/**
 * Estado "humano" de una cuota mensual. Se deriva (no se guarda):
 *  - paid:     el admin confirmó (paidDate)
 *  - reported: el miembro avisó que pagó y falta que el admin confirme
 *  - overdue:  venció y no hay pago ni aviso
 *  - pending:  vigente, sin pago
 */
export type StatementState = 'paid' | 'reported' | 'overdue' | 'pending';

export const statementState = (p: PaymentRecord): StatementState => {
  if (p.paidDate) return 'paid';
  if (p.reportedPaidAt) return 'reported';
  return p.status === 'overdue' ? 'overdue' : 'pending';
};

/** Orden para listas de cobranza: lo que pide acción del admin primero. */
export const STATE_PRIORITY: Record<StatementState, number> = {
  reported: 0,
  overdue: 1,
  pending: 2,
  paid: 3,
};
