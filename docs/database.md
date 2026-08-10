# Base de datos

## PostgreSQL y acceso

Xpansive usa PostgreSQL 16. El backend combina `pg` con Kysely tipado; el esquema se define en SQL porque depende de checks, claves compuestas, índices únicos parciales y triggers.

En desarrollo, Docker publica PostgreSQL en `127.0.0.1:5433` y usa por compatibilidad la base `phoenix_knowledge`. En producción el servicio solo está en la red interna de Compose.

## Migraciones

`npm run migrate` ejecuta `backend/src/db/migrate.ts`. El runner:

1. ordena `db/migrations/*.sql` alfabéticamente;
2. aplica cada archivo una sola vez y en su propia transacción;
3. registra nombre, SHA-256 normalizado y fecha en `schema_migration`;
4. falla si el contenido de una migración ya aplicada cambió.

Nunca se edita una migración aplicada: se añade el siguiente archivo numerado. No existe migración descendente automática; los cambios correctivos se expresan con migraciones nuevas.

## Garantías del esquema

El esquema protege, entre otras invariantes, estados válidos, números de versión positivos, heads coherentes, una versión publicada por identidad, endpoints de relaciones existentes, no autorrelación e integridad de referencias. `db/checks/schema_guarantees.sql` intenta violar garantías dentro de una transacción y espera que PostgreSQL las rechace.

```bash
npm run db:up
npm run migrate
npm run db:check
```

Las reglas que necesitan recorrer el grafo, como ciclos, viven en el motor de validación y se cubren con tests.

## Versionado

Las tablas de identidad (`concept`, `relation`, `learning_path`) no contienen el contenido editorial vigente. Las tablas `*_version` conservan snapshots y `*_head` señalan el snapshot actual. Un merge sustituye el estado vigente y el head en una transacción y escribe un `graph_event`.

## Persistencia y contenido

PostgreSQL no contiene por sí solo todos los datos necesarios: los cuerpos Markdown externos están en `content_data`. Un backup consistente debe abarcar la base y ese volumen. `ollama_models` puede reconstruirse descargando el modelo y no tiene la misma criticidad.

## Comandos

| Comando | Efecto |
| --- | --- |
| `npm run migrate` | aplica migraciones pendientes |
| `npm run db:check` | comprueba restricciones y triggers |
| `npm run seed` | añade el contenido inicial/idempotente sin borrar |
| `npm run db:reset-content` | elimina contenido mutable según la herramienta; conserva cuentas |
| `npm run db:reset` | levanta DB, migra, reinicia contenido y vuelve a sembrar |
| `npm run content:migrate` | externaliza contenido legacy a Markdown |

`db:reset` es destructivo para contenido de desarrollo y no es un procedimiento de producción.
