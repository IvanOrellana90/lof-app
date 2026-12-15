# Deploy automático (GitHub Actions → Firebase)

| Evento | Workflow | Qué hace |
| --- | --- | --- |
| Pull Request | `.github/workflows/preview.yml` | Tests + build y publica en una URL temporal (7 días), comentada en el PR |
| Push a `master` | `.github/workflows/deploy.yml` | Tests + build y despliega **Hosting + reglas de Firestore** |

**No** se despliegan Cloud Functions (`functions/`) ni las reglas de Storage:

- Functions siguen siendo manuales con `firebase deploy --only functions`.
- Storage: el proyecto `lof-app` todavía no tiene Firebase Storage configurado (no existe ningún bucket), así que `firebase deploy` falla con "Firebase Storage has not been set up". Cuando se configure (Firebase Console → Storage → Comenzar), volver a agregar `storage` al `--only` de `deploy.yml`.

## Configuración (una sola vez)

### 1. Service account

En Google Cloud Console → proyecto `lof-app` → IAM y administración → Cuentas de servicio → crear `github-deploy`.
Roles (mínimos para Hosting + reglas):

- Administrador de Firebase Hosting (`roles/firebasehosting.admin`)
- Administrador de reglas de Firebase (`roles/firebaserules.admin`)
- Visualizador de Firebase (`roles/firebase.viewer`), solo lectura: el CLI lo exige para leer el proyecto
- Consumidor de Service Usage (`roles/serviceusage.serviceUsageConsumer`)

Si el deploy falla por permisos, el atajo es "Administrador de Firebase" (`roles/firebase.admin`), con más privilegios de los necesarios.

Habilitar la API `firebasestorage.googleapis.com` fue necesario una vez (la hizo un dueño del proyecto; la service account no puede habilitar APIs).

Crear una clave JSON (Claves → Agregar clave → JSON). **Esa clave no se commitea nunca.**

### 2. Secrets en GitHub

Repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Valor |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Contenido completo del JSON de la clave |
| `VITE_API_KEY`, `VITE_AUTH_DOMAIN`, `VITE_PROJECT_ID`, `VITE_STORAGE_BUCKET`, `VITE_MESSAGING_SENDER_ID`, `VITE_APP_ID` | Los mismos de tu `.env` local |

Orden importante: cargá **todos** los secrets antes del primer push de los workflows. Con `FIREBASE_SERVICE_ACCOUNT` pero sin los `VITE_*`, el build sale con la config de Firebase vacía y se desplegaría una app rota a producción.

### 3. Dominios autorizados para los previews

Firebase Auth rechaza el login con Google en dominios no autorizados, y las URLs de preview (`lof-app--pr-N-xxxx.web.app`) cambian en cada PR y no admiten comodines. El preview sirve para revisar vistas, pero el login puede fallar ahí.

## Cosas a tener en cuenta

- **El preview usa el Firebase de producción** (mismo Firestore y Auth). Lo que se guarde probando en un preview es dato real.
- Las reglas desplegadas son `firestore.rules`. Las `*.proposed` **no** se despliegan: cuando las promuevas, el siguiente push a `master` las publica.
- Los tests de reglas (`rules-tests/`) necesitan emulador y Java y todavía no corren en CI.
- Los PRs desde forks no reciben secrets y no generan preview.
- Rollback: Firebase Console → Hosting → historial de versiones → "Revertir".
