-- Consolida la fila de Matemáticas con caracteres dañados, conservando clases,
-- tareas, entregas, calificaciones y asignaciones docentes asociadas.
USE colegio_jose_maria_obando;
SET NAMES utf8mb4;

SET @math_subject_id = (
  SELECT id FROM subjects
  WHERE CAST(name AS BINARY) = UNHEX('4D6174656DC3A17469636173')
  LIMIT 1
);
SET @broken_subject_id = (
  SELECT id FROM subjects
  WHERE CAST(name AS BINARY) = UNHEX('4D6174656DE2949CC3AD7469636173')
  LIMIT 1
);

START TRANSACTION;

INSERT IGNORE INTO class_teachers (class_id, teacher_id)
SELECT canonical.id, assignments.teacher_id
FROM classes damaged
JOIN classes canonical
  ON canonical.class_group_id = damaged.class_group_id
 AND canonical.academic_period_id = damaged.academic_period_id
 AND canonical.subject_id = @math_subject_id
JOIN class_teachers assignments ON assignments.class_id = damaged.id
WHERE damaged.subject_id = @broken_subject_id;

UPDATE tasks task
JOIN classes damaged ON damaged.id = task.class_id
JOIN classes canonical
  ON canonical.class_group_id = damaged.class_group_id
 AND canonical.academic_period_id = damaged.academic_period_id
 AND canonical.subject_id = @math_subject_id
SET task.class_id = canonical.id
WHERE damaged.subject_id = @broken_subject_id;

DELETE assignments
FROM class_teachers assignments
JOIN classes damaged ON damaged.id = assignments.class_id
JOIN classes canonical
  ON canonical.class_group_id = damaged.class_group_id
 AND canonical.academic_period_id = damaged.academic_period_id
 AND canonical.subject_id = @math_subject_id
WHERE damaged.subject_id = @broken_subject_id;

DELETE damaged
FROM classes damaged
JOIN classes canonical
  ON canonical.class_group_id = damaged.class_group_id
 AND canonical.academic_period_id = damaged.academic_period_id
 AND canonical.subject_id = @math_subject_id
WHERE damaged.subject_id = @broken_subject_id;

UPDATE classes
SET subject_id = @math_subject_id
WHERE subject_id = @broken_subject_id;

DELETE FROM subjects WHERE id = @broken_subject_id;

COMMIT;

SELECT id, name
FROM subjects
WHERE name LIKE 'Matem%ticas';
