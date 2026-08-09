UPDATE translation_job AS job
SET status = 'pending', attempts = 0, available_at = now(),
    last_error = NULL, updated_at = now()
FROM concept_version AS version
WHERE job.target_type = 'concept'
  AND job.target_version_id = version.id
  AND job.target_locale = 'en'
  AND version.name = 'HTTP';

