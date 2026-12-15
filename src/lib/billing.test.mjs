// Tests de las reglas de facturación mensual (src/lib/billing.ts).
// Ejecutar:  npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isExpenseActiveInMonth, bookingTouchesMonth, periodsTouched, adjustmentForChange, adjustmentPeriod } from './billing.ts';

// Fechas LOCALES (new Date(y, m-1, d)): las reglas usan getMonth()/getFullYear() locales.
const d = (y, m, day = 15) => new Date(y, m - 1, day);

describe('isExpenseActiveInMonth', () => {
  test('gasto único: solo el mes en que se creó', () => {
    const exp = { frequency: 'one-time', createdAt: d(2026, 5) };
    assert.equal(isExpenseActiveInMonth(exp, 2026, 5), true);
    assert.equal(isExpenseActiveInMonth(exp, 2026, 4), false);
    assert.equal(isExpenseActiveInMonth(exp, 2026, 6), false);
    assert.equal(isExpenseActiveInMonth(exp, 2027, 5), false, 'mismo mes de otro año no cuenta');
  });

  test('gasto mensual: desde el mes de creación en adelante, nunca antes', () => {
    const exp = { frequency: 'monthly', createdAt: d(2026, 5) };
    assert.equal(isExpenseActiveInMonth(exp, 2026, 4), false);
    assert.equal(isExpenseActiveInMonth(exp, 2026, 5), true);
    assert.equal(isExpenseActiveInMonth(exp, 2026, 12), true);
    assert.equal(isExpenseActiveInMonth(exp, 2027, 1), true, 'cruza el año');
    assert.equal(isExpenseActiveInMonth(exp, 2025, 12), false, 'año anterior');
  });

  test('sin fecha de creación nunca cuenta', () => {
    assert.equal(isExpenseActiveInMonth({ frequency: 'monthly', createdAt: undefined }, 2026, 5), false);
    assert.equal(isExpenseActiveInMonth({ frequency: 'monthly', createdAt: null }, 2026, 5), false);
  });

  test('trimestral y anual se comportan como mensual (comportamiento heredado, documentado)', () => {
    for (const frequency of ['quarterly', 'yearly']) {
      const exp = { frequency, createdAt: d(2026, 5) };
      assert.equal(isExpenseActiveInMonth(exp, 2026, 6), true);
      assert.equal(isExpenseActiveInMonth(exp, 2026, 7), true);
    }
  });
});

describe('bookingTouchesMonth', () => {
  test('empieza y termina dentro del mes', () => {
    assert.equal(bookingTouchesMonth({ startDate: d(2026, 5, 10), endDate: d(2026, 5, 14) }, 2026, 5), true);
  });

  test('un mes distinto no cuenta', () => {
    const b = { startDate: d(2026, 5, 10), endDate: d(2026, 5, 14) };
    assert.equal(bookingTouchesMonth(b, 2026, 4), false);
    assert.equal(bookingTouchesMonth(b, 2026, 6), false);
    assert.equal(bookingTouchesMonth(b, 2025, 5), false, 'mismo mes de otro año');
  });

  test('una reserva que cruza dos meses cuenta en AMBOS', () => {
    const b = { startDate: d(2026, 5, 28), endDate: d(2026, 6, 3) };
    assert.equal(bookingTouchesMonth(b, 2026, 5), true);
    assert.equal(bookingTouchesMonth(b, 2026, 6), true);
    assert.equal(bookingTouchesMonth(b, 2026, 7), false);
  });

  test('una reserva que atraviesa el mes entero cuenta', () => {
    const b = { startDate: d(2026, 4, 20), endDate: d(2026, 6, 10) };
    assert.equal(bookingTouchesMonth(b, 2026, 5), true);
  });

  test('cruce de año (diciembre → enero)', () => {
    const b = { startDate: d(2026, 12, 29), endDate: d(2027, 1, 3) };
    assert.equal(bookingTouchesMonth(b, 2026, 12), true);
    assert.equal(bookingTouchesMonth(b, 2027, 1), true);
    assert.equal(bookingTouchesMonth(b, 2027, 2), false);
  });

  test('último y primer día del mes', () => {
    assert.equal(bookingTouchesMonth({ startDate: d(2026, 5, 31), endDate: d(2026, 6, 2) }, 2026, 5), true);
    assert.equal(bookingTouchesMonth({ startDate: d(2026, 4, 29), endDate: d(2026, 5, 1) }, 2026, 5), true);
  });

  test('acepta fechas como string/número (Firestore las devuelve ya convertidas a Date, pero no debe romper)', () => {
    const b = { startDate: d(2026, 5, 10).getTime(), endDate: d(2026, 5, 14).toISOString() };
    assert.equal(bookingTouchesMonth(b, 2026, 5), true);
  });
});

describe('ajustes por cambios de reserva', () => {
  const b = (from, to, totalCost) => ({ startDate: from, endDate: to, totalCost });
  const paid = (...ps) => p => ps.includes(p);

  test('periodsTouched: todos los meses del inicio al término, cruzando el año', () => {
    assert.deepEqual(periodsTouched(b(d(2026, 5, 3), d(2026, 5, 9), 0)), ['2026-05']);
    assert.deepEqual(periodsTouched(b(d(2026, 11, 28), d(2027, 2, 2), 0)), ['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  test('mes pagado: la diferencia (nuevo - viejo) se cobra aparte', () => {
    const before = b(d(2026, 5, 3), d(2026, 5, 9), 100000);
    const after = b(d(2026, 5, 3), d(2026, 5, 11), 130000);
    assert.equal(adjustmentForChange(before, after, paid('2026-05')), 30000);
  });

  test('menos costo en un mes pagado: ajuste negativo (a favor del miembro)', () => {
    const before = b(d(2026, 5, 3), d(2026, 5, 9), 100000);
    const after = b(d(2026, 5, 3), d(2026, 5, 5), 70000);
    assert.equal(adjustmentForChange(before, after, paid('2026-05')), -30000);
  });

  test('mes impago: no hay ajuste, la cuota se recalcula sola', () => {
    const before = b(d(2026, 5, 3), d(2026, 5, 9), 100000);
    const after = b(d(2026, 5, 3), d(2026, 5, 11), 130000);
    assert.equal(adjustmentForChange(before, after, paid()), 0);
  });

  test('reserva que cruza dos meses cuenta completa en cada uno: solo aportan los pagados', () => {
    const before = b(d(2026, 5, 28), d(2026, 6, 3), 100000);
    const after = b(d(2026, 5, 28), d(2026, 6, 5), 120000);
    assert.equal(adjustmentForChange(before, after, paid('2026-05')), 20000, 'solo mayo pagado');
    assert.equal(adjustmentForChange(before, after, paid('2026-05', '2026-06')), 40000, 'ambos pagados');
  });

  test('mover la reserva a otro mes: devuelve el viejo pagado y cobra el nuevo si ya está pagado', () => {
    const before = b(d(2026, 5, 3), d(2026, 5, 9), 100000);
    const after = b(d(2026, 6, 3), d(2026, 6, 9), 100000);
    assert.equal(adjustmentForChange(before, after, paid('2026-05')), -100000);
    assert.equal(adjustmentForChange(before, after, paid('2026-05', '2026-06')), 0);
  });

  test('adjustmentPeriod: el mes actual, o el siguiente si ya está pagado (cruza el año)', () => {
    assert.equal(adjustmentPeriod(d(2026, 12, 14), paid()), '2026-12');
    assert.equal(adjustmentPeriod(d(2026, 12, 14), paid('2026-12')), '2027-01');
    assert.equal(adjustmentPeriod(d(2026, 12, 14), paid('2026-12', '2027-01')), '2027-02');
  });
});
