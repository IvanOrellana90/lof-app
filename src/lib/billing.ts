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

// ───────────────────────── Ajustes por cambios de reserva ─────────────────────────

interface PricedBooking extends BookingLike {
  totalCost: number;
}

/** Períodos 'YYYY-MM' que la reserva toca: todos los meses desde el de inicio al de término. */
export const periodsTouched = (booking: BookingLike): string[] => {
  const start = new Date(booking.startDate);
  const end = new Date(booking.endDate);
  const out: string[] = [];
  let y = start.getFullYear();
  let m = start.getMonth() + 1;
  const endKey = end.getFullYear() * 12 + end.getMonth();
  while (y * 12 + (m - 1) <= endKey) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
};

/**
 * Diferencia que hay que cobrar (+) o devolver (−) cuando una reserva cambia y algunas de sus
 * cuotas YA están pagadas (y por eso nunca se reescriben).
 *
 * Una reserva cuenta COMPLETA en cada mes que toca, así que se compara mes a mes: solo los meses
 * pagados aportan, y cada uno aporta (lo nuevo − lo viejo). Los meses aún impagos no entran: su
 * cuota se recalcula sola con el costo nuevo.
 */
export const adjustmentForChange = (
  before: PricedBooking,
  after: PricedBooking,
  isPaid: (period: string) => boolean
): number => {
  const oldPeriods = new Set(periodsTouched(before));
  const newPeriods = new Set(periodsTouched(after));
  let delta = 0;
  for (const p of new Set([...oldPeriods, ...newPeriods])) {
    if (!isPaid(p)) continue;
    delta += (newPeriods.has(p) ? after.totalCost || 0 : 0) - (oldPeriods.has(p) ? before.totalCost || 0 : 0);
  }
  return Math.round(delta);
};

/** Primer período donde cobrar un ajuste: el actual, o el siguiente si el actual ya está pagado. */
export const adjustmentPeriod = (now: Date, isPaid: (period: string) => boolean): string => {
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  for (let i = 0; i < 24; i++) {
    const p = `${y}-${String(m).padStart(2, '0')}`;
    if (!isPaid(p)) return p;
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return `${y}-${String(m).padStart(2, '0')}`;
};

/** Suma de los ajustes (+/−) de estas reservas que se cobran en el período 'YYYY-MM'. */
export const adjustmentsForPeriod = (
  bookings: { adjustments?: { amount: number; period: string }[] }[],
  period: string
): number =>
  bookings.reduce(
    (sum, b) => sum + (b.adjustments ?? []).filter(a => a.period === period).reduce((s, a) => s + a.amount, 0),
    0
  );
