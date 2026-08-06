# Revisión de seguridad — agosto de 2026

Revisión completa del repositorio: autenticación, autorización, entrada de datos,
SQL, despliegue y frontend. Ocho hallazgos, todos corregidos. Este documento
existe para que dentro de seis meses se sepa **por qué** el código quedó así, que
es lo que un `git blame` no cuenta.

Nada de lo que sigue era una vulnerabilidad de librería ni un descuido de
principiante: el proyecto ya hacía bien lo difícil (scrypt con parámetros
embebidos, sesiones revocables con el token hasheado, cero inyección SQL,
autorización resuelta en el motor). Los fallos estaban en las **costuras** —
entre dos comprobaciones que no decían lo mismo, entre una guarda y la premisa
que la sostenía.

---

## 1. El seed creaba un administrador con contraseña publicada

**Dónde:** `backend/src/domain/seed/seed.ts`, `csDomain.ts:101`.

`DEFAULT_SEED_PASSWORD = "phoenix-local-dev"` está en el repositorio, en el
README y en el historial de git. `cs.users` incluye a `0x-unkwn0wn` con rol
`admin`. Sembrar un despliegue sin declarar `SEED_PASSWORD` dejaba una cuenta de
administración cuya contraseña puede leer cualquiera.

Dos agravantes que lo empeoraban de forma desproporcionada:

- La migración 0022 marca esa cuenta como `is_protected`, y `users.ts:114`
  impide que **ningún otro administrador** la modifique. Si cae, no hay forma de
  recuperarla desde la aplicación: solo por SQL directo o `npm run set-password`.
- Nada forzaba el cambio en el primer acceso.

**Arreglo.** `seedPassword()` lanza si `config.nodeEnv === "production"` y
`SEED_PASSWORD` no está declarada. El proceso sale con código 1, así que un
pipeline de despliegue se para en vez de continuar.

La comprobación vive en el seed y **no** en `config.ts` a propósito: arrancar la
API en producción sin esa variable es perfectamente legítimo — no la usa nadie
más. Lo que no es legítimo es crear cuentas sin decidir con qué contraseña nacen.
Poner la validación en el arranque habría obligado a declarar un secreto que el
99 % de los procesos no necesita, y un secreto obligatorio que no se usa acaba
siendo un secreto copiado del ejemplo.

Tampoco se dispara cuando no hay cuentas que crear: `seedPassword()` solo se
llama dentro de `if (createdUsers.length > 0)`. Volver a sembrar una base ya
sembrada sigue siendo una operación segura y silenciosa, que es lo que el seed
promete desde siempre.

**Si ya sembraste producción antes de esto:**

```bash
docker compose -f compose.production.yml exec database \
  psql -U phoenix -d phoenix_knowledge \
  -c "SELECT username, role, password_updated_at FROM app_user WHERE role='admin';"

npm run set-password -- 0x-unkwn0wn <contrasena-larga-y-aleatoria>
```

---

## 2. Una cuenta podía reclamar la identidad de otra

**Dónde:** `engine/auth.ts:66`, `api/routes/auth.ts` (perfil), `0001_init.sql:23`.

El corazón del problema: **el login y la unicidad no comparaban lo mismo**.

```sql
-- lo que hacía el login (desde la 0003)
WHERE lower(username) = $1 OR lower(email) = $1

-- lo que garantizaba el esquema (desde la 0001)
username TEXT NOT NULL UNIQUE,
email    TEXT NOT NULL UNIQUE,
```

Dos desajustes, y ninguno teórico:

1. `UNIQUE` distingue mayúsculas y el login no. `Admin` y `admin` eran dos filas
   legales que la consulta no sabía separar.
2. La unicidad es **por columna** y el login **cruza las dos**. Nada impedía
   poner como email el nombre de usuario de otra persona: el índice de `email`
   solo compara emails con emails.

`PATCH /auth/profile` dejaba a cualquier usuario con sesión cambiarse `username`
y `email` con `requireString` a secas, sin validación de formato. Explotación
completa, desde una cuenta de `contributor`:

```http
PATCH /api/auth/profile
{"email": "0x-unkwn0wn"}
```

A partir de ahí la consulta del login casaba **dos filas** y
`executeTakeFirst()` —sin `ORDER BY`— se quedaba con la que Postgres devolviera
primero, que es orden físico, no determinista. Cuando ganaba la del atacante, el
administrador recibía un 401 con su contraseña correcta.

**No era escalada de privilegios.** El rol sale de la fila encontrada y el
atacante nunca obtiene la sesión ajena: para eso `verifyPassword` tendría que
aceptar su contraseña contra el hash de la víctima. Era una **denegación de
servicio persistente y autoservida contra cualquier cuenta**, incluida la
propietaria, y recuperable solo por un administrador que aún pudiera entrar.

**Arreglo, en tres capas que dicen lo mismo:**

| Capa | Qué añade |
| --- | --- |
| `lib/parse.ts:requireEmail` | 400 legible antes de tocar la base |
| `0027`, índices sobre `lower(...)` | La unicidad compara como compara el login |
| `0027`, `app_user_email_shape_check` | Un email nunca puede ser un username |

La expresión del email es deliberadamente laxa —hay direcciones válidas que
ninguna expresión razonable acepta— porque lo único que tiene que garantizar no
es que el correo exista, sino que **no pueda confundirse con un username**. Los
usernames del sistema son slugs, así que exigir la arroba y un punto separa los
dos espacios de nombres del todo.

Se añadió además un orden explícito a la consulta del login (username antes que
email, luego `created_at`). Con la unicidad nueva no puede devolver dos filas,
pero una consulta capaz de devolver dos no debe resolverse por el orden físico
de la tabla.

**La migración aborta antes de tocar nada** si encuentra colisiones ya creadas,
siguiendo la convención de la 0014: decidir cuál de dos cuentas que reclaman la
misma identidad se renombra es una decisión editorial con autoría detrás, y una
migración no debe tomarla sola.

Regresión cubierta en `authFlow.test.ts` (las tres puertas + el camino feliz de
entrar por email) y en `schema_guarantees.sql` (garantías 23, 24 y 25).

---

## 3. El límite de intentos servía para dejar fuera a cualquiera

**Dónde:** `api/loginRateLimit.ts`, `api/routes/auth.ts`.

`assertAllowed(ip, identifier)` se llamaba **antes** de intentar el login, y el
cubo por identificador se llena con 10 fallos en 15 minutos. Diez contraseñas
falsas contra `0x-unkwn0wn` —sin necesidad de tener cuenta— y la persona
propietaria se quedaba fuera un cuarto de hora. Repitiendo, indefinidamente.

Es la contrapartida clásica de contar por identificador, y suele aceptarse sin
más. Aquí no se aceptó, porque la asimetría es evidente en cuanto se nombra:
protege contra el ataque distribuido a costa de regalar el ataque trivial.

**Arreglo: los dos cubos se consultan en momentos distintos.**

- **El de IP, antes de intentar nada.** Verificar una contraseña cuesta un scrypt
  a propósito; quien ya falló demasiado desde una dirección no debe seguir
  haciendo trabajar al servidor. Es lo que protege la CPU.
- **El de identificador, solo después de que la contraseña resulte incorrecta.**
  Quien acierta no pasa por ahí, así que llenarlo ya no cierra ninguna puerta.

El precio, asumido y anotado en el fichero: un atacante centrado en una sola
cuenta hace pagar un scrypt por intento aunque su cubo esté lleno. Lo cubre el
límite por IP, que sí corta antes — para sostener ese gasto haría falta rotar
direcciones, y entonces el cubo por identificador niega cada intento igual. Se
paga CPU acotada a cambio de que nadie pueda cerrarle la puerta a otro.

---

## 4. Sin cabeceras de seguridad en el servidor web

**Dónde:** `deploy/nginx.conf`.

Solo había `proxy_set_header`. Ni CSP, ni `X-Content-Type-Options`, ni
`X-Frame-Options`, ni HSTS.

El riesgo de XSS aquí es genuinamente bajo: no hay un solo
`dangerouslySetInnerHTML` en el proyecto y el cuerpo de los artículos se pinta
como texto JSX, que React escapa. Pero el sitio era empotrable en un iframe y el
navegador podía adivinar tipos MIME.

Se añadieron CSP, `X-Frame-Options`, `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy` y HSTS, todas con `always` —sin él Nginx
las omite justo en las respuestas de error—. `style-src 'unsafe-inline'` es la
única concesión y la pide Cytoscape, que escribe estilos en línea sobre el
lienzo del mapa; `script-src` queda estricto, que es donde importa.

---

## 5. Escritura sin autenticar en la tabla de auditoría

**Dónde:** `api/routes/system.ts:20`.

`auditAdminAction(..., "rejected")` se llamaba para **cualquier** peticionario no
administrador, incluido el anónimo, y solo después se lanzaba el 403. Sin límite
de peticiones en esa ruta, un bucle anónimo hacía crecer `admin_audit_log` sin
techo.

**Arreglo:** solo se anota el rechazo de quien tiene cuenta. Un intento anónimo
no dice nada que la auditoría pueda usar —no hay a quién atribuirlo— y quien no
tiene sesión se queda en el 401 de `requireUser`, sin escribir nada.

---

## 6. Email sin validar

Cerrado con el hallazgo 2: `requireEmail` en `POST /users`, `PATCH /users/:id` y
`PATCH /auth/profile`, más el CHECK de la 0027.

---

## 7. La guarda de rutas de `contentStore` no guardaba

**Dónde:** `content/contentStore.ts:20`.

`path.startsWith(resolve(config.contentDir))` acepta `/var/content-otro` como si
estuviera dentro de `/var/content`: comparaba el prefijo **sin el separador**.

Inalcanzable hoy —la clave la construye `keyFor` a partir de un SHA-256— pero una
guarda escrita para defender de un escape tiene que defender de verdad. Es lo que
la hará valer el día que `storage_key` venga de otro sitio. Arreglado comparando
contra `root + sep`.

---

## 8. `CF-Connecting-IP` se creía sin restringir el origen

**Dónde:** `deploy/nginx.conf`.

El `map` aceptaba la cabecera de quien fuera, apoyándose en que el puerto solo se
publica en loopback. El razonamiento era correcto, pero **la premisa es una
variable de entorno**: quien ponga `PHOENIX_BIND_ADDRESS=0.0.0.0` para depurar
algo convierte la cabecera en falsificable, y con ella el límite de login por IP.

**Arreglo:** `set_real_ip_from` invierte la carga — la cabecera solo se cree si
la conexión viene de una fuente declarada. Si el túnel deja de estar en la red
interna, el fallo pasa a ser *perder* la IP original, no *confiar* en una
inventada.

Anotado también en `.env.production.example`, junto a la variable que lo
sostiene.

---

## 9. `brace-expansion` (dependencia de desarrollo)

`npm audit` reportaba una vulnerabilidad alta entrando por `@typescript-eslint`.
No viajaba al contenedor de producción (`npm ci --omit=dev`). `npm audit fix`:
0 vulnerabilidades.

---

## Lo que se revisó y estaba bien

Conviene dejarlo escrito, para no volver a auditarlo desde cero:

- **scrypt con parámetros embebidos en el hash** y `timingSafeEqual`. El
  `decoyHash` iguala el tiempo de respuesta de una cuenta inexistente, y el
  mensaje de error es uno solo para los tres motivos de fallo.
- **Sesiones en tabla con el token hasheado**, revocables, con la caducidad
  comprobada en el `WHERE` y no en JavaScript.
- **Cookie `httpOnly` + `SameSite=Lax` + `Secure` obligatorio en producción**,
  con `config.ts:98` abortando el arranque si alguien lo desactiva. Ninguna
  operación de escritura es un `GET`, así que la defensa CSRF por `SameSite` es
  completa y no hace falta un token anti-CSRF.
- **Cero inyección SQL.** Todo pasa por Kysely parametrizado; los dos únicos
  `sql.raw` son ficheros de migración y nombres de tabla de `pg_tables`
  entrecomillados, ambos en scripts de línea de comandos.
- **Autorización coherente en el flujo de propuestas**: rol y propiedad se
  comprueban en el motor (`reviews.ts`, `merge.ts`), no en las rutas, y nadie
  revisa lo suyo. Los emails no se filtran por ningún endpoint público.
- **Contenedor sin root** (`USER node`), Postgres sin puertos publicados,
  secretos fuera de git y `.env*` en `.gitignore`.
- **Logs sin query string** y con la IP enmascarada en la auditoría.

## Lo que sigue fuera, y se sabe

- El limitador de login es **por instancia**. Con varias réplicas hay que
  moverlo a un almacén compartido; está anotado en el propio fichero.
- No hay verificación de email ni recuperación de contraseña. Sigue siendo
  `npm run set-password` desde la máquina.
- No hay rotación automática de sesiones al elevar privilegios: `updateUser` ya
  revoca las sesiones cuando cambian rol o credenciales, que cubre el caso real.
