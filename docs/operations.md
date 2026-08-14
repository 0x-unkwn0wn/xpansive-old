# Operaciones

## Estado y health

`GET /api/health` es la sonda pública: responde solo después de consultar PostgreSQL. El contenedor backend la usa en su `HEALTHCHECK`. PostgreSQL y Ollama tienen sondas propias en Compose.

`GET /api/admin/system-status` exige rol `admin` y añade uptime, latencia de base, versión, commit, fecha de build, última migración, métricas y último evento. No debe exponerse como sustituto de una sonda anónima.

```bash
docker compose --env-file .env.production -f compose.production.yml ps
docker compose --env-file .env.production -f compose.production.yml logs --tail=200 backend web database ollama
```

Los logs de aplicación son estructurados. No copies secretos, cookies ni `.env.production` a incidencias públicas.

## Despliegue y migraciones

GitHub Actions despliega `master` tras CI; el detalle está en [deployment.md](deployment.md). Los servicios one-shot aplican primero migraciones SQL y después migraciones de contenido. El backend solo arranca si ambos terminan correctamente y Ollama tiene el modelo.

Para inspeccionar migraciones aplicadas:

```bash
docker compose --env-file .env.production -f compose.production.yml exec database \
  psql -U phoenix -d phoenix_knowledge -c 'select * from schema_migration order by filename;'
```

No edites una migración aplicada ni ejecutes `db:reset` en producción.

## Backup: automatizado desde deploy/backup.sh

`deploy/backup.sh` respalda juntos los dos almacenes primarios:

- `postgres_data`: datos relacionales y referencias a contenido.
- `content_data`: Markdown inmutable referenciado por PostgreSQL.

Vuelca Postgres con el mismo `pg_dump -Fc` que antes era manual, y empaqueta `content_data` leyendo del propio contenedor `backend` (`docker compose exec -T backend tar czf - -C /app/var .`), sin tocar el volumen desde el host. El orden — Postgres primero, `content_data` después — no es arbitrario: `content_data` es contenido-direccionado (`contentStore.ts` escribe cada fichero por su hash SHA-256 antes de que la transacción que lo referencia haga commit, y nunca se edita ni se borra), así que cualquier hash que el dump referencia ya existe en disco cuando se arma el tar. Esto evita tener que parar el backend o abrir una ventana de mantenimiento para obtener una copia coherente.

`ollama_models` puede descargarse de nuevo; queda fuera del backup.

### Configuración

Variables en `.env.production` (referencia en `.env.example`):

| Variable | Uso |
| --- | --- |
| `BACKUP_DIR` | stage local transitorio antes de subir. Por defecto `/var/backups/xpansive` |
| `BACKUP_RCLONE_REMOTE` | destino `rclone`, ej. `xpansive:bucket-privado/postgres`. Vacío = sin subida |
| `BACKUP_RETENTION_DAYS` | antigüedad para podar copias remotas. Por defecto 14 |
| `BACKUP_KEEP_LOCAL` | `true` para no borrar el stage local tras subir. Por defecto `false` |

`rclone` no es una dependencia del repositorio: se instala una vez en el host (`apt install rclone` o el binario oficial) y se configura por variables de entorno en vez de `rclone.conf`, para que todo el secreto viva en `.env.production` igual que el resto de credenciales de producción:

```bash
# Ejemplo con un proveedor S3-compatible (Backblaze B2, Cloudflare R2, etc.)
RCLONE_CONFIG_XPANSIVE_TYPE=s3
RCLONE_CONFIG_XPANSIVE_PROVIDER=Other
RCLONE_CONFIG_XPANSIVE_ENDPOINT=<endpoint del proveedor>
RCLONE_CONFIG_XPANSIVE_ACCESS_KEY_ID=<clave>
RCLONE_CONFIG_XPANSIVE_SECRET_ACCESS_KEY=<secreto>
BACKUP_RCLONE_REMOTE=xpansive:bucket-privado/postgres
```

El volumen real a respaldar hoy son decenas de MB (dump + `content_data`), así que cualquier destino con capa gratuita razonable cubre años de retención diaria; el problema de espacio del host nunca fue el tamaño del backup en sí.

### Cron

```bash
# crontab -e, como el usuario con acceso a Docker en el host
0 3 * * * cd /home/kali/phoenix-knowledge && ./deploy/backup.sh >> /var/log/xpansive-backup.log 2>&1
```

Sin `BACKUP_RCLONE_REMOTE` definido, el script sigue funcionando pero conserva como máximo una generación local (borra la anterior antes de escribir la nueva) para no ser él mismo quien agote el disco; dejar de tener un backup fuera del host sigue siendo un riesgo real y debe resolverse configurando un remoto, no ignorando el aviso que imprime.

### Verificación manual (equivalente al procedimiento anterior)

```bash
docker compose --env-file .env.production -f compose.production.yml exec -T database \
  pg_dump -U phoenix -d phoenix_knowledge -Fc > xpansive.dump
```

Sigue siendo válido para un volcado puntual fuera del cron.

## Restore manual

Restaura primero en un entorno aislado con la misma versión mayor de PostgreSQL. Provisiona una base vacía, restaura el dump con `pg_restore`, repón `content_data` en la misma instantánea y después ejecuta las migraciones del commit objetivo. No arranques el backend contra una base restaurada sin su contenido correspondiente.

```bash
pg_restore --clean --if-exists --no-owner --dbname=<base-aislada> xpansive.dump
```

Valida al menos migraciones, `npm run db:check`, `/api/health`, lectura de artículos con contenido externo y conteos esperados. Una copia que nunca se ha restaurado no se considera un backup verificado.

## Rollback e incidentes

No existe rollback automatizado. El workflow sincroniza código y reconstruye imágenes; tampoco hay registry con tags inmutables. Ante un fallo:

1. conservar logs, commit desplegado y copia de datos;
2. determinar si hubo migración o escritura incompatible;
3. preferir un commit correctivo y una migración compensatoria;
4. restaurar solo desde un backup verificado cuando sea imprescindible;
5. no volver código antiguo sobre un esquema nuevo sin comprobar compatibilidad.

## Tareas pendientes

- Configurar `BACKUP_RCLONE_REMOTE` con un destino real: `deploy/backup.sh` existe y corre por cron, pero sin remoto definido el backup sigue viviendo en el mismo host y no protege ante su fallo total.
- El cron no alerta por sí solo: un fallo queda en `xpansive-backup.log` hasta que alguien lo mire. Falta una notificación activa (o un healthcheck externo que consulte "¿hay un backup de las últimas 24-48h?").
- El cifrado en tránsito/reposo del backup depende por completo del proveedor `rclone` elegido; el dump no se cifra por su cuenta antes de subir.
- Automatizar pruebas periódicas de restore aislado — sigue siendo manual (ver arriba); una copia nunca restaurada no cuenta como backup verificado.
- Definir imágenes/release inmutables y una política de rollback.
- Añadir monitorización externa: `web` ya tiene healthcheck propio (`deploy/frontend.Dockerfile`), pero sigue sin haber nada fuera del host que avise si el host entero deja de responder.
