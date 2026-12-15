# Reglas de seguridad propuestas

Estado actual: `firestore.rules` y `storage.rules` dejan que **cualquier usuario logueado lea y escriba
todo** (incluso hacerse admin de una propiedad ajena). Las versiones `*.proposed` de la raíz aplican:

| Rol | Puede |
|---|---|
| **Admin** de la propiedad | gestionar todo en ella: miembros, tarifas, gastos, tags, caja, cuotas de todos |
| **Miembro** (correo en `allowedEmails`) | ver propiedad, calendario, comunidad y **gastos comunes**; ver **solo sus propias cuotas**; avisar su pago |
| Cualquier otro | nada de esa propiedad |

## Cómo probarlas

Requiere **JDK 21 o superior** (`firebase-tools` 15 ya no arranca emuladores con Java < 21).

```bash
cd rules-tests
npm install
npm run test:emulator
```

Cubre **88 casos** (74 de Firestore y 14 de Storage; incluye cierre de estadía, solicitudes de cambio y contactos): aislamiento entre propiedades, miembro vs admin,
"solo lo suyo" en cuotas, el flujo de "Ya pagué" (qué campos puede tocar el miembro), consultas reales de
la app (`getUserProperties`, "mis cuotas", calendario), intentos de escalada (hacerse admin, auto-confirmar
reserva, marcarse pagado) y la inmutabilidad de los comprobantes (no se borran ni se reemplazan).

Los tests de Storage levantan también el emulador de Firestore, porque las reglas usan `firestore.get()`
para saber si quien sube es miembro o admin de la propiedad.

> **Estado:** 88/88 pasando contra los emuladores (Firestore + Storage) con JDK 21.
> Detectaron un agujero real en la primera versión de las reglas de Storage (un miembro podía
> sobrescribir su propio comprobante); ya está corregido con `resource == null` en el `create`.
> Esto prueba las reglas en el emulador, **no** reemplaza el humo manual del paso 6.

## Orden de despliegue (importa)

1. **Desplegar primero la app nueva** (`npm run deploy`). El cliente viejo hace lecturas que las reglas
   nuevas rechazan (`getUserGlobalExpenses`, lectura de la colección `properties` completa, etc.).
2. **Que un admin de cada propiedad la abra una vez.** La generación automática migra las cuotas viejas
   (les agrega `memberEmail`/`period`) y crea las del mes. Sin eso, los miembros no verían sus cuotas
   antiguas: las reglas identifican "mis cuotas" por `memberEmail`.
3. **Correr los tests** (arriba).
4. Desplegar reglas de Firestore:
   ```bash
   cp firestore.rules.proposed firestore.rules
   firebase deploy --only firestore:rules
   ```
5. Desplegar reglas de Storage (la CLI pedirá otorgar a Storage el rol sobre Firestore; aceptar):
   ```bash
   cp storage.rules.proposed storage.rules
   firebase deploy --only storage
   ```
   Luego, en producción y con una cuenta **miembro** y una **admin**: subir foto de perfil; avisar un pago
   con comprobante; que el admin abra el comprobante; que otro miembro NO pueda. (El emulador no valida el
   paso de IAM entre Storage y Firestore: solo existe en el proyecto real.)
6. **Probar a mano con dos cuentas** (miembro y admin) los flujos principales antes de dar por cerrado.

**Rollback:** `git checkout firestore.rules storage.rules` y volver a desplegar.

## Limitaciones conocidas (no resueltas por estas reglas)

- **Correos de todos los usuarios visibles** para cualquier usuario logueado (`users` es de lectura abierta
  porque la app resuelve nombres/fotos al vuelo). Cerrarlo exige denormalizar nombre y foto.
- **Notificaciones falsificables**: cualquiera logueado puede crear avisos para otro usuario. Se cierra
  moviéndolas a una Cloud Function.
- Los **datos bancarios** (`properties.settings.bankDetails`) los lee todo miembro: los necesita para pagar.
- Las reglas confían en el **correo verificado** de Google para decidir pertenencia.
