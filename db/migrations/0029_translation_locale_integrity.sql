-- El locale editado forma parte de la propuesta: nunca se deduce del idioma de
-- la interfaz ni de Accept-Language. Las propuestas historicas son canonicas.
ALTER TABLE proposal
  ADD COLUMN content_locale TEXT NOT NULL DEFAULT 'es'
  CHECK (content_locale IN ('es', 'en'));

CREATE INDEX idx_proposal_content_locale ON proposal (content_locale);

