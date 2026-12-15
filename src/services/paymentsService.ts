import {
  collection,
  addDoc,
  setDoc,
  getDocs,
  query,
  where,
  updateDoc,
  doc,
  deleteDoc,
  deleteField,
  Timestamp,
  orderBy,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
import type { PaymentRecord, PaymentStatus } from '../types';
import { getPropertyById } from './propertyService';
import { getSharedExpenses, getMemberTags, getMemberShares, calculateMemberPayments } from './expensesService';
import { getBookings } from './bookingService';
import { notificationService } from './notificationService';
import { isExpenseActiveInMonth, bookingTouchesMonth, adjustmentsForPeriod } from '../lib/billing';

const COLLECTION = 'propertyPayments';

// Helper: derive status from dates
export const deriveStatus = (dueDate?: string, paidDate?: string): PaymentStatus => {
  if (paidDate) return 'paid';
  if (!dueDate) return 'pending';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // OJO: new Date('YYYY-MM-DD') se interpreta como medianoche UTC, que en Chile es el
  // día ANTERIOR a las 21:00. Eso marcaba la cuota como vencida el mismo día de su
  // vencimiento. Parseamos como fecha local.
  const [year, month, day] = dueDate.split('-').map(Number);
  const due = new Date(year, month - 1, day);
  return due < today ? 'overdue' : 'pending';
};

const toRecord = (d: QueryDocumentSnapshot<DocumentData>): PaymentRecord => {
  const data = d.data();
  return {
    id: d.id,
    ...data,
    // Recompute status from source of truth dates
    status: deriveStatus(data.dueDate, data.paidDate),
  } as PaymentRecord;
};

// ---------- READ ----------
export const getPayments = async (propertyId: string): Promise<PaymentRecord[]> => {
  const q = query(
    collection(db, COLLECTION),
    where('propertyId', '==', propertyId),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(toRecord);
};

// ---------- CREATE ----------
export type CreatePaymentPayload = Omit<PaymentRecord, 'id' | 'propertyId' | 'status' | 'createdAt' | 'updatedAt'> & {
  createdAtOverride?: string;
};

export const createPayment = async (
  propertyId: string,
  payload: CreatePaymentPayload
): Promise<{ success: boolean; id?: string }> => {
  try {
    const status = deriveStatus(payload.dueDate, payload.paidDate);

    const cleanPayload = Object.fromEntries(
      Object.entries(payload).filter(([_, v]) => v !== undefined)
    );

    let createdTimestamp = Timestamp.now();
    if (payload.createdAtOverride) {
      createdTimestamp = Timestamp.fromDate(new Date(`${payload.createdAtOverride}T12:00:00`));
      delete cleanPayload.createdAtOverride;
    }

    const docRef = await addDoc(collection(db, COLLECTION), {
      ...cleanPayload,
      propertyId,
      status,
      createdAt: createdTimestamp,
      updatedAt: Timestamp.now(),
    });
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error creating payment:', error);
    return { success: false };
  }
};

// ---------- UPDATE ----------
export const updatePayment = async (
  paymentId: string,
  updates: Partial<CreatePaymentPayload>
): Promise<{ success: boolean }> => {
  try {
    const status = deriveStatus(updates.dueDate, updates.paidDate);

    // Firestore does not accept `undefined` — use deleteField() to remove paidDate
    const paidDateValue = updates.paidDate !== undefined && updates.paidDate !== ''
      ? updates.paidDate
      : deleteField();

    // Strip out all other undefined values
    const cleanUpdates: Record<string, any> = Object.fromEntries(
      Object.entries({
        ...updates,
        paidDate: paidDateValue,
        status, // Always update status based on current dates
      }).filter(([_, v]) => v !== undefined)
    );

    if (updates.createdAtOverride) {
      cleanUpdates.createdAt = Timestamp.fromDate(new Date(`${updates.createdAtOverride}T12:00:00`));
      delete cleanUpdates.createdAtOverride;
    }

    await updateDoc(doc(db, COLLECTION, paymentId), {
      ...cleanUpdates,
      updatedAt: Timestamp.now(),
    });
    return { success: true };
  } catch (error) {
    console.error('Error updating payment:', error);
    return { success: false };
  }
};

// ---------- DELETE ----------
export const deletePayment = async (paymentId: string): Promise<{ success: boolean }> => {
  try {
    await deleteDoc(doc(db, COLLECTION, paymentId));
    return { success: true };
  } catch (error) {
    console.error('Error deleting payment:', error);
    return { success: false };
  }
};

// ---------- MARK AS PAID ----------
export const markPaymentAsPaid = async (
  paymentId: string,
  paidDate: string
): Promise<{ success: boolean }> => {
  try {
    await updateDoc(doc(db, COLLECTION, paymentId), {
      paidDate,
      status: 'paid',
      updatedAt: Timestamp.now(),
    });
    return { success: true };
  } catch (error) {
    console.error('Error marking payment as paid:', error);
    return { success: false };
  }
};

// ══════════════════════════════════════════════════════════════════════════════
// ESTADOS DE CUENTA MENSUALES (cuota de cada miembro)
// ══════════════════════════════════════════════════════════════════════════════

export const statementSyncId = (email: string, period: string) =>
  `expense_sync_${email.toLowerCase()}_${period}`;

export interface SyncResult {
  success: boolean;
  created: number;
  updated: number;
  skipped: number;
}

// Genera o ACTUALIZA el estado de cuenta de cada miembro para el mes indicado.
// - Idempotente: usa syncId (email + período) para no duplicar.
// - Mientras la cuota esté impaga, refresca los montos (p. ej. si entró una reserva
//   después de la primera generación). Una cuota ya pagada nunca se toca.
export const syncMonthlyExpensesToPayments = async (
  propertyId: string,
  year: number,
  month: number
): Promise<SyncResult> => {
  try {
    // Fetch all required data in parallel
    const [property, expensesData, tagsData, sharesData, bookingsData] = await Promise.all([
      getPropertyById(propertyId),
      getSharedExpenses(propertyId),
      getMemberTags(propertyId),
      getMemberShares(propertyId),
      getBookings(propertyId),
    ]);

    if (!property?.allowedEmails?.length) {
      return { success: true, created: 0, updated: 0, skipped: 0 };
    }

    const allowedEmails = property.allowedEmails as string[];

    // Gastos comunes activos en el mes (regla compartida con la pantalla de Gastos)
    const filteredExpenses = expensesData.filter(exp => isExpenseActiveInMonth(exp, year, month));

    // Calculate shared expense amounts per member
    const sharedPayments = calculateMemberPayments(filteredExpenses, sharesData, tagsData, allowedEmails);

    // We need userId→email mapping to match bookings correctly,
    // since Booking only has userId (not email). Use getAllUsers to build the map.
    const { getAllUsers } = await import('./userService');
    const usersData = await getAllUsers();
    const emailToUid: Record<string, string> = {};
    for (const u of usersData) {
      if (u.email) emailToUid[u.email.toLowerCase()] = u.uid;
    }

    // Calculate booking amounts per member for the target month
    const bookingAmounts: Record<string, number> = {};
    const adjustmentAmounts: Record<string, number> = {};
    const adjPeriod = `${year}-${String(month).padStart(2, '0')}`;

    for (const email of allowedEmails) {
      const uid = emailToUid[email.toLowerCase()];
      if (!uid) continue;
      const memberBookings = bookingsData.filter(
        b => b.userId === uid && b.status === 'confirmed' && bookingTouchesMonth(b, year, month)
      );
      bookingAmounts[email] = memberBookings.reduce((sum, b) => sum + (b.totalCost || 0), 0);

      // Ajustes por cambios de reservas cuyo mes original ya estaba pagado: se cobran en ESTE período,
      // aunque la reserva misma toque otro mes.
      const memberConfirmed = bookingsData.filter(b => b.userId === uid && b.status === 'confirmed');
      adjustmentAmounts[email] = adjustmentsForPeriod(memberConfirmed, adjPeriod);
    }

    // Due date = last day of the sync month
    const lastDay = new Date(year, month, 0); // month is 1-based, so month,0 = last day
    const dueDate = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`;
    const monthStr = String(month).padStart(2, '0');
    const period = `${year}-${monthStr}`;

    const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const monthLabel = monthNames[month - 1];

    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const email of allowedEmails) {
      const emailLower = email.toLowerCase();
      const sharedAmt = Math.round(sharedPayments[email] || 0);
      const adjustmentAmt = Math.round(adjustmentAmounts[email] || 0);
      // El ajuste va dentro de "arriendos": la cuota sigue teniendo el mismo desglose.
      const bookingAmt = Math.round(bookingAmounts[email] || 0) + adjustmentAmt;
      const totalAmt = sharedAmt + bookingAmt;

      if (totalAmt <= 0) {
        skipped++;
        continue;
      }

      const syncId = statementSyncId(emailLower, period);
      const description =
        `Gastos compartidos: $${sharedAmt.toLocaleString('es-CL')}\nArriendos: $${bookingAmt.toLocaleString('es-CL')}` +
        (adjustmentAmt !== 0 ? `\n(incluye ajuste de reservas anteriores: ${adjustmentAmt < 0 ? '-' : '+'}$${Math.abs(adjustmentAmt).toLocaleString('es-CL')})` : '');

      const existingQ = query(
        collection(db, COLLECTION),
        where('propertyId', '==', propertyId),
        where('syncId', '==', syncId)
      );
      const existingSnap = await getDocs(existingQ);

      if (!existingSnap.empty) {
        const existing = existingSnap.docs[0];
        const data = existing.data();

        // Ya pagada: no se toca jamás.
        if (data.paidDate) {
          skipped++;
          continue;
        }

        const unchanged =
          data.amount === totalAmt &&
          data.sharedAmount === sharedAmt &&
          data.bookingAmount === bookingAmt &&
          data.memberEmail === emailLower &&
          data.period === period &&
          data.kind === 'member_statement';

        if (unchanged) {
          skipped++;
          continue;
        }

        await updateDoc(existing.ref, {
          amount: totalAmt,
          description,
          sharedAmount: sharedAmt,
          bookingAmount: bookingAmt,
          memberEmail: emailLower,
          period,
          kind: 'member_statement',
          updatedAt: Timestamp.now(),
        });
        updated++;
        continue;
      }

      const user = usersData.find(u => u.email?.toLowerCase() === emailLower);
      const displayName = user?.displayName || email;

      // ID determinista (no addDoc): si dos admins abren la app a la vez y ambos ven que
      // la cuota no existe, los dos escriben el MISMO documento en vez de duplicarla.
      const statementDocId = `${propertyId}_${syncId}`.replace(/[^a-zA-Z0-9_@.-]/g, '_');

      await setDoc(doc(db, COLLECTION, statementDocId), {
        propertyId,
        title: `Cuota ${monthLabel} ${year} — ${displayName}`,
        description,
        amount: totalAmt,
        type: 'incoming' as const,
        category: 'Cuota Mensual',
        dueDate,
        status: 'pending' as const,
        syncId,
        kind: 'member_statement' as const,
        memberEmail: emailLower,
        period,
        sharedAmount: sharedAmt,
        bookingAmount: bookingAmt,
        notes: `Generado automáticamente para ${emailLower}`,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      created++;
    }

    return { success: true, created, updated, skipped };
  } catch (error) {
    console.error('Error syncing monthly expenses to payments:', error);
    return { success: false, created: 0, updated: 0, skipped: 0 };
  }
};

// Migración perezosa: las cuotas generadas ANTES de existir los campos estructurados
// solo tienen el email dentro del syncId. Les agrega memberEmail/period/kind (y el
// desglose si se puede leer de la descripción) para que el miembro las vea y las
// reglas de Firestore puedan identificar al dueño. Idempotente.
const SYNC_ID_RE = /^expense_sync_(.+)_(\d{4}-\d{2})$/;

const parseAmountFromDescription = (description: string, label: string): number | undefined => {
  const match = new RegExp(`${label}: \\$([\\d.]+)`).exec(description);
  return match ? Number(match[1].replace(/\./g, '')) : undefined;
};

export const backfillStatementFields = async (propertyId: string): Promise<number> => {
  try {
    const snap = await getDocs(query(collection(db, COLLECTION), where('propertyId', '==', propertyId)));
    let patched = 0;

    for (const d of snap.docs) {
      const data = d.data();
      if (data.memberEmail || typeof data.syncId !== 'string') continue;

      const match = SYNC_ID_RE.exec(data.syncId);
      if (!match) continue;

      const description = typeof data.description === 'string' ? data.description : '';
      const patch: Record<string, unknown> = {
        memberEmail: match[1].toLowerCase(),
        period: match[2],
        kind: 'member_statement',
      };
      const shared = parseAmountFromDescription(description, 'Gastos compartidos');
      const booking = parseAmountFromDescription(description, 'Arriendos');
      if (shared !== undefined) patch.sharedAmount = shared;
      if (booking !== undefined) patch.bookingAmount = booking;

      await updateDoc(d.ref, patch);
      patched++;
    }

    return patched;
  } catch (error) {
    console.error('Error backfilling statement fields:', error);
    return 0;
  }
};

// ---------- LECTURA DE ESTADOS DE CUENTA ----------
const byPeriodDesc = (a: PaymentRecord, b: PaymentRecord) =>
  (b.period ?? b.dueDate ?? '').localeCompare(a.period ?? a.dueDate ?? '');

/** Las cuotas de UN miembro en UNA propiedad. Es lo único que un miembro puede leer. */
export const getMemberStatements = async (propertyId: string, email: string): Promise<PaymentRecord[]> => {
  try {
    const snap = await getDocs(query(
      collection(db, COLLECTION),
      where('propertyId', '==', propertyId),
      where('memberEmail', '==', email.toLowerCase())
    ));
    return snap.docs.map(toRecord).sort(byPeriodDesc);
  } catch (error) {
    console.error('Error getting member statements:', error);
    return [];
  }
};

/** Las cuotas de un miembro en TODAS sus propiedades (vista personal). */
export const getUserStatements = async (email: string): Promise<PaymentRecord[]> => {
  try {
    const snap = await getDocs(query(
      collection(db, COLLECTION),
      where('memberEmail', '==', email.toLowerCase())
    ));
    return snap.docs.map(toRecord).sort(byPeriodDesc);
  } catch (error) {
    console.error('Error getting user statements:', error);
    return [];
  }
};

/** Las cuotas de TODOS los miembros de un mes. Solo admins (lo exigen las reglas). */
export const getPropertyStatements = async (propertyId: string, period: string): Promise<PaymentRecord[]> => {
  try {
    const snap = await getDocs(query(
      collection(db, COLLECTION),
      where('propertyId', '==', propertyId),
      where('period', '==', period)
    ));
    return snap.docs.map(toRecord).filter(p => p.kind === 'member_statement');
  } catch (error) {
    console.error('Error getting property statements:', error);
    return [];
  }
};

// ---------- AVISO DE PAGO (miembro) / CONFIRMACIÓN (admin) ----------
export const uploadPaymentProof = async (
  propertyId: string,
  uid: string,
  paymentId: string,
  file: File
): Promise<string> => {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `proofs/${propertyId}/${uid}/${paymentId}_${safeName}`;
  await uploadBytes(ref(storage, path), file);
  return path;
};

/** Resuelve la URL de un comprobante al momento de verlo (aplican las reglas de Storage). */
export const getPaymentProofUrl = (proofPath: string): Promise<string> =>
  getDownloadURL(ref(storage, proofPath));

/** El miembro avisa que pagó. Queda "Por confirmar" hasta que un admin lo apruebe. */
export const reportPaymentMade = async (
  payment: PaymentRecord,
  reporter: { uid: string; name: string },
  proofPath?: string
): Promise<{ success: boolean }> => {
  try {
    await updateDoc(doc(db, COLLECTION, payment.id), {
      reportedPaidAt: Timestamp.now(),
      ...(proofPath ? { proofPath } : {}),
      updatedAt: Timestamp.now(),
    });

    // Avisar a los admins (no bloquea el resultado si falla)
    try {
      const property = await getPropertyById(payment.propertyId);
      for (const adminId of property?.admins ?? []) {
        if (adminId === reporter.uid) continue;
        await notificationService.createNotification({
          userId: adminId,
          type: 'payment_reported',
          data: { propertyName: property?.name, userName: reporter.name },
        });
      }
    } catch (error) {
      console.error('Error notifying admins of reported payment:', error);
    }

    return { success: true };
  } catch (error) {
    console.error('Error reporting payment:', error);
    return { success: false };
  }
};

/** El admin rechaza un aviso de pago: la cuota vuelve a "pendiente". */
export const clearPaymentReport = async (paymentId: string): Promise<{ success: boolean }> => {
  try {
    await updateDoc(doc(db, COLLECTION, paymentId), {
      reportedPaidAt: deleteField(),
      proofPath: deleteField(),
      updatedAt: Timestamp.now(),
    });
    return { success: true };
  } catch (error) {
    console.error('Error clearing payment report:', error);
    return { success: false };
  }
};
