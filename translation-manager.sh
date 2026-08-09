#!/usr/bin/env bash
set -Eeuo pipefail

LOCALE="en"
LIVE_ONCE=false
FORCE_PRODUCTION=false
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

for argument in "$@"; do
  case "$argument" in
    --locale=en) LOCALE="en" ;;
    --once) LIVE_ONCE=true ;;
    --production) FORCE_PRODUCTION=true ;;
    -h|--help)
      echo "Uso: $0 [--locale=en] [--once] [--production]"
      exit 0
      ;;
    *) echo "Argumento desconocido: $argument" >&2; exit 2 ;;
  esac
done

cd "$ROOT"
PRODUCTION_ENV_ARGS=()
[[ -f "$ROOT/.env.production" ]] && PRODUCTION_ENV_ARGS=(--env-file "$ROOT/.env.production")

detect_environment() {
  if $FORCE_PRODUCTION || docker compose "${PRODUCTION_ENV_ARGS[@]}" -f compose.production.yml ps --services --status running 2>/dev/null | grep -qx database; then
    COMPOSE_FILE="$ROOT/compose.production.yml"
    COMPOSE_ENV_ARGS=("${PRODUCTION_ENV_ARGS[@]}")
    DATABASE_SERVICE="database"
    BACKEND_IN_CONTAINER=true
  elif docker compose -f docker-compose.yml ps --services --status running 2>/dev/null | grep -qx postgres; then
    COMPOSE_FILE="$ROOT/docker-compose.yml"
    COMPOSE_ENV_ARGS=()
    DATABASE_SERVICE="postgres"
    BACKEND_IN_CONTAINER=false
  else
    echo "PostgreSQL no está ejecutándose en el Compose local ni en producción." >&2
    exit 1
  fi
}

compose() { docker compose "${COMPOSE_ENV_ARGS[@]}" -f "$COMPOSE_FILE" "$@"; }

query() {
  compose exec -T "$DATABASE_SERVICE" \
    psql -X -P pager=off -U phoenix -d phoenix_knowledge -c "$1"
}

query_value() {
  compose exec -T "$DATABASE_SERVICE" \
    psql -X -tA -U phoenix -d phoenix_knowledge -c "$1" | tr -d '\r'
}

show_coverage() {
  query "
WITH published AS (
  SELECT cv.id FROM concept_head h
  JOIN concept_version cv ON cv.id = h.current_version_id
  WHERE cv.status = 'published'
), translated AS (
  SELECT concept_version_id FROM concept_version_translation WHERE locale = '$LOCALE'
)
SELECT count(*) AS total_articles,
       count(t.concept_version_id) AS translated,
       count(*) - count(t.concept_version_id) AS missing,
       round(100.0 * count(t.concept_version_id) / NULLIF(count(*), 0), 1) AS percent
FROM published p LEFT JOIN translated t ON t.concept_version_id = p.id;

SELECT status, count(*) FROM concept_version_translation t
JOIN concept_head h ON h.current_version_id = t.concept_version_id
WHERE locale = '$LOCALE' GROUP BY status ORDER BY status;

SELECT status, count(*) FROM translation_job
WHERE target_locale = '$LOCALE' GROUP BY status ORDER BY status;"
}

show_articles() {
  local missing_clause=""
  [[ "${1:-all}" == "missing" ]] && missing_clause="AND t.concept_version_id IS NULL"
  query "
SELECT cv.name AS article, c.slug,
       coalesce(t.status, 'missing') AS translation,
       coalesce(array_to_string(t.quality_flags, ', '), '') AS quality_flags,
       to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated
FROM concept_head h
JOIN concept c ON c.id = h.concept_id
JOIN concept_version cv ON cv.id = h.current_version_id
LEFT JOIN concept_version_translation t
  ON t.concept_version_id = cv.id AND t.locale = '$LOCALE'
WHERE cv.status = 'published' $missing_clause
ORDER BY cv.name;"
}

show_queue() {
  local active="${1:-false}" condition="" limit=""
  if [[ "$active" == "true" ]]; then
    condition="AND j.status IN ('processing', 'pending')"
    limit="LIMIT 20"
  fi
  query "
SELECT j.status,
       CASE j.target_type WHEN 'concept' THEN cv.name ELSE pv.title END AS item,
       j.target_type AS type, j.attempts,
       coalesce(j.provider, '') AS provider,
       coalesce(j.model, '') AS model,
       coalesce(j.duration_ms::text, '') AS duration_ms,
       to_char(j.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS updated,
       left(coalesce(j.last_error, ''), 100) AS error
FROM translation_job j
LEFT JOIN concept_version cv ON j.target_type = 'concept' AND cv.id = j.target_version_id
LEFT JOIN learning_path_version pv ON j.target_type = 'learning_path' AND pv.id = j.target_version_id
WHERE j.target_locale = '$LOCALE' $condition
ORDER BY CASE j.status WHEN 'processing' THEN 0 WHEN 'pending' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END,
         j.updated_at DESC
$limit;"
}

show_live_snapshot() {
  query "
WITH totals AS (
  SELECT count(*)::int AS total,
         count(*) FILTER (WHERE status='completed')::int AS completed,
         count(*) FILTER (WHERE status='pending')::int AS pending,
         count(*) FILTER (WHERE status='processing')::int AS processing,
         count(*) FILTER (WHERE status='failed')::int AS failed
  FROM translation_job WHERE target_locale='$LOCALE'
)
SELECT total, completed, pending, processing, failed,
       round(100.0 * completed / NULLIF(total, 0), 1) AS queue_percent FROM totals;

SELECT CASE j.target_type WHEN 'concept' THEN cv.name ELSE pv.title END AS translating_now,
       j.target_type AS type, j.attempts,
       date_trunc('second', now() - j.updated_at) AS elapsed,
       left(regexp_replace(CASE j.target_type
         WHEN 'concept' THEN coalesce(cv.summary, cv.body, '') ELSE pv.description END,
         E'[\\n\\r]+', ' ', 'g'), 350) AS source_preview
FROM translation_job j
LEFT JOIN concept_version cv ON j.target_type='concept' AND cv.id=j.target_version_id
LEFT JOIN learning_path_version pv ON j.target_type='learning_path' AND pv.id=j.target_version_id
WHERE j.target_locale='$LOCALE' AND j.status='processing'
ORDER BY j.updated_at LIMIT 1;

SELECT CASE j.target_type WHEN 'concept' THEN cv.name ELSE pv.title END AS recently_completed,
       j.target_type AS type, coalesce(j.duration_ms::text || ' ms', '') AS duration,
       coalesce(j.provider, '') AS provider,
       left(regexp_replace(CASE j.target_type
         WHEN 'concept' THEN coalesce(ct.summary, ct.body, '')
         ELSE coalesce(pt.description, pt.learning_outcome, '') END,
         E'[\\n\\r]+', ' ', 'g'), 350) AS translated_preview
FROM translation_job j
LEFT JOIN concept_version cv ON j.target_type='concept' AND cv.id=j.target_version_id
LEFT JOIN learning_path_version pv ON j.target_type='learning_path' AND pv.id=j.target_version_id
LEFT JOIN concept_version_translation ct
  ON j.target_type='concept' AND ct.concept_version_id=j.target_version_id AND ct.locale=j.target_locale
LEFT JOIN learning_path_version_translation pt
  ON j.target_type='learning_path' AND pt.path_version_id=j.target_version_id AND pt.locale=j.target_locale
WHERE j.target_locale='$LOCALE' AND j.status='completed'
ORDER BY j.finished_at DESC NULLS LAST LIMIT 5;"
}

run_tool() {
  local source_file="$1" compiled_file="$2"
  shift 2
  if $BACKEND_IN_CONTAINER; then
    compose exec -T backend node "backend/dist/src/translation/$compiled_file" "$@"
  else
    local tsx="$ROOT/node_modules/.bin/tsx"
    [[ -x "$tsx" ]] || { echo "Falta tsx. Ejecuta npm install." >&2; return 1; }
    (cd "$ROOT/backend" && "$tsx" "src/translation/$source_file" "$@")
  fi
}

queue_counts() {
  query_value "SELECT count(*) FILTER (WHERE status='pending') || '|' ||
    count(*) FILTER (WHERE status='processing') || '|' ||
    count(*) FILTER (WHERE status='completed') || '|' ||
    count(*) FILTER (WHERE status='failed')
    FROM translation_job WHERE target_locale='$LOCALE';"
}

assert_ollama_ready() {
  local models
  if compose ps --services --status running 2>/dev/null | grep -qx ollama; then
    models="$(compose exec -T ollama ollama list 2>/dev/null)" || true
  elif command -v curl >/dev/null && curl -fsS --max-time 60 http://127.0.0.1:11434/api/tags >/dev/null; then
    models="$(curl -fsS --max-time 60 http://127.0.0.1:11434/api/tags)"
  else
    echo "Ollama no está disponible. Usa la opción 13." >&2
    return 1
  fi
  grep -q 'qwen3:4b-instruct' <<<"$models" || {
    echo "Falta qwen3:4b-instruct. Usa la opción 13." >&2
    return 1
  }
}

initialize_ollama() {
  echo "Iniciando Ollama y descargando aproximadamente 2,5 GB…"
  compose up -d ollama
  if [[ "$DATABASE_SERVICE" == "database" ]]; then
    compose run --rm ollama-pull
  else
    compose exec -T ollama ollama pull qwen3:4b-instruct
  fi
  assert_ollama_ready
  echo "Ollama está preparado."
}

start_worker_detached() {
  if $BACKEND_IN_CONTAINER; then
    setsid docker compose "${COMPOSE_ENV_ARGS[@]}" -f "$COMPOSE_FILE" exec -T backend \
      node backend/dist/src/translation/worker.js \
      >"${TMPDIR:-/tmp}/phoenix-translation-worker.log" 2>&1 &
  else
    setsid "$ROOT/node_modules/.bin/tsx" "$ROOT/backend/src/translation/worker.ts" \
      >"${TMPDIR:-/tmp}/phoenix-translation-worker.log" 2>&1 &
  fi
  WORKER_PID=$!
}

process_all() {
  local monitor="$1" counts pending processing completed failed finished=false interrupted=false
  counts="$(queue_counts)"
  IFS='|' read -r pending processing completed failed <<<"$counts"
  if (( pending + processing == 0 )); then echo "No hay trabajos pendientes."; return; fi

  WORKER_PID=""
  if (( processing > 0 )); then
    echo "Ya existe un worker procesando la cola; se mostrará su progreso."
  else
    assert_ollama_ready
    start_worker_detached
    echo "Worker iniciado con PID $WORKER_PID. Log: ${TMPDIR:-/tmp}/phoenix-translation-worker.log"
  fi
  trap 'interrupted=true' INT
  while true; do
    counts="$(queue_counts)"
    IFS='|' read -r pending processing completed failed <<<"$counts"
    if [[ "$monitor" == "true" ]]; then
      [[ -t 1 ]] && clear
      echo "Procesando toda la cola — $(date +%T)"
      show_live_snapshot
    else
      printf 'Pendientes: %s | Procesando: %s | Completados: %s | Fallidos: %s\n' \
        "$pending" "$processing" "$completed" "$failed"
    fi
    if (( pending + processing == 0 )); then finished=true; echo "Cola terminada."; break; fi
    if [[ "$interrupted" == "true" ]]; then
      echo "Monitor detenido; el worker continúa en segundo plano con PID $WORKER_PID."
      break
    fi
    if [[ -n "$WORKER_PID" ]] && ! kill -0 "$WORKER_PID" 2>/dev/null; then
      echo "El worker terminó antes de vaciar la cola." >&2
      break
    fi
    sleep 2
  done
  trap - INT
  if [[ -n "$WORKER_PID" && "$finished" == "true" ]] && kill -0 "$WORKER_PID" 2>/dev/null; then kill "$WORKER_PID"; fi
}

live_monitor() {
  trap 'echo; return 0' INT
  while true; do
    [[ -t 1 ]] && clear
    echo "Actividad de traducción $LOCALE — $(date +%T)"
    show_live_snapshot
    sleep 2
  done
}

confirm() { read -r -p "$1 [s/N] " answer; [[ "${answer,,}" == "s" ]]; }

detect_environment
if $LIVE_ONCE; then show_live_snapshot; exit 0; fi

while true; do
  cat <<EOF

Phoenix — traducciones ($LOCALE)
  1. Resumen de cobertura y cola
  2. Listar todos los artículos y su traducción
  3. Listar artículos sin traducir
  4. Ver trabajos activos con nombre
  5. Ver historial completo de trabajos
  6. Ver en tiempo real qué se está traduciendo
  7. Auditar calidad de traducciones
  8. Simular la creación de trabajos pendientes
  9. Encolar todos los artículos y rutas pendientes
 10. Procesar un lote ahora
 11. Procesar toda la cola
 12. Procesar toda la cola con progreso en vivo
 13. Preparar Ollama y descargar el modelo local
  0. Salir
EOF
  read -r -p "Opción: " choice
  case "$choice" in
    1) show_coverage ;;
    2) show_articles all ;;
    3) show_articles missing ;;
    4) show_queue true ;;
    5) show_queue false ;;
    6) live_monitor ;;
    7) run_tool audit.ts audit.js "--locale=$LOCALE" ;;
    8) run_tool regenerate.ts regenerate.js "--locale=$LOCALE" --all --dry-run ;;
    9) confirm "¿Encolar todo lo traducible?" && run_tool regenerate.ts regenerate.js "--locale=$LOCALE" --all ;;
    10) assert_ollama_ready && run_tool worker.ts worker.js --once ;;
    11) confirm "¿Procesar toda la cola?" && process_all false ;;
    12) confirm "¿Procesar toda la cola mostrando el progreso?" && process_all true ;;
    13) confirm "¿Iniciar Ollama y descargar unos 2,5 GB?" && initialize_ollama ;;
    0) exit 0 ;;
    *) echo "Opción no válida." ;;
  esac
done
