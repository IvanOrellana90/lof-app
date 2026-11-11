# Plan de seguridad (documento vivo)

Este archivo es el **registro único** de hallazgos de seguridad de lof-app y el plan para cerrarlos.
No es un informe que se escribe una vez: cada vez que se encuentra algo, se agrega una fila.

## 1. Reglas del juego

1. **Todo hallazgo se registra** (tabla §3) con evidencia: archivo/línea, comando o test. Sin evidencia no entra.
2. **Todo fix sale con su verificación**: un test en `rules-tests/` si es una regla, o un paso de la
   checklist (§5) si no se puede automatizar. "Lo arreglé" sin prueba no cuenta como cerrado.
3. **El cliente nunca es una frontera de seguridad.** `PropertyGuard`, ocultar botones o filtrar listas es
   UX. Lo que protege son las reglas de Firestore/Storage (y, cuando haga falta, Cloud Functions).
4. **Lo que no se puede probar en el emulador se anota como "pendiente de humo en producción"**, no como cerrado.
5. Un hallazgo pasa por: `Abierto → Fix listo → Desplegado → Verificado`. Solo "Verificado" es cerrado.

## 2. Escala de severidad

| Sev | Criterio | Plazo objetivo |
|---|---|---|
| **Crítica** | Cualquier usuario logueado lee/escribe datos ajenos o escala privilegios | Antes de la próxima publicación |
| **Alta** | Un miembro puede alterar dinero o datos de otros con esfuerzo bajo | Próxima ola |
| **Media** | Fuga limitada, abuso posible, o requiere condiciones especiales | En 1–2 olas |
| **Baja** | Endurecimiento, defensa en profundidad | Cuando convenga |
| **Aceptado** | Riesgo conocido y asumido por una razón escrita | Revisar cada trimestre |

## 3. Registro de hallazgos

| ID | Sev | Hallazgo | Evidencia | Estado | Fix / siguiente paso | Cómo se verifica |
|---|---|---|---|---|---|---|
| SEC-001 | Crítica | Reglas de Firestore abiertas: cualquier usuario logueado lee y escribe TODO, incluso hacerse admin | `firestore.rules` (`allow read, write: if request.auth != null`) | **Fix listo, sin desplegar** | `firestore.rules.proposed` (modelo admin / miembro / ajeno) | 54 tests en `rules-tests/firestore.rules.test.mjs` + humo en producción (§5.3) |
| SEC-002 | Crítica | Reglas de Storage abiertas: cualquiera logueado lee/escribe todo | `storage.rules` | **Fix listo, sin desplegar** | `storage.rules.proposed` | 14 tests en `rules-tests/storage.rules.test.mjs` + humo en producción (IAM Storage↔Firestore) |
| SEC-003 | Alta | Comprobantes de pago sobrescribibles por su autor (evidencia mutable) | Test `no puede reemplazarlo…` falló en la 1.ª versión | **Verificado** (en emulador) | `resource == null` en el `create` de `proofs/` | Test en el repo |
| SEC-004 | Alta | **Un miembro puede alterar el `totalCost` de su reserva** y las cuotas se calculan con ese campo (`paymentsService` usa `b.totalCost`) | `bookingService.updateBooking`, regla `bookings` (el dueño puede editar cualquier campo) | **Abierto** | Ola 1: el admin fija un `approvedTotalCost` al aprobar; las cuotas usan ese valor; la regla restringe los campos que el dueño puede tocar | Test de reglas + prueba manual: editar `totalCost` desde DevTools no cambia la cuota |
| SEC-005 | Media | Sin registro de quién confirmó un pago (solo `paidDate`) | `markPaymentAsPaid` | **Abierto** | Ola 1: guardar `paidBy` (uid) y exigir en regla que sea `request.auth.uid` | Test de reglas |
| SEC-006 | Media | Cualquier usuario logueado lista los **correos de todos los usuarios** (`users` de lectura abierta) | `getBookings` y `getAllUsers` leen la colección completa | **Abierto** (limitación documentada en las reglas) | Ola 3: denormalizar nombre y foto en reservas/gastos y restringir `users` a lectura propia | Test: un miembro no puede listar `users` |
| SEC-007 | Media | Notificaciones falsificables: cualquiera logueado crea avisos para cualquiera | Regla `notifications` (`create`) | **Abierto** | Ola 3: moverlas a una Cloud Function que valide quién notifica a quién | Test de reglas (`create` denegado al cliente) |
| SEC-008 | Media | Dependencias con avisos: `react-router` (los que aplican: open redirect en `<Link>`/`useNavigate`), `websocket-driver` (transitivo, RTDB no usado) | `npm audit --omit=dev` → 7 (1 mod, 4 alta, 2 crít) | **Abierto**, fix de versión menor | `npm audit fix` + prueba de navegación | `npm audit --omit=dev` sin altas/críticas aplicables |
| SEC-009 | Media | `xlsx@0.18.5` sin parche en npm (prototype pollution, ReDoS). Hoy solo se **escribe** (export), por lo que la parte de lectura no es explotable | `npm audit` → "No fix available" | **Abierto** | Ola 2: pasar a SheetJS 0.20.x desde su CDN oficial o a `exceljs` | Export de Pagos y Gastos sigue generando el mismo archivo |
| SEC-010 | Media | Sin cabeceras de seguridad en Hosting (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`) | `firebase.json` sin `headers` | **Abierto** | Ola 2: agregar `headers` en `firebase.json` y una CSP probada | Revisar con DevTools / securityheaders.com tras el deploy |
| SEC-011 | Media | Sin App Check ni restricción de la API key: la clave de Firebase es pública por diseño, pero sin restricciones cualquiera puede usar tu proyecto fuera de la app | `src/services/firebase.ts` | **Pendiente de verificar en consola** | Restringir la key por referrer y por API; activar App Check (reCAPTCHA) | Captura de la consola GCP; llamada desde otro origen rechazada |
| SEC-012 | Baja | Suplantación de nombre en comunidad: `userName` es texto libre en el documento | Regla `communityTopics` solo valida `userId` | **Abierto** | Validar `userName == users/{uid}.displayName` en la regla o dejar de denormalizar | Test de reglas |
| SEC-013 | Baja | Sin límites de tamaño ni de forma en campos de texto (contenido, títulos) → abuso de almacenamiento | Reglas sin `size()` | **Abierto** | Validar `size()` en las reglas de creación | Test de reglas |
| SEC-014 | Baja | Pertenencia por **correo**: si una dirección cambia de dueño, hereda acceso | `allowedEmails` | **Aceptado** | Exigimos `email_verified`; revisar si se usa un dominio propio | Revisión trimestral de `allowedEmails` |
| SEC-015 | Baja | Datos bancarios legibles por todo miembro (están en `properties.settings`) | Necesarios para pagar | **Aceptado** | — | — |
| SEC-016 | Baja | Deriva de reglas: `npm run deploy` solo despliega Hosting; las reglas se despliegan aparte y nadie las revalida | `package.json` (`deploy`) | **Abierto** | Un script `deploy:rules` que ejecute los tests antes de desplegar | El script falla si un test falla |
| SEC-017 | — | Sin backups ni recuperación ante borrados (¿PITR de Firestore?) | No verificable desde el código | **Pendiente de verificar en consola** | Activar PITR/exports programados | Restauración de prueba |

## 4. Plan por olas

### Ola 0 — Publicar lo que ya está listo (SEC-001, 002, 003)
Es lo más importante y ya está hecho y probado. Seguir el orden de `rules-tests/README.md`
(app nueva → admin abre cada propiedad → tests → reglas → humo).

### Ola 1 — Integridad del dinero (SEC-004, 005)
1. Al aprobar una reserva, el admin guarda `approvedTotalCost` (calculado con las tarifas de ese momento).
2. `syncMonthlyExpensesToPayments` usa `approvedTotalCost`, no el campo editable.
3. Regla: el dueño solo puede tocar `startDate, endDate, adults, children, selectedOptionalFees, totalCost, updatedAt`
   (nunca `approvedTotalCost` ni `status` distinto de `pending`).
4. `markPaymentAsPaid` guarda `paidBy`; la regla exige `paidBy == request.auth.uid`.
5. En la pantalla de aprobación, mostrar el precio recalculado junto al guardado y marcar discrepancias.

### Ola 2 — Perímetro (SEC-008, 009, 010, 011)
`npm audit fix` y prueba de navegación · reemplazar `xlsx` · cabeceras de Hosting y CSP · restringir la API key
y activar App Check en modo monitor antes de forzarlo.

### Ola 3 — Arquitectura (SEC-006, 007, 012, 013)
Cloud Functions para notificaciones (requiere plan Blaze) · denormalizar nombre/foto y cerrar `users` ·
validación de campos en reglas. Es la ola más cara: conviene agendarla cuando haya más usuarios o datos sensibles.

## 5. Qué verificar

### 5.1 En cada cambio (antes de commitear)
- [ ] `npx tsc -p tsconfig.app.json --noEmit` sin errores.
- [ ] Si tocaste reglas o consultas a Firestore/Storage: `cd rules-tests && npm run test:emulator` (requiere JDK 21).
- [ ] Si agregaste una consulta nueva: ¿la permite alguna regla **como miembro**? (los tests de "consultas reales" existen para eso).
- [ ] Si agregaste un campo a un documento con reglas por campo (`affectedKeys().hasOnly`): ¿está en la lista permitida?

### 5.2 En cada publicación
- [ ] `npm audit --omit=dev`: sin altas/críticas **aplicables** (documentar las que se descartan y por qué).
- [ ] Ningún `.env`, clave privada ni cuenta de servicio en `git ls-files`.
- [ ] Orden de despliegue respetado (app → migración → tests → reglas).

### 5.3 Humo manual en producción (con dos cuentas: miembro y admin)
| Acción | Miembro | Admin |
|---|---|---|
| Ver su cuota del mes | ✅ ve la suya | ✅ ve la suya |
| Ver la cuota de otro miembro | ❌ (ni por URL ni por DevTools) | ✅ en Cobranza |
| Avisar un pago con comprobante | ✅ | — |
| Confirmar / rechazar un aviso | ❌ | ✅ |
| Abrir el comprobante de otro | ❌ | ✅ |
| Reemplazar o borrar un comprobante ya subido | ❌ | ❌ |
| Editar tarifas, miembros, admins | ❌ | ✅ |
| Marcar su propia reserva como confirmada | ❌ | ✅ (las de otros) |
| Leer una propiedad a la que no pertenece | ❌ | ❌ |
| Subir foto de perfil | ✅ | ✅ |

### 5.4 Revisión trimestral
- [ ] `allowedEmails` de cada propiedad: ¿siguen siendo personas vigentes?
- [ ] Lista de admins por propiedad.
- [ ] Consola GCP: restricciones de la API key, App Check, dominios autorizados de Auth, backups (SEC-011, 017).
- [ ] Revisar los riesgos "Aceptado" (SEC-014, 015).

## 6. Cómo registrar un hallazgo nuevo

Copiar una fila de §3 y completar: **ID** correlativo · **severidad** según §2 · **hallazgo** en una frase ·
**evidencia** (archivo:línea, comando, test que falla) · **estado** · **fix** · **verificación**.
Si el fix es una regla, el test que lo prueba se escribe **primero** y debe fallar antes de arreglarlo.
