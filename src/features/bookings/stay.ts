import type { Booking } from '../../services/bookingService';
import { daysFromToday } from '../../lib/format';

/**
 * ¿Hay que pedirle a este usuario que cierre la estadía?
 * Sí si la reserva es suya, fue confirmada, ya terminó (desde el día siguiente al check-out)
 * y todavía no dejó comentarios.
 */
export const canCloseStay = (booking: Booking, uid?: string | null): boolean =>
  !!uid &&
  booking.userId === uid &&
  booking.status === 'confirmed' &&
  !booking.feedback &&
  daysFromToday(booking.endDate) < 0;
