CREATE TABLE admin_audit_log (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    UUID REFERENCES app_user(id) ON DELETE SET NULL,
  actor_name  TEXT,
  action      TEXT NOT NULL,
  outcome     TEXT NOT NULL CHECK (outcome IN ('success', 'rejected', 'failure')),
  target_type TEXT,
  target_id   TEXT,
  request_id  TEXT NOT NULL,
  ip_masked   TEXT NOT NULL,
  user_agent  TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX admin_audit_log_occurred_idx ON admin_audit_log (occurred_at DESC, id DESC);
CREATE INDEX admin_audit_log_actor_idx ON admin_audit_log (actor_id, occurred_at DESC);
