/**
 * Reglas de facturación mensual: ¿qué gastos y qué reservas cuentan en un mes?
 *
 * Antes estaban COPIADAS en Expenses.tsx y en paymentsService (dos veces cada una), con el
 * riesgo de que una se corrigiera y la otra no. Son funciones puras: se pueden probar sin Firebase.
 */

interface ExpenseLike {
  createdAt?: Date | string | number | null;
  frequency: 'monthly' | 'quarterly' | 'yearly' | 'one-time';
}

interface BookingLike {
  startDate: Date | string | number;
  endDate: Date | string | number;
}

/**
 * - Gasto único: cuenta solo en el mes en que se creó.
 * - Cualquier otro: desde el mes de creación en adelante.
 *
 * OJO (comportamiento heredado, no cambiado aquí): 'quarterly' y 'yearly' se cobran TODOS los
 * meses, igual que 'monthly'. El formulario hoy solo ofrece mensual y único, así que no se
 * manifiesta, pero si se vuelven a ofrecer habría que implementarlos de verdad.
 */
export const isExpenseActiveInMonth = (expense: ExpenseLike, year: number, month: number): boolean => {
  if (!expense.createdAt) return false;
  const created = new Date(expense.createdAt);
  const createdYear = created.getFullYear();
  const createdMonth = created.getMonth() + 1;

  if (expense.frequency === 'one-time') {
    return createdYear === year && createdMonth === month;
  }
  return createdYear < year || (createdYear === year && createdMonth <= month);
};

/**
 * ¿La reserva toca el mes? Sí si empieza en él, termina en él, o lo atraviesa entero.
 * Una reserva que cruza dos meses cuenta COMPLETA en ambos (comportamiento heredado).
 */
export const bookingTouchesMonth = (booking: BookingLike, year: number, month: number): boolean => {
  const start = new Date(booking.startDate);
  const end = new Date(booking.endDate);

  return (
    (start.getFullYear() === year && start.getMonth() + 1 === month) ||
    (end.getFullYear() === year && end.getMonth() + 1 === month) ||
    (start < new Date(year, month - 1, 1) && end > new Date(year, month, 0))
  );
};
