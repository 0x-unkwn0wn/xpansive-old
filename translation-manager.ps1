[CmdletBinding()]
param(
    [ValidateSet("en")]
    [string]$Locale = "en",
    [switch]$LiveOnce
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$BackendRoot = Join-Path $ProjectRoot "backend"
$Tsx = Join-Path $ProjectRoot "node_modules\.bin\tsx.cmd"

function Find-DatabaseService {
    $running = @(& docker compose -f (Join-Path $ProjectRoot "docker-compose.yml") ps --services --status running 2>$null)
    foreach ($candidate in @("postgres", "database")) {
        if ($running -contains $candidate) { return $candidate }
    }
    throw "PostgreSQL no está ejecutándose. Inícialo con: docker compose up -d postgres"
}

function Invoke-DatabaseQuery([string]$Sql) {
    if (Test-Path -LiteralPath $Tsx) {
        $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Sql))
        Push-Location $BackendRoot
        try {
            & $Tsx "src/db/readOnlyQuery.ts" "--base64=$encoded"
            if ($LASTEXITCODE -eq 0) { return }
        } finally { Pop-Location }
        Write-Host "La consulta directa falló; probando mediante Docker…" -ForegroundColor Yellow
    }
    $service = Find-DatabaseService
    $compose = if ($service -eq "database") { "compose.production.yml" } else { "docker-compose.yml" }
    $database = if ($service -eq "database") { "phoenix_knowledge" } else { "phoenix_knowledge" }
    & docker compose -f (Join-Path $ProjectRoot $compose) exec -T $service `
        psql -X -P pager=off -U phoenix -d $database -c $Sql
    if ($LASTEXITCODE -ne 0) { throw "La consulta a PostgreSQL falló." }
}

function Show-Coverage {
    Invoke-DatabaseQuery @"
WITH published AS (
  SELECT cv.id, cv.name
    FROM concept_head h
    JOIN concept_version cv ON cv.id = h.current_version_id
   WHERE cv.status = 'published'
), translated AS (
  SELECT concept_version_id, status
    FROM concept_version_translation
   WHERE locale = '$Locale'
)
SELECT
  count(*) AS total_articles,
  count(t.concept_version_id) AS translated,
  count(*) - count(t.concept_version_id) AS missing,
  round(100.0 * count(t.concept_version_id) / NULLIF(count(*), 0), 1) AS percent
FROM published p
LEFT JOIN translated t ON t.concept_version_id = p.id;

SELECT status, count(*)
  FROM concept_version_translation t
  JOIN concept_head h ON h.current_version_id = t.concept_version_id
 WHERE locale = '$Locale'
 GROUP BY status
 ORDER BY status;

SELECT status, count(*)
  FROM translation_job
 WHERE target_locale = '$Locale'
 GROUP BY status
 ORDER BY status;
"@
}

function Show-Articles([bool]$OnlyMissing) {
    $condition = if ($OnlyMissing) { "AND t.concept_version_id IS NULL" } else { "" }
    Invoke-DatabaseQuery @"
SELECT cv.name AS article,
       c.slug,
       coalesce(t.status, 'missing') AS translation,
       coalesce(array_to_string(t.quality_flags, ', '), '') AS quality_flags,
       to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated
  FROM concept_head h
  JOIN concept c ON c.id = h.concept_id
  JOIN concept_version cv ON cv.id = h.current_version_id
  LEFT JOIN concept_version_translation t
    ON t.concept_version_id = cv.id AND t.locale = '$Locale'
 WHERE cv.status = 'published' $condition
 ORDER BY cv.name;
"@
}

function Show-Queue([bool]$ActiveOnly) {
    $condition = if ($ActiveOnly) { "AND j.status IN ('processing', 'pending')" } else { "" }
    $limit = if ($ActiveOnly) { "LIMIT 20" } else { "" }
    Invoke-DatabaseQuery @"
SELECT j.status,
       CASE j.target_type
         WHEN 'concept' THEN cv.name
         ELSE lpv.title
       END AS item,
       j.target_type AS type,
       j.attempts,
       coalesce(j.provider, '') AS provider,
       coalesce(j.model, '') AS model,
       coalesce(j.duration_ms::text, '') AS duration_ms,
       to_char(j.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS updated,
       left(coalesce(j.last_error, ''), 100) AS error
  FROM translation_job j
  LEFT JOIN concept_version cv
    ON j.target_type = 'concept' AND cv.id = j.target_version_id
  LEFT JOIN learning_path_version lpv
    ON j.target_type = 'learning_path' AND lpv.id = j.target_version_id
 WHERE j.target_locale = '$Locale' $condition
 ORDER BY CASE j.status WHEN 'processing' THEN 0 WHEN 'pending' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END,
          j.updated_at DESC
 $limit;
"@
}

function Invoke-TranslationTool([string]$File, [string[]]$Arguments) {
    if (-not (Test-Path -LiteralPath $Tsx)) {
        throw "No se encontró tsx. Ejecuta npm install desde la raíz del proyecto."
    }
    Push-Location $BackendRoot
    try {
        & $Tsx $File @Arguments
        if ($LASTEXITCODE -ne 0) { throw "La herramienta de traducción terminó con error." }
    } finally {
        Pop-Location
    }
}

function Show-LiveSnapshot {
    Invoke-DatabaseQuery @"
WITH totals AS (
  SELECT count(*)::int AS total,
         count(*) FILTER (WHERE status = 'completed')::int AS completed,
         count(*) FILTER (WHERE status = 'pending')::int AS pending,
         count(*) FILTER (WHERE status = 'processing')::int AS processing,
         count(*) FILTER (WHERE status = 'failed')::int AS failed
    FROM translation_job
   WHERE target_locale = '$Locale'
)
SELECT total, completed, pending, processing, failed,
       round(100.0 * completed / NULLIF(total, 0), 1) AS queue_percent
  FROM totals;

SELECT CASE j.target_type WHEN 'concept' THEN cv.name ELSE pv.title END AS translating_now,
       j.target_type AS type,
       j.attempts,
       date_trunc('second', now() - j.updated_at) AS elapsed,
       left(regexp_replace(
         CASE j.target_type WHEN 'concept' THEN coalesce(cv.summary, cv.body, '') ELSE pv.description END,
         E'[\\n\\r]+', ' ', 'g'), 350) AS source_preview
  FROM translation_job j
  LEFT JOIN concept_version cv
    ON j.target_type = 'concept' AND cv.id = j.target_version_id
  LEFT JOIN learning_path_version pv
    ON j.target_type = 'learning_path' AND pv.id = j.target_version_id
 WHERE j.target_locale = '$Locale' AND j.status = 'processing'
 ORDER BY j.updated_at
 LIMIT 1;

SELECT CASE j.target_type WHEN 'concept' THEN cv.name ELSE pv.title END AS recently_completed,
       j.target_type AS type,
       coalesce(j.duration_ms::text || ' ms', '') AS duration,
       coalesce(j.provider, '') AS provider,
       left(regexp_replace(
         CASE j.target_type
           WHEN 'concept' THEN coalesce(ct.summary, ct.body, '')
           ELSE coalesce(pt.description, pt.learning_outcome, '')
         END, E'[\\n\\r]+', ' ', 'g'), 350) AS translated_preview
  FROM translation_job j
  LEFT JOIN concept_version cv
    ON j.target_type = 'concept' AND cv.id = j.target_version_id
  LEFT JOIN learning_path_version pv
    ON j.target_type = 'learning_path' AND pv.id = j.target_version_id
  LEFT JOIN concept_version_translation ct
    ON j.target_type = 'concept' AND ct.concept_version_id = j.target_version_id AND ct.locale = j.target_locale
  LEFT JOIN learning_path_version_translation pt
    ON j.target_type = 'learning_path' AND pt.path_version_id = j.target_version_id AND pt.locale = j.target_locale
 WHERE j.target_locale = '$Locale' AND j.status = 'completed'
 ORDER BY j.finished_at DESC NULLS LAST
 LIMIT 5;
"@
}

function Show-LiveProgress {
    Write-Host "Actualización cada 2 segundos. Pulsa Ctrl+C para detener el monitor." -ForegroundColor DarkGray
    try {
        while ($true) {
            if (-not [Console]::IsOutputRedirected) { Clear-Host }
            Write-Host "Actividad de traducción $Locale — $(Get-Date -Format 'HH:mm:ss')" -ForegroundColor Cyan
            Write-Host "La vista previa inglesa aparece cuando el proveedor termina el elemento." -ForegroundColor DarkGray
            Show-LiveSnapshot
            Start-Sleep -Seconds 2
        }
    } finally {
        Write-Host "Monitor detenido."
    }
}

function Get-QueueCounts {
    $sql = "SELECT count(*) FILTER (WHERE status='pending') || '|' || count(*) FILTER (WHERE status='processing') || '|' || count(*) FILTER (WHERE status='completed') || '|' || count(*) FILTER (WHERE status='failed') AS value FROM translation_job WHERE target_locale='$Locale';"
    if (Test-Path -LiteralPath $Tsx) {
        $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($sql))
        Push-Location $BackendRoot
        try { $value = (& $Tsx "src/db/readOnlyQuery.ts" "--base64=$encoded" --scalar).Trim() }
        finally { Pop-Location }
        if ($LASTEXITCODE -eq 0 -and $value -match '^\d+\|\d+\|\d+\|\d+$') {
            $parts = $value.Split('|')
            return [pscustomobject]@{ Pending=[int]$parts[0]; Processing=[int]$parts[1]; Completed=[int]$parts[2]; Failed=[int]$parts[3] }
        }
    }
    $service = Find-DatabaseService
    $compose = if ($service -eq "database") { "compose.production.yml" } else { "docker-compose.yml" }
    $value = (& docker compose -f (Join-Path $ProjectRoot $compose) exec -T $service `
        psql -X -tA -F '|' -U phoenix -d phoenix_knowledge -c $sql).Trim()
    if ($LASTEXITCODE -ne 0 -or $value -notmatch '^\d+\|\d+\|\d+\|\d+$') {
        throw "No se pudo leer el estado de la cola."
    }
    $parts = $value.Split('|')
    return [pscustomobject]@{
        Pending = [int]$parts[0]
        Processing = [int]$parts[1]
        Completed = [int]$parts[2]
        Failed = [int]$parts[3]
    }
}

function Process-AllTranslations([bool]$WithMonitor) {
    if (-not (Test-Path -LiteralPath $Tsx)) {
        throw "No se encontró tsx. Ejecuta npm install desde la raíz del proyecto."
    }
    $before = Get-QueueCounts
    if (($before.Pending + $before.Processing) -eq 0) {
        Write-Host "No hay trabajos pendientes ni en proceso." -ForegroundColor Yellow
        return
    }

    $worker = $null
    if ($before.Processing -gt 0) {
        Write-Host "Ya existe un worker procesando la cola; me conectaré a su progreso." -ForegroundColor Cyan
    } else {
        Assert-OllamaReady
        Write-Host "Iniciando el worker para vaciar la cola…" -ForegroundColor Cyan
        $worker = Start-Process -FilePath $Tsx `
            -ArgumentList "src/translation/worker.ts" `
            -WorkingDirectory $BackendRoot `
            -WindowStyle Hidden `
            -PassThru
    }
    $finished = $false

    try {
        while ($true) {
            $counts = Get-QueueCounts
            if ($WithMonitor) {
                if (-not [Console]::IsOutputRedirected) { Clear-Host }
                Write-Host "Procesando toda la cola — $(Get-Date -Format 'HH:mm:ss')" -ForegroundColor Cyan
                Write-Host "El worker se detendrá automáticamente cuando no queden trabajos." -ForegroundColor DarkGray
                Show-LiveSnapshot
            } else {
                Write-Host ("Pendientes: {0} | Procesando: {1} | Completados: {2} | Fallidos: {3}" -f `
                    $counts.Pending, $counts.Processing, $counts.Completed, $counts.Failed)
            }

            if (($counts.Pending + $counts.Processing) -eq 0) {
                Write-Host "Cola terminada." -ForegroundColor Green
                $finished = $true
                break
            }
            if ($null -ne $worker -and $worker.HasExited) {
                throw "El worker terminó antes de vaciar la cola (código $($worker.ExitCode))."
            }
            Start-Sleep -Seconds 2
            if ($null -ne $worker) { $worker.Refresh() }
        }
    } finally {
        if ($null -ne $worker -and $finished -and -not $worker.HasExited) {
            Stop-Process -Id $worker.Id
            $worker.WaitForExit()
        }
        if ($null -ne $worker -and -not $finished -and -not $worker.HasExited) {
            Write-Host "El monitor se detuvo, pero el worker continúa procesando en segundo plano (PID $($worker.Id))." -ForegroundColor Yellow
        }
        if ($null -ne $worker) { $worker.Dispose() }
    }
}

function Assert-OllamaReady {
    try {
        $tags = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 60
    } catch {
        throw "Ollama no está disponible. Usa la opción 13 para iniciarlo y descargar el modelo."
    }
    $available = @($tags.models | ForEach-Object { $_.name })
    if (-not ($available | Where-Object { $_ -eq "qwen3:4b-instruct" -or $_ -like "qwen3:4b-instruct*" })) {
        throw "Falta el modelo qwen3:4b-instruct. Usa la opción 13 para descargarlo."
    }
}

function Initialize-Ollama {
    Write-Host "Iniciando Ollama (la primera descarga ocupa aproximadamente 2,5 GB)…" -ForegroundColor Cyan
    & docker compose --profile translation up -d ollama
    if ($LASTEXITCODE -ne 0) { throw "Docker no pudo iniciar Ollama." }
    & docker compose exec -T ollama ollama pull qwen3:4b-instruct
    if ($LASTEXITCODE -ne 0) { throw "No se pudo descargar qwen3:4b-instruct." }
    Assert-OllamaReady
    Write-Host "Ollama y qwen3:4b-instruct están preparados." -ForegroundColor Green
}

function Confirm-Action([string]$Question) {
    return (Read-Host "$Question [s/N]").Trim().ToLowerInvariant() -eq "s"
}

if ($LiveOnce) {
    Show-LiveSnapshot
    return
}

while ($true) {
    Write-Host ""
    Write-Host "Phoenix — traducciones ($Locale)" -ForegroundColor Cyan
    Write-Host "  1. Resumen de cobertura y cola"
    Write-Host "  2. Listar todos los artículos y su traducción"
    Write-Host "  3. Listar artículos sin traducir"
    Write-Host "  4. Ver trabajos activos con nombre"
    Write-Host "  5. Ver historial completo de trabajos"
    Write-Host "  6. Ver en tiempo real qué se está traduciendo"
    Write-Host "  7. Auditar calidad de traducciones"
    Write-Host "  8. Simular la creación de trabajos pendientes"
    Write-Host "  9. Encolar todos los artículos y rutas pendientes"
    Write-Host " 10. Procesar un lote ahora"
    Write-Host " 11. Procesar toda la cola"
    Write-Host " 12. Procesar toda la cola con progreso en vivo"
    Write-Host " 13. Preparar Ollama y descargar el modelo local"
    Write-Host "  0. Salir"
    $choice = (Read-Host "Opción").Trim()

    try {
        switch ($choice) {
            "1" { Show-Coverage }
            "2" { Show-Articles $false }
            "3" { Show-Articles $true }
            "4" { Show-Queue $true }
            "5" { Show-Queue $false }
            "6" { Show-LiveProgress }
            "7" { Invoke-TranslationTool "src/translation/audit.ts" @("--locale=$Locale") }
            "8" { Invoke-TranslationTool "src/translation/regenerate.ts" @("--locale=$Locale", "--all", "--dry-run") }
            "9" {
                if (Confirm-Action "¿Encolar todo lo que aún no tiene traducción?") {
                    Invoke-TranslationTool "src/translation/regenerate.ts" @("--locale=$Locale", "--all")
                }
            }
            "10" { Invoke-TranslationTool "src/translation/worker.ts" @("--once") }
            "11" {
                if (Confirm-Action "¿Procesar toda la cola hasta terminar?") { Process-AllTranslations $false }
            }
            "12" {
                if (Confirm-Action "¿Procesar toda la cola mostrando el progreso?") { Process-AllTranslations $true }
            }
            "13" {
                if (Confirm-Action "¿Iniciar Ollama y descargar unos 2,5 GB?") { Initialize-Ollama }
            }
            "0" { return }
            default { Write-Warning "Opción no válida." }
        }
    } catch {
        Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}
