#!/usr/bin/env bash
set -Eeuo pipefail

# Backup automatizado de produccion: postgres_data + content_data.
#
# Pensado para cron en el host de produccion, no para ejecutarse dentro de un
# contenedor. Sigue exactamente el procedimiento manual de docs/operations.md
# (mismo pg_dump, mismo -Fc) para que lo documentado y lo automatizado nunca
# diverjan.
#
# ## Por que no hace falta parar el backend para que content_data sea consistente
#
# content_data es contenido-direccionado: `contentStore.ts` escribe cada
# fichero con su clave SHA-256 *antes* de que la transaccion de Postgres que
# lo referencia haga commit, y un fichero de contenido nunca se edita ni se
# borra una vez escrito. Volcando Postgres primero y content_data despues, todo
# hash que el dump referencia ya existe en disco cuando se arma el tar. Un
# fichero que aparezca entre ambos pasos (un merge que commited justo despues
# del dump) queda huerfano esta vez y se incluye en el siguiente backup; nunca
# al reves. Por eso el orden de los dos pasos de abajo no es arbitrario.
#
# ## Por que no acumula copias en un host con poco disco
#
# Los ficheros locales son un `stage` transitorio: en cuanto `rclone` confirma
# la subida se borran. Si no hay remoto configurado, el script sigue
# funcionando pero conserva como maximo UNA generacion local (la anterior se
# borra antes de escribir la nueva), para no convertirse el mismo en el
# problema de espacio que motivo este script.
#
# Uso:
#   deploy/backup.sh              # detecta produccion o desarrollo, como translation-manager.sh
#   deploy/backup.sh --local      # fuerza docker-compose.yml (solo Postgres; content_data no aplica en local)
#
# Variables (ver .env.example):
#   BACKUP_DIR              stage local, fuera del checkout. Por defecto /var/backups/xpansive
#   BACKUP_RCLONE_REMOTE    ej. "xpansive:bucket-privado/postgres". Vacio = sin subida remota.
#   BACKUP_RETENTION_DAYS   antiguedad para podar el remoto. Por defecto 14.
#   BACKUP_KEEP_LOCAL       "true" para no borrar el stage local tras subir. Por defecto false.

FORCE_LOCAL=false
for argument in "$@"; do
  case "$argument" in
    --local) FORCE_LOCAL=true ;;
    -h|--help)
      echo "Uso: $0 [--local]"
      exit 0
      ;;
    *) echo "Argumento desconocido: $argument" >&2; exit 2 ;;
  esac
done

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/xpansive}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_KEEP_LOCAL="${BACKUP_KEEP_LOCAL:-false}"

PRODUCTION_ENV_ARGS=()
[[ -f "$ROOT/.env.production" ]] && PRODUCTION_ENV_ARGS=(--env-file "$ROOT/.env.production")

if ! $FORCE_LOCAL && { [[ -f "$ROOT/.env.production" ]] && docker compose "${PRODUCTION_ENV_ARGS[@]}" -f compose.production.yml ps --services --status running 2>/dev/null | grep -qx database; }; then
  COMPOSE_FILE="$ROOT/compose.production.yml"
  COMPOSE_ENV_ARGS=("${PRODUCTION_ENV_ARGS[@]}")
  DATABASE_SERVICE="database"
  HAS_BACKEND_CONTAINER=true
elif docker compose -f docker-compose.yml ps --services --status running 2>/dev/null | grep -qx postgres; then
  COMPOSE_FILE="$ROOT/docker-compose.yml"
  COMPOSE_ENV_ARGS=()
  DATABASE_SERVICE="postgres"
  HAS_BACKEND_CONTAINER=false
  echo "Aviso: entorno de desarrollo detectado. Solo se probara el volcado de Postgres;" >&2
  echo "content_data vive en el filesystem del host en local y no lo cubre este script." >&2
else
  echo "PostgreSQL no esta ejecutandose en el Compose local ni en produccion." >&2
  exit 1
fi

compose() { docker compose "${COMPOSE_ENV_ARGS[@]}" -f "$COMPOSE_FILE" "$@"; }

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="$BACKUP_DIR/xpansive-$STAMP.dump"
CONTENT_FILE="$BACKUP_DIR/xpansive-content-$STAMP.tar.gz"

echo "Volcando Postgres (${DATABASE_SERVICE}) -> $DUMP_FILE"
compose exec -T "$DATABASE_SERVICE" pg_dump -U phoenix -d phoenix_knowledge -Fc > "$DUMP_FILE"
[[ -s "$DUMP_FILE" ]] || { echo "El dump de Postgres salio vacio; abortando." >&2; exit 1; }

if $HAS_BACKEND_CONTAINER; then
  echo "Empaquetando content_data -> $CONTENT_FILE"
  compose exec -T backend tar czf - -C /app/var . > "$CONTENT_FILE"
  [[ -s "$CONTENT_FILE" ]] || { echo "El archivo de content_data salio vacio; abortando." >&2; exit 1; }
else
  CONTENT_FILE=""
fi

DUMP_SIZE="$(du -h "$DUMP_FILE" | cut -f1)"
CONTENT_SIZE="${CONTENT_FILE:+$(du -h "$CONTENT_FILE" | cut -f1)}"

if [[ -n "${BACKUP_RCLONE_REMOTE:-}" ]]; then
  command -v rclone >/dev/null || { echo "BACKUP_RCLONE_REMOTE esta definido pero rclone no esta instalado en el host." >&2; exit 1; }

  echo "Subiendo a $BACKUP_RCLONE_REMOTE"
  rclone copy "$DUMP_FILE" "$BACKUP_RCLONE_REMOTE"
  [[ -n "$CONTENT_FILE" ]] && rclone copy "$CONTENT_FILE" "$BACKUP_RCLONE_REMOTE"

  echo "Podando copias remotas con mas de ${BACKUP_RETENTION_DAYS} dias"
  rclone delete "$BACKUP_RCLONE_REMOTE" --min-age "${BACKUP_RETENTION_DAYS}d"

  if [[ "$BACKUP_KEEP_LOCAL" != "true" ]]; then
    rm -f "$DUMP_FILE" ${CONTENT_FILE:+"$CONTENT_FILE"}
    echo "Backup subido; stage local liberado."
  fi
else
  echo "Aviso: BACKUP_RCLONE_REMOTE no esta definido. La copia se queda solo en $BACKUP_DIR," >&2
  echo "en el mismo host cuyo disco preocupa: no protege ante un fallo del host. Configura" >&2
  echo "un remoto (ver .env.example) en cuanto se decida el destino." >&2

  # Sin remoto, conserva como mucho una generacion local para no ser el
  # propio script quien agote el disco.
  find "$BACKUP_DIR" -maxdepth 1 -name 'xpansive-*' ! -name "$(basename "$DUMP_FILE")" ! -name "$(basename "${CONTENT_FILE:-__none__}")" -type f -delete
fi

echo "Backup completo: dump=$DUMP_SIZE${CONTENT_SIZE:+ content=$CONTENT_SIZE} stamp=$STAMP"
