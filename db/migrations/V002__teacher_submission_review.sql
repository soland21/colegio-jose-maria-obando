-- Ejecutar una sola vez sobre bases creadas antes de esta migración.
ALTER TABLE submissions
  ADD COLUMN teacher_feedback TEXT NULL AFTER answer_text,
  ADD COLUMN reviewed_by BIGINT UNSIGNED NULL AFTER teacher_feedback,
  ADD COLUMN reviewed_at DATETIME(3) NULL AFTER reviewed_by,
  ADD CONSTRAINT fk_submission_reviewer FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON UPDATE CASCADE ON DELETE RESTRICT;
