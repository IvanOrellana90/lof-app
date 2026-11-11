import { useEffect } from 'react';
import { usePropertyContext } from '../../context/PropertyContext';
import { backfillStatementFields, syncMonthlyExpensesToPayments } from '../../services/paymentsService';
import { currentPeriod } from '../../lib/format';

// storage puede lanzar (modo privado, cuota, bloqueado): nunca debe romper la app.
const safeStorage = (kind: 'session' | 'local') => {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
};

/**
 * Cuando un ADMIN abre la propiedad, genera/actualiza en silencio las cuotas del mes
 * actual de todos los miembros (idempotente: usa syncId). No renderiza nada.
 *
 *  - Una vez por sesión y por mes, para no gastar lecturas de Firestore.
 *  - Mientras una cuota esté impaga se refresca el monto; una pagada no se toca.
 *  - También migra (una sola vez por propiedad) las cuotas viejas sin campos
 *    estructurados, para que los miembros puedan verlas.
 *
 * Es el reemplazo del botón "Sincronizar mes" como mecanismo principal: ese botón
 * sigue existiendo en Pagos y en Cobranza para forzar una actualización.
 */
const StatementsAutoSync = () => {
  const ctx = usePropertyContext();
  const propertyId = ctx?.property?.id;
  const isAdmin = !!ctx?.isAdmin;

  useEffect(() => {
    if (!propertyId || !isAdmin) return;

    const period = currentPeriod();
    const sessionKey = `lof:statements-sync:${propertyId}:${period}`;
    const backfillKey = `lof:statements-backfilled:${propertyId}`;
    const session = safeStorage('session');
    const local = safeStorage('local');

    if (session?.getItem(sessionKey)) return;
    session?.setItem(sessionKey, '1');

    const [year, month] = period.split('-').map(Number);

    (async () => {
      if (!local?.getItem(backfillKey)) {
        await backfillStatementFields(propertyId);
        local?.setItem(backfillKey, '1');
      }

      const result = await syncMonthlyExpensesToPayments(propertyId, year, month);
      // Si falló, permitimos reintentar en la próxima apertura de la propiedad.
      if (!result.success) session?.removeItem(sessionKey);
    })().catch(error => {
      console.error('Error en la generación automática de cuotas:', error);
      session?.removeItem(sessionKey);
    });
  }, [propertyId, isAdmin]);

  return null;
};

export default StatementsAutoSync;
