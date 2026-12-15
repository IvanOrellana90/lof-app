// Tests de las reglas propuestas (firestore.rules.proposed).
// Ejecutar con el emulador:  ver README.md
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc,
  collection, getDocs, query, where, Timestamp, serverTimestamp, deleteField,
} from 'firebase/firestore';

const here = dirname(fileURLToPath(import.meta.url));
const RULES = readFileSync(resolve(here, '../firestore.rules.proposed'), 'utf8');

const PEOPLE = {
  admin: { uid: 'admin1', email: 'admin@lof.cl' },
  member: { uid: 'member1', email: 'member@lof.cl' },
  member2: { uid: 'member2', email: 'member2@lof.cl' },
  outsider: { uid: 'out1', email: 'out@lof.cl' },
};

let env;

const as = who => {
  if (who === 'anon') return env.unauthenticatedContext().firestore();
  const p = PEOPLE[who];
  return env.authenticatedContext(p.uid, { email: p.email, email_verified: true }).firestore();
};

const asUnverified = who => {
  const p = PEOPLE[who];
  return env.authenticatedContext(p.uid, { email: p.email, email_verified: false }).firestore();
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lof',
    firestore: { rules: RULES },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const now = Timestamp.now();

    for (const p of Object.values(PEOPLE)) {
      await setDoc(doc(db, 'users', p.uid), { uid: p.uid, email: p.email, displayName: p.uid, photoURL: null, role: 'member' });
    }

    await setDoc(doc(db, 'properties', 'p1'), {
      name: 'Lof 1', ownerId: 'admin1', admins: ['admin1'],
      allowedEmails: ['admin@lof.cl', 'member@lof.cl', 'member2@lof.cl'], settings: { bankDetails: {} },
    });
    // Otra propiedad, ajena a admin/member/member2
    await setDoc(doc(db, 'properties', 'p2'), {
      name: 'Lof 2', ownerId: 'out1', admins: ['out1'], allowedEmails: ['out@lof.cl'], settings: {},
    });

    await setDoc(doc(db, 'bookings', 'b1'), { propertyId: 'p1', userId: 'member1', status: 'confirmed', totalCost: 1000, startDate: now, endDate: now });
    await setDoc(doc(db, 'bookings', 'b2'), { propertyId: 'p1', userId: 'member2', status: 'pending', totalCost: 2000, startDate: now, endDate: now });

    await setDoc(doc(db, 'propertyPayments', 'pay_m1'), {
      propertyId: 'p1', memberEmail: 'member@lof.cl', kind: 'member_statement', period: '2026-11',
      amount: 1000, type: 'incoming', dueDate: '2026-11-30', syncId: 'expense_sync_member@lof.cl_2026-11',
    });
    await setDoc(doc(db, 'propertyPayments', 'pay_m2'), {
      propertyId: 'p1', memberEmail: 'member2@lof.cl', kind: 'member_statement', period: '2026-11',
      amount: 2000, type: 'incoming', dueDate: '2026-11-30', syncId: 'expense_sync_member2@lof.cl_2026-11',
    });
    await setDoc(doc(db, 'propertyPayments', 'pay_paid'), {
      propertyId: 'p1', memberEmail: 'member@lof.cl', kind: 'member_statement', period: '2026-10',
      amount: 500, type: 'incoming', dueDate: '2026-10-31', paidDate: '2026-10-20',
    });
    await setDoc(doc(db, 'propertyPayments', 'pay_ledger'), {
      propertyId: 'p1', title: 'Cuenta de luz', amount: 90000, type: 'outgoing_unique',
    });

    await setDoc(doc(db, 'sharedExpenses', 'e1'), { propertyId: 'p1', name: 'Luz', amount: 90000, frequency: 'monthly' });
    await setDoc(doc(db, 'memberTags', 't1'), { propertyId: 'p1', name: '1ra Generación', sharePercentage: 50 });
    await setDoc(doc(db, 'memberShares', 's1'), { propertyId: 'p1', memberEmail: 'member@lof.cl', tagId: 't1' });
    await setDoc(doc(db, 'memberShares', 's2'), { propertyId: 'p1', memberEmail: 'member2@lof.cl', tagId: 't1' });

    await setDoc(doc(db, 'notifications', 'n_member'), { userId: 'member1', type: 'booking_approved', isRead: false, createdAt: now });
    await setDoc(doc(db, 'notifications', 'n_admin'), { userId: 'admin1', type: 'booking_request', isRead: false, createdAt: now });

    await setDoc(doc(db, 'communityTopics', 'ct1'), { propertyId: 'p1', userId: 'member1', title: 'Hola', commentsCount: 0, pinned: false });
    await setDoc(doc(db, 'communityComments', 'cc1'), { topicId: 'ct1', userId: 'member1', content: 'hey' });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
describe('sin sesión', () => {
  test('no lee nada', async () => {
    await assertFails(getDoc(doc(as('anon'), 'properties/p1')));
    await assertFails(getDoc(doc(as('anon'), 'users/member1')));
    await assertFails(getDoc(doc(as('anon'), 'propertyPayments/pay_m1')));
  });
});

describe('users', () => {
  test('un usuario logueado puede leer perfiles', async () => {
    await assertSucceeds(getDoc(doc(as('member'), 'users/admin1')));
  });
  test('no puede crearse con rol admin', async () => {
    await assertFails(setDoc(doc(as('outsider'), 'users/newbie'), { uid: 'newbie', email: 'x@lof.cl', role: 'admin' }));
  });
  test('puede crear su propio perfil como member', async () => {
    const db = env.authenticatedContext('new1', { email: 'new1@lof.cl', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(db, 'users/new1'), { uid: 'new1', email: 'new1@lof.cl', displayName: 'N', photoURL: null, role: 'member' }));
  });
  test('puede cambiar nombre y foto, pero no su rol', async () => {
    await assertSucceeds(updateDoc(doc(as('member'), 'users/member1'), { displayName: 'Nuevo' }));
    await assertFails(updateDoc(doc(as('member'), 'users/member1'), { role: 'admin' }));
  });
  test('no puede editar a otro usuario', async () => {
    await assertFails(updateDoc(doc(as('member'), 'users/member2'), { displayName: 'Hack' }));
  });
});

describe('properties', () => {
  test('admin y miembro leen su propiedad', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), 'properties/p1')));
    await assertSucceeds(getDoc(doc(as('member'), 'properties/p1')));
  });
  test('un ajeno NO lee la propiedad', async () => {
    await assertFails(getDoc(doc(as('outsider'), 'properties/p1')));
  });
  test('un miembro con correo NO verificado no entra', async () => {
    await assertFails(getDoc(doc(asUnverified('member'), 'properties/p1')));
  });
  test('getUserProperties: consultas por admins / allowedEmails funcionan', async () => {
    const col = collection(as('member'), 'properties');
    await assertSucceeds(getDocs(query(col, where('allowedEmails', 'array-contains', 'member@lof.cl'))));
    await assertSucceeds(getDocs(query(collection(as('admin'), 'properties'), where('admins', 'array-contains', 'admin1'))));
  });
  test('listar TODAS las propiedades está prohibido', async () => {
    await assertFails(getDocs(collection(as('member'), 'properties')));
  });
  test('un miembro no puede editar la propiedad ni hacerse admin', async () => {
    await assertFails(updateDoc(doc(as('member'), 'properties/p1'), { admins: ['admin1', 'member1'] }));
    await assertFails(updateDoc(doc(as('member'), 'properties/p1'), { name: 'X' }));
  });
  test('un ajeno no puede hacerse admin de una propiedad ajena', async () => {
    await assertFails(updateDoc(doc(as('outsider'), 'properties/p1'), { admins: ['out1'] }));
  });
  test('el admin edita, pero no puede cambiar el dueño', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'properties/p1'), { name: 'Lof 1 B' }));
    await assertFails(updateDoc(doc(as('admin'), 'properties/p1'), { ownerId: 'member1' }));
  });
  test('crear propiedad: solo quedando como único admin', async () => {
    const db = as('member');
    await assertSucceeds(setDoc(doc(db, 'properties/mine'), {
      name: 'Mía', ownerId: 'member1', admins: ['member1'], allowedEmails: ['member@lof.cl'], settings: {},
    }));
    await assertFails(setDoc(doc(db, 'properties/sneaky'), {
      name: 'X', ownerId: 'member1', admins: ['member1', 'out1'], allowedEmails: ['member@lof.cl'], settings: {},
    }));
  });
});

describe('bookings', () => {
  test('un miembro ve el calendario de la propiedad', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'bookings'), where('propertyId', '==', 'p1'))));
  });
  test('un ajeno no ve reservas de la propiedad', async () => {
    await assertFails(getDocs(query(collection(as('outsider'), 'bookings'), where('propertyId', '==', 'p1'))));
  });
  test('"mis reservas" (por userId) funciona', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'bookings'), where('userId', '==', 'member1'))));
  });
  test('un miembro crea su reserva pendiente; no a nombre de otro ni ya confirmada', async () => {
    const db = as('member');
    const base = { propertyId: 'p1', totalCost: 1, startDate: Timestamp.now(), endDate: Timestamp.now() };
    await assertSucceeds(addDoc(collection(db, 'bookings'), { ...base, userId: 'member1', status: 'pending' }));
    await assertFails(addDoc(collection(db, 'bookings'), { ...base, userId: 'member2', status: 'pending' }));
    await assertFails(addDoc(collection(db, 'bookings'), { ...base, userId: 'member1', status: 'confirmed' }));
  });
  test('un ajeno no puede reservar', async () => {
    await assertFails(addDoc(collection(as('outsider'), 'bookings'), { propertyId: 'p1', userId: 'out1', status: 'pending' }));
  });
  test('el miembro no puede auto-confirmar su reserva; el admin sí', async () => {
    await assertFails(updateDoc(doc(as('member'), 'bookings/b1'), { status: 'confirmed', totalCost: 1 }));
    await assertSucceeds(updateDoc(doc(as('admin'), 'bookings/b2'), { status: 'confirmed' }));
  });
  test('el miembro edita en el lugar solo su reserva PENDIENTE, no la ajena ni una confirmada', async () => {
    await assertSucceeds(updateDoc(doc(as('member2'), 'bookings/b2'), { status: 'pending', totalCost: 2500 }));
    await assertFails(updateDoc(doc(as('member'), 'bookings/b2'), { status: 'pending' }));
    await assertFails(updateDoc(doc(as('member'), 'bookings/b1'), { status: 'pending', totalCost: 1500 }));
  });
  test('borrar: dueño o admin, no otro miembro', async () => {
    await assertFails(deleteDoc(doc(as('member2'), 'bookings/b1')));
    await assertSucceeds(deleteDoc(doc(as('member'), 'bookings/b1')));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'bookings/b2')));
  });

  describe('cierre de estadía (feedback)', () => {
    const feedback = (over = {}) => ({ mood: 'great', comment: 'Todo bien', submittedAt: Timestamp.now(), ...over });
    const daysAgo = n => Timestamp.fromDate(new Date(Date.now() - n * 86_400_000));
    const inDays = n => Timestamp.fromDate(new Date(Date.now() + n * 86_400_000));

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async ctx => {
        const db = ctx.firestore();
        const base = { propertyId: 'p1', userId: 'member1', totalCost: 1000 };
        await setDoc(doc(db, 'bookings', 'past'), { ...base, status: 'confirmed', startDate: daysAgo(5), endDate: daysAgo(2) });
        await setDoc(doc(db, 'bookings', 'future'), { ...base, status: 'confirmed', startDate: inDays(5), endDate: inDays(8) });
        await setDoc(doc(db, 'bookings', 'pastPending'), { ...base, status: 'pending', startDate: daysAgo(5), endDate: daysAgo(2) });
        await setDoc(doc(db, 'bookings', 'closed'), { ...base, status: 'confirmed', startDate: daysAgo(5), endDate: daysAgo(2), feedback: feedback() });
      });
    });

    test('el dueño cierra una estadía confirmada y terminada', async () => {
      await assertSucceeds(updateDoc(doc(as('member'), 'bookings/past'), { feedback: feedback() }));
    });
    test('no se puede cerrar antes de que termine', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/future'), { feedback: feedback() }));
    });
    test('no se puede cerrar una reserva que no fue confirmada', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/pastPending'), { feedback: feedback() }));
    });
    test('otro miembro no puede cerrar la estadía de alguien más', async () => {
      await assertFails(updateDoc(doc(as('member2'), 'bookings/past'), { feedback: feedback() }));
    });
    test('al cerrar no se puede tocar nada más (costo, estado)', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/past'), { feedback: feedback(), totalCost: 0 }));
      await assertFails(updateDoc(doc(as('member'), 'bookings/past'), { feedback: feedback(), status: 'pending' }));
    });
    test('el cierre es una sola vez: no se puede reescribir', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/closed'), { feedback: feedback({ comment: 'cambié de opinión' }) }));
    });
    test('valida el contenido: estado conocido, comentario corto, sin campos extra', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/past'), { feedback: feedback({ mood: 'excelente' }) }));
      await assertFails(updateDoc(doc(as('member'), 'bookings/past'), { feedback: feedback({ comment: 'x'.repeat(1001) }) }));
      await assertFails(updateDoc(doc(as('member'), 'bookings/past'), { feedback: { ...feedback(), extra: 1 } }));
    });
  });

  describe('solicitud de cambio (pendingChange)', () => {
    const daysAgo = n => Timestamp.fromDate(new Date(Date.now() - n * 86_400_000));
    const inDays = n => Timestamp.fromDate(new Date(Date.now() + n * 86_400_000));
    const change = (over = {}) => ({
      startDate: inDays(10), endDate: inDays(12), adults: 2, children: 1,
      selectedOptionalFees: [], totalCost: 90000, requestedAt: Timestamp.now(), ...over,
    });

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async ctx => {
        const db = ctx.firestore();
        const base = { propertyId: 'p1', userId: 'member1', totalCost: 60000, adults: 2, children: 0 };
        await setDoc(doc(db, 'bookings', 'conf'), { ...base, status: 'confirmed', startDate: inDays(5), endDate: inDays(7) });
        await setDoc(doc(db, 'bookings', 'confPast'), { ...base, status: 'confirmed', startDate: daysAgo(5), endDate: daysAgo(2) });
        await setDoc(doc(db, 'bookings', 'withChange'), { ...base, status: 'confirmed', startDate: inDays(5), endDate: inDays(7), pendingChange: change() });
      });
    });

    test('el dueño pide un cambio sobre una reserva confirmada, futura o ya terminada', async () => {
      await assertSucceeds(updateDoc(doc(as('member'), 'bookings/conf'), { pendingChange: change() }));
      await assertSucceeds(updateDoc(doc(as('member'), 'bookings/confPast'), { pendingChange: change({ startDate: daysAgo(5), endDate: daysAgo(3) }) }));
    });
    test('pedir el cambio NO modifica los valores aprobados ni el estado (el cobro sigue igual)', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/conf'), { pendingChange: change(), totalCost: 1 }));
      await assertFails(updateDoc(doc(as('member'), 'bookings/conf'), { pendingChange: change(), status: 'pending' }));
      await assertFails(updateDoc(doc(as('member'), 'bookings/conf'), { startDate: inDays(20) }));
    });
    test('una reserva confirmada ya no puede volver a pending por la vía vieja', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/conf'), { status: 'pending', totalCost: 1 }));
    });
    test('el dueño retira su solicitud', async () => {
      await assertSucceeds(updateDoc(doc(as('member'), 'bookings/withChange'), { pendingChange: deleteField() }));
    });
    test('otro miembro no puede pedir ni retirar cambios ajenos', async () => {
      await assertFails(updateDoc(doc(as('member2'), 'bookings/conf'), { pendingChange: change() }));
      await assertFails(updateDoc(doc(as('member2'), 'bookings/withChange'), { pendingChange: deleteField() }));
    });
    test('la propuesta debe ser válida (campos, fechas, personas, costo)', async () => {
      const db = as('member');
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: { ...change(), extra: 1 } }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: change({ startDate: inDays(12), endDate: inDays(10) }) }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: change({ adults: 0 }) }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: change({ totalCost: -5 }) }));
    });
    test('el cierre de estadía no puede colarse junto con una solicitud', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/confPast'), {
        pendingChange: change(),
        feedback: { mood: 'great', comment: '', submittedAt: Timestamp.now() },
      }));
    });
    test('el admin aprueba aplicando la propuesta y limpiándola', async () => {
      await assertSucceeds(updateDoc(doc(as('admin'), 'bookings/withChange'), {
        startDate: inDays(10), endDate: inDays(12), totalCost: 90000, pendingChange: deleteField(),
      }));
    });
    test('el motivo es opcional pero debe ser texto corto', async () => {
      const db = as('member');
      await assertSucceeds(updateDoc(doc(db, 'bookings/confPast'), { pendingChange: change({ reason: 'Nos fuimos un día antes' }) }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: change({ reason: 'x'.repeat(301) }) }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { pendingChange: change({ reason: 5 }) }));
    });
    test('un miembro NO puede escribirse ajustes ni auditoría (mueven plata), ni al crear ni al editar', async () => {
      const adj = [{ amount: -50000, period: '2026-12', createdAt: Timestamp.now() }];
      const db = as('member');
      await assertFails(addDoc(collection(db, 'bookings'), {
        propertyId: 'p1', userId: 'member1', status: 'pending', totalCost: 1, startDate: Timestamp.now(), endDate: Timestamp.now(), adjustments: adj,
      }));
      await assertFails(updateDoc(doc(db, 'bookings/b2'), { adjustments: adj }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { adjustments: adj }));
      await assertFails(updateDoc(doc(db, 'bookings/conf'), { changeLog: [] }));
    });
    test('el admin sí aprueba con ajuste y registro de cambios', async () => {
      await assertSucceeds(updateDoc(doc(as('admin'), 'bookings/withChange'), {
        totalCost: 90000, pendingChange: deleteField(),
        adjustments: [{ amount: 30000, period: '2026-12', createdAt: Timestamp.now() }],
        changeLog: [{ at: Timestamp.now(), by: 'Admin', fromTotal: 60000, toTotal: 90000, adjustment: 30000 }],
      }));
    });
    test('el dueño no puede aplicarse a sí mismo la propuesta', async () => {
      await assertFails(updateDoc(doc(as('member'), 'bookings/withChange'), {
        startDate: inDays(10), endDate: inDays(12), totalCost: 90000, pendingChange: deleteField(),
      }));
    });
  });
});

describe('contactos útiles (propertyContacts)', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'propertyContacts', 'c1'), {
        propertyId: 'p1', name: 'Gasfíter Juan', category: 'plumber', phone: '+56912345678',
      });
    });
  });

  test('un miembro ve los contactos de su propiedad (consulta real de la app)', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'propertyContacts'), where('propertyId', '==', 'p1'))));
  });
  test('un ajeno no los ve', async () => {
    await assertFails(getDocs(query(collection(as('outsider'), 'propertyContacts'), where('propertyId', '==', 'p1'))));
  });
  test('un miembro no puede crear, editar ni borrar; el admin sí', async () => {
    const data = { propertyId: 'p1', name: 'Lavandería', category: 'laundry', phone: '+56987654321' };
    await assertFails(addDoc(collection(as('member'), 'propertyContacts'), data));
    await assertFails(updateDoc(doc(as('member'), 'propertyContacts/c1'), { phone: '+569' }));
    await assertFails(deleteDoc(doc(as('member'), 'propertyContacts/c1')));

    await assertSucceeds(addDoc(collection(as('admin'), 'propertyContacts'), data));
    await assertSucceeds(updateDoc(doc(as('admin'), 'propertyContacts/c1'), { phone: '+56911111111' }));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'propertyContacts/c1')));
  });
  test('un admin no puede crear contactos en una propiedad ajena ni mover uno a otra', async () => {
    await assertFails(addDoc(collection(as('admin'), 'propertyContacts'), { propertyId: 'p2', name: 'X', category: 'other', phone: '12345678' }));
    await assertFails(updateDoc(doc(as('admin'), 'propertyContacts/c1'), { propertyId: 'p2' }));
  });
});

describe('cuotas por miembro (propertyPayments) — "solo lo suyo, el admin ve todo"', () => {
  test('el miembro lee SU cuota', async () => {
    await assertSucceeds(getDoc(doc(as('member'), 'propertyPayments/pay_m1')));
  });
  test('el miembro NO lee la cuota de otro', async () => {
    await assertFails(getDoc(doc(as('member'), 'propertyPayments/pay_m2')));
  });
  test('el miembro NO lee la caja del admin (movimientos sin memberEmail)', async () => {
    await assertFails(getDoc(doc(as('member'), 'propertyPayments/pay_ledger')));
  });
  test('consulta "mis cuotas" funciona', async () => {
    const col = collection(as('member'), 'propertyPayments');
    await assertSucceeds(getDocs(query(col, where('propertyId', '==', 'p1'), where('memberEmail', '==', 'member@lof.cl'))));
    await assertSucceeds(getDocs(query(col, where('memberEmail', '==', 'member@lof.cl'))));
  });
  test('listar TODAS las cuotas de la propiedad está prohibido a un miembro', async () => {
    await assertFails(getDocs(query(collection(as('member'), 'propertyPayments'), where('propertyId', '==', 'p1'))));
    await assertFails(getDocs(query(collection(as('member'), 'propertyPayments'), where('propertyId', '==', 'p1'), where('period', '==', '2026-11'))));
  });
  test('no puede pedir las cuotas de OTRO correo', async () => {
    await assertFails(getDocs(query(collection(as('member'), 'propertyPayments'), where('memberEmail', '==', 'member2@lof.cl'))));
  });
  test('el admin lee y lista todo', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), 'propertyPayments/pay_m2')));
    await assertSucceeds(getDoc(doc(as('admin'), 'propertyPayments/pay_ledger')));
    await assertSucceeds(getDocs(query(collection(as('admin'), 'propertyPayments'), where('propertyId', '==', 'p1'), where('period', '==', '2026-11'))));
  });
  test('un ajeno no lee nada', async () => {
    await assertFails(getDoc(doc(as('outsider'), 'propertyPayments/pay_m1')));
  });

  test('"Ya pagué": el miembro registra el aviso en su cuota impaga', async () => {
    await assertSucceeds(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), {
      reportedPaidAt: Timestamp.now(),
      proofPath: 'proofs/p1/member1/pay_m1_comprobante.png',
      updatedAt: Timestamp.now(),
    }));
  });
  test('el comprobante debe estar en SU carpeta', async () => {
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), {
      reportedPaidAt: Timestamp.now(),
      proofPath: 'proofs/p1/member2/otro.png',
      updatedAt: Timestamp.now(),
    }));
  });
  test('el miembro NO puede marcarse como pagado ni cambiar el monto', async () => {
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), { paidDate: '2026-11-05' }));
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), { amount: 1 }));
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), { reportedPaidAt: Timestamp.now(), amount: 1 }));
  });
  test('el miembro NO puede avisar el pago de OTRO', async () => {
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m2'), { reportedPaidAt: Timestamp.now(), updatedAt: Timestamp.now() }));
  });
  test('una cuota ya pagada no admite avisos', async () => {
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_paid'), { reportedPaidAt: Timestamp.now(), updatedAt: Timestamp.now() }));
  });
  test('el miembro no puede borrar su aviso (solo el admin lo rechaza)', async () => {
    await assertSucceeds(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), { reportedPaidAt: Timestamp.now(), updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(doc(as('member'), 'propertyPayments/pay_m1'), { reportedPaidAt: deleteField(), updatedAt: Timestamp.now() }));
    await assertSucceeds(updateDoc(doc(as('admin'), 'propertyPayments/pay_m1'), { reportedPaidAt: deleteField() }));
  });
  test('el admin confirma el pago y puede crear/borrar registros', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'propertyPayments/pay_m1'), { paidDate: '2026-11-05', status: 'paid' }));
    await assertSucceeds(addDoc(collection(as('admin'), 'propertyPayments'), { propertyId: 'p1', title: 'x', amount: 1, type: 'incoming' }));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'propertyPayments/pay_ledger')));
  });
  test('un miembro no crea ni borra registros de caja', async () => {
    await assertFails(addDoc(collection(as('member'), 'propertyPayments'), { propertyId: 'p1', memberEmail: 'member@lof.cl', amount: 0 }));
    await assertFails(deleteDoc(doc(as('member'), 'propertyPayments/pay_m1')));
  });
});

describe('estructura de cuotas: tags y shares', () => {
  test('un miembro NO lee los tags', async () => {
    await assertFails(getDoc(doc(as('member'), 'memberTags/t1')));
  });
  test('un miembro lee SOLO su propia asignación', async () => {
    await assertSucceeds(getDoc(doc(as('member'), 'memberShares/s1')));
    await assertFails(getDoc(doc(as('member'), 'memberShares/s2')));
    await assertFails(getDocs(query(collection(as('member'), 'memberShares'), where('propertyId', '==', 'p1'))));
  });
  test('el admin lee y escribe tags y shares', async () => {
    await assertSucceeds(getDocs(query(collection(as('admin'), 'memberShares'), where('propertyId', '==', 'p1'))));
    await assertSucceeds(getDoc(doc(as('admin'), 'memberTags/t1')));
    await assertSucceeds(addDoc(collection(as('admin'), 'memberShares'), { propertyId: 'p1', memberEmail: 'member@lof.cl' }));
  });
  test('un miembro no puede cambiarse su cuota', async () => {
    await assertFails(updateDoc(doc(as('member'), 'memberShares/s1'), { customAmount: 0 }));
  });
});

describe('gastos comunes', () => {
  test('todo miembro ve la lista (transparencia)', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'sharedExpenses'), where('propertyId', '==', 'p1'))));
  });
  test('un ajeno no la ve', async () => {
    await assertFails(getDocs(query(collection(as('outsider'), 'sharedExpenses'), where('propertyId', '==', 'p1'))));
  });
  test('solo el admin crea/borra gastos', async () => {
    await assertFails(addDoc(collection(as('member'), 'sharedExpenses'), { propertyId: 'p1', name: 'x', amount: 1 }));
    await assertFails(deleteDoc(doc(as('member'), 'sharedExpenses/e1')));
    await assertSucceeds(addDoc(collection(as('admin'), 'sharedExpenses'), { propertyId: 'p1', name: 'x', amount: 1 }));
  });
});

describe('notifications', () => {
  test('cada uno lee las suyas', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'notifications'), where('userId', '==', 'member1'))));
    await assertFails(getDoc(doc(as('member'), 'notifications/n_admin')));
    await assertFails(getDocs(query(collection(as('member'), 'notifications'), where('userId', '==', 'admin1'))));
  });
  test('se puede crear un aviso para otro usuario (flujo actual de la app)', async () => {
    await assertSucceeds(addDoc(collection(as('member'), 'notifications'), {
      userId: 'admin1', type: 'payment_reported', data: { userName: 'x' }, isRead: false, createdAt: serverTimestamp(),
    }));
  });
  test('solo el destinatario marca como leída, y nada más', async () => {
    await assertSucceeds(updateDoc(doc(as('member'), 'notifications/n_member'), { isRead: true }));
    await assertFails(updateDoc(doc(as('member'), 'notifications/n_admin'), { isRead: true }));
    await assertFails(updateDoc(doc(as('member'), 'notifications/n_member'), { userId: 'admin1' }));
  });
});

describe('comunidad', () => {
  test('un miembro lee y publica; un ajeno no', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'communityTopics'), where('propertyId', '==', 'p1'))));
    await assertFails(getDocs(query(collection(as('outsider'), 'communityTopics'), where('propertyId', '==', 'p1'))));
    await assertSucceeds(addDoc(collection(as('member'), 'communityTopics'), {
      propertyId: 'p1', userId: 'member1', title: 't', content: 'c', commentsCount: 0, pinned: false,
    }));
    await assertFails(addDoc(collection(as('outsider'), 'communityTopics'), {
      propertyId: 'p1', userId: 'out1', title: 't', content: 'c', commentsCount: 0, pinned: false,
    }));
  });
  test('un miembro no puede destacar un tema; el admin sí', async () => {
    await assertFails(updateDoc(doc(as('member'), 'communityTopics/ct1'), { pinned: true }));
    await assertSucceeds(updateDoc(doc(as('admin'), 'communityTopics/ct1'), { pinned: true }));
  });
  test('cualquier miembro puede subir el contador de comentarios, nada más', async () => {
    await assertSucceeds(updateDoc(doc(as('member2'), 'communityTopics/ct1'), { commentsCount: 1 }));
    await assertFails(updateDoc(doc(as('member2'), 'communityTopics/ct1'), { title: 'hack' }));
  });
  test('comentarios: leer/crear siendo miembro, borrar autor o admin', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'communityComments'), where('topicId', '==', 'ct1'))));
    await assertFails(getDocs(query(collection(as('outsider'), 'communityComments'), where('topicId', '==', 'ct1'))));
    await assertSucceeds(addDoc(collection(as('member2'), 'communityComments'), { topicId: 'ct1', userId: 'member2', content: 'x' }));
    await assertFails(deleteDoc(doc(as('member2'), 'communityComments/cc1')));
    await assertSucceeds(deleteDoc(doc(as('member'), 'communityComments/cc1')));
  });
  test('borrar un tema: autor o admin, no otro miembro', async () => {
    await assertFails(deleteDoc(doc(as('member2'), 'communityTopics/ct1')));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'communityTopics/ct1')));
  });
});
