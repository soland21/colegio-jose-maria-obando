-- Contenido academico de demostracion para los cuatro usuarios locales.
-- Idempotente: crear materias, clases, tareas y anuncios solo si faltan.
USE colegio_jose_maria_obando;
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO subjects (name, is_active)
SELECT demo.name, TRUE
FROM (
  SELECT 'Lengua Castellana' AS name
  UNION ALL SELECT 'Ciencias Naturales'
  UNION ALL SELECT 'Inglés'
) demo
WHERE NOT EXISTS (SELECT 1 FROM subjects s WHERE s.name = demo.name);

-- Cuatro materias por grupo en el periodo académico activo de 2026.
INSERT INTO classes (class_group_id, subject_id, academic_period_id, is_active)
SELECT g.id, s.id, p.id, TRUE
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026' AND y.is_active = TRUE
JOIN academic_periods p ON p.academic_year_id = y.id AND p.name = 'Cuarto periodo'
JOIN subjects s ON s.name IN ('Matemáticas', 'Lengua Castellana', 'Ciencias Naturales', 'Inglés') AND s.is_active = TRUE
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A' AND g.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM classes existing
    WHERE existing.class_group_id = g.id AND existing.subject_id = s.id
      AND existing.academic_period_id = p.id
  );

-- El profesor 2000000001 tiene Sexto A; 2000000002 tiene Séptimo A.
INSERT INTO class_teachers (class_id, teacher_id)
SELECT c.id, teacher.id
FROM classes c
JOIN class_groups g ON g.id = c.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN subjects s ON s.id = c.subject_id
JOIN users teacher ON teacher.login = CASE g.grade_level
  WHEN 'Sexto' THEN '2000000001' WHEN 'Séptimo' THEN '2000000002' END
  AND teacher.role = 'teacher' AND teacher.is_active = TRUE
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A'
  AND s.name IN ('Matemáticas', 'Lengua Castellana', 'Ciencias Naturales', 'Inglés')
  AND NOT EXISTS (
    SELECT 1 FROM class_teachers existing
    WHERE existing.class_id = c.id AND existing.teacher_id = teacher.id
  );

-- Una actividad publicada por asignatura, con plazo proximo para poder ensayar entregas.
INSERT INTO tasks (class_id, created_by, title, instructions, status, published_at, due_at,
                   allow_late_submissions, allow_resubmissions, max_score)
SELECT c.id, teacher.id,
       CONCAT(s.name, ' - actividad de prueba - ', g.grade_level),
       CASE s.name
         WHEN 'Matemáticas' THEN 'Resuelve los ejercicios y escribe el procedimiento paso a paso.'
         WHEN 'Lengua Castellana' THEN 'Lee un texto breve, identifica su idea principal y redacta un resumen.'
         WHEN 'Ciencias Naturales' THEN 'Describe una observacion, explica el proceso y adjunta evidencia si lo deseas.'
         ELSE 'Escribe cinco oraciones sencillas sobre tu rutina usando vocabulario de la unidad.'
       END,
       'published', CURRENT_TIMESTAMP(3), '2026-12-30 23:59:00', TRUE, TRUE, 5.00
FROM classes c
JOIN class_groups g ON g.id = c.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN subjects s ON s.id = c.subject_id
JOIN class_teachers ct ON ct.class_id = c.id
JOIN users teacher ON teacher.id = ct.teacher_id
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A'
  AND s.name IN ('Matemáticas', 'Lengua Castellana', 'Ciencias Naturales', 'Inglés')
  AND teacher.login = CASE g.grade_level
    WHEN 'Sexto' THEN '2000000001' WHEN 'Séptimo' THEN '2000000002' END
  AND NOT EXISTS (
    SELECT 1 FROM tasks existing
    WHERE existing.class_id = c.id
      AND existing.title = CONCAT(s.name, ' - actividad de prueba - ', g.grade_level)
  );

-- Un anuncio por grupo; el alumnado lo ve en su portal.
INSERT INTO announcements (author_id, title, message, audience, status, published_at)
SELECT teacher.id,
       CONCAT('Bienvenida a las pruebas - ', g.grade_level),
       CONCAT('Ya puedes consultar tus materias y actividades de ', g.grade_level,
              '. Prueba una entrega y revisa los comentarios de tu profesor.'),
       'selected_classes', 'published', CURRENT_TIMESTAMP(3)
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN users teacher ON teacher.login = CASE g.grade_level
  WHEN 'Sexto' THEN '2000000001' WHEN 'Séptimo' THEN '2000000002' END
  AND teacher.role = 'teacher'
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A'
  AND NOT EXISTS (
    SELECT 1 FROM announcements existing
    WHERE existing.author_id = teacher.id
      AND existing.title = CONCAT('Bienvenida a las pruebas - ', g.grade_level)
  );

INSERT INTO announcement_classes (announcement_id, class_group_id)
SELECT a.id, g.id
FROM announcements a
JOIN class_groups g ON a.title = CONCAT('Bienvenida a las pruebas - ', g.grade_level)
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A'
  AND NOT EXISTS (
    SELECT 1 FROM announcement_classes existing
    WHERE existing.announcement_id = a.id AND existing.class_group_id = g.id
  );

-- Cada estudiante tiene una entrega calificada y otra pendiente de revision.
INSERT INTO submissions (task_id, student_id, answer_text, teacher_feedback, reviewed_by,
                         reviewed_at, status, submitted_at)
SELECT t.id, student.id,
       CONCAT('Respuesta de demostracion de ', student.first_name,
              ': incluyo el procedimiento y la explicacion solicitada.'),
       'Buen trabajo. La respuesta demuestra el procedimiento solicitado.', teacher.id,
       CURRENT_TIMESTAMP(3), 'reviewed', CURRENT_TIMESTAMP(3)
FROM users student
JOIN student_profiles sp ON sp.user_id = student.id
JOIN enrollments e ON e.student_id = student.id AND e.status = 'active'
JOIN class_groups g ON g.id = e.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN tasks t ON t.title = CONCAT('Matemáticas - actividad de prueba - ', g.grade_level)
JOIN classes c ON c.id = t.class_id AND c.class_group_id = g.id
JOIN class_teachers ct ON ct.class_id = c.id
JOIN users teacher ON teacher.id = ct.teacher_id
WHERE student.login IN ('2000000003', '2000000004')
  AND NOT EXISTS (SELECT 1 FROM submissions old WHERE old.task_id = t.id AND old.student_id = student.id);

INSERT INTO submission_versions (submission_id, version_number, answer_text)
SELECT sub.id, 1, sub.answer_text
FROM submissions sub
JOIN tasks t ON t.id = sub.task_id
JOIN users student ON student.id = sub.student_id
WHERE student.login IN ('2000000003', '2000000004')
  AND t.title LIKE 'Matemáticas - actividad de prueba - %'
  AND NOT EXISTS (
    SELECT 1 FROM submission_versions old
    WHERE old.submission_id = sub.id AND old.version_number = 1
  );

INSERT INTO grades (task_id, student_id, submission_id, graded_by, score, max_score,
                    feedback, is_published, published_at)
SELECT sub.task_id, sub.student_id, sub.id, sub.reviewed_by, 4.50, 5.00,
       sub.teacher_feedback, TRUE, CURRENT_TIMESTAMP(3)
FROM submissions sub
JOIN tasks t ON t.id = sub.task_id
JOIN users student ON student.id = sub.student_id
WHERE student.login IN ('2000000003', '2000000004')
  AND t.title LIKE 'Matemáticas - actividad de prueba - %'
  AND NOT EXISTS (
    SELECT 1 FROM grades old WHERE old.task_id = sub.task_id AND old.student_id = sub.student_id
  );

INSERT INTO submissions (task_id, student_id, answer_text, status, submitted_at)
SELECT t.id, student.id,
       'Entrega de prueba pendiente: este texto permite ensayar la revision del docente.',
       'submitted', CURRENT_TIMESTAMP(3)
FROM users student
JOIN enrollments e ON e.student_id = student.id AND e.status = 'active'
JOIN class_groups g ON g.id = e.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN tasks t ON t.title = CONCAT('Lengua Castellana - actividad de prueba - ', g.grade_level)
JOIN classes c ON c.id = t.class_id AND c.class_group_id = g.id
WHERE student.login IN ('2000000003', '2000000004')
  AND NOT EXISTS (SELECT 1 FROM submissions old WHERE old.task_id = t.id AND old.student_id = student.id);

INSERT INTO submission_versions (submission_id, version_number, answer_text)
SELECT sub.id, 1, sub.answer_text
FROM submissions sub
JOIN tasks t ON t.id = sub.task_id
JOIN users student ON student.id = sub.student_id
WHERE student.login IN ('2000000003', '2000000004')
  AND t.title LIKE 'Lengua Castellana - actividad de prueba - %'
  AND NOT EXISTS (
    SELECT 1 FROM submission_versions old
    WHERE old.submission_id = sub.id AND old.version_number = 1
  );

COMMIT;

SELECT g.grade_level AS grado, s.name AS materia, u.login AS documento_docente,
       COUNT(DISTINCT t.id) AS tareas_publicadas
FROM classes c
JOIN class_groups g ON g.id = c.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN subjects s ON s.id = c.subject_id
JOIN class_teachers ct ON ct.class_id = c.id
JOIN users u ON u.id = ct.teacher_id
LEFT JOIN tasks t ON t.class_id = c.id AND t.status = 'published'
WHERE g.grade_level IN ('Sexto', 'Séptimo') AND g.group_name = 'A'
GROUP BY g.grade_level, s.name, u.login
ORDER BY g.grade_level, s.name;

SELECT student.login AS documento_estudiante, t.title AS tarea, sub.status AS estado_entrega,
       gr.score, gr.max_score, gr.is_published AS nota_publicada
FROM submissions sub
JOIN users student ON student.id = sub.student_id
JOIN tasks t ON t.id = sub.task_id
LEFT JOIN grades gr ON gr.submission_id = sub.id
WHERE student.login IN ('2000000003', '2000000004')
  AND t.title LIKE '%actividad de prueba%'
ORDER BY student.login, t.title;
