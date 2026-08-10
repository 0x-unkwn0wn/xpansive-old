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

## Backup: estado actual y procedimiento manual

No hay un job automatizado ni una política aprobada. Deben protegerse juntos:

- `postgres_data`: datos relacionales y referencias a contenido.
- `content_data`: Markdown inmutable referenciado por PostgreSQL.

Un `pg_dump` es un respaldo lógico seguro de PostgreSQL en ejecución. Para obtener también una copia coherente del contenido, evita merges y escrituras durante la ventana (modo de mantenimiento externo o parada temporal del backend) y copia/archiva el volumen de contenido con una herramienta aprobada por el operador. Ejemplo del componente PostgreSQL, escribiendo fuera del contenedor:

```bash
docker compose --env-file .env.production -f compose.production.yml exec -T database \
  pg_dump -U phoenix -d phoenix_knowledge -Fc > xpansive.dump
```

La ubicación, permisos, cifrado, checksum, retención y transporte del dump dependen del host y no están definidos. No guardes backups dentro del checkout ni en un único disco del servidor. `ollama_models` puede descargarse de nuevo; respaldarlo es opcional.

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

- Programar backup de base y contenido con una barrera de consistencia.
- Definir cifrado, destino externo, retención, alertas y responsable.
- Automatizar pruebas periódicas de restore aislado.
- Definir imágenes/release inmutables y una política de rollback.
- Añadir monitorización externa y healthcheck del contenedor web.
