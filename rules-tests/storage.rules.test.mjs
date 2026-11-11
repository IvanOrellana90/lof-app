// Tests de storage.rules.proposed. Usan firestore.get() entre servicios, así que el
// emulador de Firestore también debe estar corriendo (lo hace `npm run test:emulator`).
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';

const here = dirname(fileURLToPath(import.meta.url));
const STORAGE_RULES = readFileSync(resolve(here, '../storage.rules.proposed'), 'utf8');
const FIRESTORE_RULES = readFileSync(resolve(here, '../firestore.rules.proposed'), 'utf8');

const PEOPLE = {
  admin: { uid: 'admin1', email: 'admin@lof.cl' },
  member: { uid: 'member1', email: 'member@lof.cl' },
  member2: { uid: 'member2', email: 'member2@lof.cl' },
  outsider: { uid: 'out1', email: 'out@lof.cl' },
};

let env;

const as = who => {
  if (who === 'anon') return env.unauthenticatedContext().storage();
  const p = PEOPLE[who];
  return env.authenticatedContext(p.uid, { email: p.email, email_verified: true }).storage();
};

const bytes = n => new Uint8Array(n).fill(1);
const PNG = { contentType: 'image/png' };
const PDF = { contentType: 'application/pdf' };
const PROOF = 'proofs/p1/member1/pay_m1_comprobante.png';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lof',
    firestore: { rules: FIRESTORE_RULES },
    storage: { rules: STORAGE_RULES },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'properties', 'p1'), {
      name: 'Lof 1', ownerId: 'admin1', admins: ['admin1'],
      allowedEmails: ['admin@lof.cl', 'member@lof.cl', 'member2@lof.cl'], settings: {},
    });
    // Un comprobante ya subido por member1, para probar lecturas
    await uploadBytes(ref(ctx.storage(), PROOF), bytes(10), PNG);
  });
});

describe('fotos de perfil', () => {
  test('el dueño sube una imagen', async () => {
    await assertSucceeds(uploadBytes(ref(as('member'), 'profiles/member1/foto.png'), bytes(100), PNG));
  });
  test('no puede subir a la carpeta de otro', async () => {
    await assertFails(uploadBytes(ref(as('member'), 'profiles/member2/foto.png'), bytes(100), PNG));
  });
  test('solo imágenes y menos de 2 MB', async () => {
    await assertFails(uploadBytes(ref(as('member'), 'profiles/member1/x.pdf'), bytes(100), PDF));
    await assertFails(uploadBytes(ref(as('member'), 'profiles/member1/grande.png'), bytes(2 * 1024 * 1024 + 1), PNG));
  });
  test('cualquier usuario logueado la ve; sin sesión no', async () => {
    await assertSucceeds(uploadBytes(ref(as('member'), 'profiles/member1/foto.png'), bytes(10), PNG));
    await assertSucceeds(getBytes(ref(as('outsider'), 'profiles/member1/foto.png')));
    await assertFails(getBytes(ref(as('anon'), 'profiles/member1/foto.png')));
  });
});

describe('comprobantes de pago', () => {
  test('un miembro sube imagen o PDF a SU carpeta', async () => {
    await assertSucceeds(uploadBytes(ref(as('member'), 'proofs/p1/member1/a.png'), bytes(100), PNG));
    await assertSucceeds(uploadBytes(ref(as('member'), 'proofs/p1/member1/b.pdf'), bytes(100), PDF));
  });
  test('no puede subir a la carpeta de otro miembro', async () => {
    await assertFails(uploadBytes(ref(as('member'), 'proofs/p1/member2/a.png'), bytes(100), PNG));
  });
  test('un ajeno a la propiedad no puede subir comprobantes', async () => {
    await assertFails(uploadBytes(ref(as('outsider'), 'proofs/p1/out1/a.png'), bytes(100), PNG));
  });
  test('el límite es 5 MB y solo imagen o PDF', async () => {
    await assertFails(uploadBytes(ref(as('member'), 'proofs/p1/member1/grande.png'), bytes(5 * 1024 * 1024 + 1), PNG));
    await assertFails(uploadBytes(ref(as('member'), 'proofs/p1/member1/x.html'), bytes(100), { contentType: 'text/html' }));
  });
  test('lo leen el autor y el admin', async () => {
    await assertSucceeds(getBytes(ref(as('member'), PROOF)));
    await assertSucceeds(getBytes(ref(as('admin'), PROOF)));
  });
  test('NO lo lee otro miembro, ni un ajeno, ni sin sesión', async () => {
    await assertFails(getBytes(ref(as('member2'), PROOF)));
    await assertFails(getBytes(ref(as('outsider'), PROOF)));
    await assertFails(getBytes(ref(as('anon'), PROOF)));
  });
  test('es evidencia: el autor no puede borrarlo', async () => {
    await assertFails(deleteObject(ref(as('member'), PROOF)));
  });
  test('es evidencia: el admin no puede borrarlo', async () => {
    await assertFails(deleteObject(ref(as('admin'), PROOF)));
  });
  test('es evidencia: el autor no puede reemplazarlo subiendo otro archivo a la misma ruta', async () => {
    await assertFails(uploadBytes(ref(as('member'), PROOF), bytes(20), PNG));
  });
});

describe('rutas no previstas', () => {
  test('todo lo demás está denegado por defecto', async () => {
    await assertFails(uploadBytes(ref(as('admin'), 'otra/cosa.png'), bytes(10), PNG));
    await assertFails(getBytes(ref(as('admin'), 'otra/cosa.png')));
  });
});
