-- Datos de integración del flujo profesor -> clase/grupo -> estudiante.
-- Seguro para volver a ejecutar: solo agrega entidades que aún no existan.
-- Profesor de prueba: documento 1000000000 / contraseña Docente2026!
-- Estudiante A (ya creado): 1000000001 / contraseña Estudiante2026!
-- Estudiante B: documento 1000000002 / contraseña Estudiante2026!
USE colegio_jose_maria_obando;
SET NAMES utf8mb4;
START TRANSACTION;

-- Cuentas dedicadas a pruebas; no se cambian las cuentas existentes.
INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
SELECT '1000000000', '$2a$10$wU6E9utsbNT.stkTCRH/nuGW8Wl.UbM2xpdE09cQ1uf9Fxyb4hLLG',
       'teacher', 'Docente', 'Demostración', TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE login = '1000000000');

INSERT INTO teacher_profiles (user_id, staff_code)
SELECT u.id, 'DEMO-DOC-001'
FROM users u
WHERE u.login = '1000000000' AND u.role = 'teacher'
  AND NOT EXISTS (SELECT 1 FROM teacher_profiles WHERE user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM teacher_profiles WHERE staff_code = 'DEMO-DOC-001');

INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
SELECT '1000000002', '$2a$10$JAY6HtDhbbR9Hrv.WXhiz.lIeZp7iR3MJQw8wx9v0kaH7dtFJFo4m',
       'student', 'Estudiante', 'Demostración B', TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE login = '1000000002');

INSERT INTO student_profiles (user_id, student_code)
SELECT u.id, 'DEMO-EST-002'
FROM users u
WHERE u.login = '1000000002' AND u.role = 'student'
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE student_code = 'DEMO-EST-002');

-- El año y los periodos cubren el calendario académico 2026.
INSERT INTO academic_years (name, starts_on, ends_on, is_active)
SELECT '2026', '2026-01-01', '2026-12-31', TRUE
WHERE NOT EXISTS (SELECT 1 FROM academic_years WHERE name = '2026');

INSERT INTO academic_periods (academic_year_id, name, starts_on, ends_on)
SELECT y.id, p.name, p.starts_on, p.ends_on
FROM academic_years y
JOIN (
  SELECT 'Primer periodo' AS name, DATE('2026-01-01') AS starts_on, DATE('2026-03-31') AS ends_on
  UNION ALL SELECT 'Segundo periodo', DATE('2026-04-01'), DATE('2026-06-30')
  UNION ALL SELECT 'Tercer periodo', DATE('2026-07-01'), DATE('2026-09-30')
  UNION ALL SELECT 'Cuarto periodo', DATE('2026-10-01'), DATE('2026-12-31')
) p ON y.name = '2026'
WHERE NOT EXISTS (
  SELECT 1 FROM academic_periods existing
  WHERE existing.academic_year_id = y.id AND existing.name = p.name
);

-- Grados de Sexto a Undécimo, cada uno con grupos A y B.
INSERT INTO class_groups (academic_year_id, grade_level, group_name, display_name, is_active)
SELECT y.id, g.grade_level, g.group_name, g.display_name, TRUE
FROM academic_years y
JOIN (
  SELECT 'Sexto' AS grade_level, 'A' AS group_name, 'Sexto A - Pruebas' AS display_name
  UNION ALL SELECT 'Sexto', 'B', 'Sexto B - Pruebas'
  UNION ALL SELECT 'Séptimo', 'A', 'Séptimo A - Pruebas'
  UNION ALL SELECT 'Séptimo', 'B', 'Séptimo B - Pruebas'
  UNION ALL SELECT 'Octavo', 'A', 'Octavo A - Pruebas'
  UNION ALL SELECT 'Octavo', 'B', 'Octavo B - Pruebas'
  UNION ALL SELECT 'Noveno', 'A', 'Noveno A - Pruebas'
  UNION ALL SELECT 'Noveno', 'B', 'Noveno B - Pruebas'
  UNION ALL SELECT 'Décimo', 'A', 'Décimo A - Pruebas'
  UNION ALL SELECT 'Décimo', 'B', 'Décimo B - Pruebas'
  UNION ALL SELECT 'Undécimo', 'A', 'Undécimo A - Pruebas'
  UNION ALL SELECT 'Undécimo', 'B', 'Undécimo B - Pruebas'
) g ON y.name = '2026'
WHERE NOT EXISTS (
  SELECT 1 FROM class_groups existing
  WHERE existing.academic_year_id = y.id
    AND existing.grade_level = g.grade_level AND existing.group_name = g.group_name
);

INSERT INTO subjects (name, is_active)
SELECT 'Matemáticas', TRUE
WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE name = 'Matemáticas');

-- Una clase de Matemáticas por grupo y por cada periodo académico.
INSERT INTO classes (class_group_id, subject_id, academic_period_id, is_active)
SELECT g.id, s.id, p.id, TRUE
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN subjects s ON s.name = 'Matemáticas'
JOIN academic_periods p ON p.academic_year_id = y.id
WHERE g.grade_level IN ('Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo')
  AND g.group_name IN ('A', 'B')
  AND NOT EXISTS (
    SELECT 1 FROM classes existing
    WHERE existing.class_group_id = g.id AND existing.subject_id = s.id
      AND existing.academic_period_id = p.id
  );

-- El docente de demostración queda asignado a todos los grados de prueba.
INSERT INTO class_teachers (class_id, teacher_id)
SELECT c.id, tp.user_id
FROM classes c
JOIN class_groups g ON g.id = c.class_group_id
JOIN teacher_profiles tp ON tp.staff_code = 'DEMO-DOC-001'
WHERE g.grade_level IN ('Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo')
  AND g.group_name IN ('A', 'B')
  AND NOT EXISTS (
    SELECT 1 FROM class_teachers existing
    WHERE existing.class_id = c.id AND existing.teacher_id = tp.user_id
  );

-- Cada estudiante se matricula en un solo grupo para la prueba de aislamiento.
INSERT INTO enrollments (class_group_id, student_id, status)
SELECT g.id, u.id, 'active'
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN users u ON (
  (g.group_name = 'A' AND u.login = '1000000001') OR
  (g.group_name = 'B' AND u.login = '1000000002')
)
JOIN student_profiles sp ON sp.user_id = u.id
WHERE g.grade_level = 'Sexto' AND g.group_name IN ('A', 'B')
  AND NOT EXISTS (
    SELECT 1 FROM enrollments existing
    WHERE existing.class_group_id = g.id AND existing.student_id = u.id
  );

-- Dos tareas del grupo A: una ya calificada y otra para probar una nueva entrega.
-- La tarea del grupo B sirve para comprobar que el estudiante del grupo A no la ve.
INSERT INTO tasks (
  class_id, created_by, title, instructions, status, published_at, due_at,
  allow_late_submissions, allow_resubmissions
)
SELECT c.id, tp.user_id, task.title, task.instructions, 'published', CURRENT_TIMESTAMP(3),
       task.due_at, FALSE, FALSE
FROM (
  SELECT 'A' AS group_name,
         'Práctica de fracciones - Sexto A (muestra calificada)' AS title,
         'Resuelve las operaciones, simplifica cada fracción y explica el procedimiento.' AS instructions,
         CAST('2026-12-15 23:59:00' AS DATETIME) AS due_at
  UNION ALL SELECT 'A',
         'Problemas de proporciones - Sexto A (prueba de entrega)',
         'Resuelve los problemas de proporciones y adjunta tu procedimiento en PDF.',
         CAST('2026-12-18 23:59:00' AS DATETIME)
  UNION ALL SELECT 'B',
         'Operaciones con decimales - Sexto B (prueba de grupo)',
         'Resuelve las operaciones con decimales y muestra cada paso.',
         CAST('2026-12-16 23:59:00' AS DATETIME)
) task
JOIN class_groups g ON g.grade_level = 'Sexto' AND g.group_name = task.group_name
JOIN academic_years y ON y.id = g.academic_year_id AND y.name = '2026'
JOIN subjects s ON s.name = 'Matemáticas'
JOIN classes c ON c.class_group_id = g.id AND c.subject_id = s.id
JOIN academic_periods p ON p.id = c.academic_period_id AND p.name = 'Cuarto periodo'
JOIN teacher_profiles tp ON tp.staff_code = 'DEMO-DOC-001'
WHERE NOT EXISTS (
  SELECT 1 FROM tasks existing
  WHERE existing.class_id = c.id AND existing.created_by = tp.user_id
    AND existing.title = task.title
);

-- Una entrega revisada de Sexto A para que el alumno pueda consultar nota y comentario.
INSERT INTO submissions (
  task_id, student_id, answer_text, teacher_feedback, reviewed_by, reviewed_at,
  status, submitted_at
)
SELECT t.id, sp.user_id,
       'Convertí las fracciones a un denominador común y simplifiqué el resultado. Incluí el procedimiento de cada ejercicio.',
       'Buen procedimiento y resultados correctos. Revisa únicamente la simplificación del último ejercicio.',
       tp.user_id, CURRENT_TIMESTAMP(3), 'reviewed', t.published_at
FROM tasks t
JOIN classes c ON c.id = t.class_id
JOIN class_groups g ON g.id = c.class_group_id AND g.grade_level = 'Sexto' AND g.group_name = 'A'
JOIN users student ON student.login = '1000000001'
JOIN student_profiles sp ON sp.user_id = student.id
JOIN teacher_profiles tp ON tp.staff_code = 'DEMO-DOC-001'
WHERE t.title = 'Práctica de fracciones - Sexto A (muestra calificada)'
  AND NOT EXISTS (SELECT 1 FROM submissions existing WHERE existing.task_id = t.id AND existing.student_id = sp.user_id);

INSERT INTO submission_versions (submission_id, version_number, answer_text, submitted_at)
SELECT s.id, 1, s.answer_text, s.submitted_at
FROM submissions s
JOIN tasks t ON t.id = s.task_id
JOIN users student ON student.id = s.student_id AND student.login = '1000000001'
WHERE t.title = 'Práctica de fracciones - Sexto A (muestra calificada)'
  AND NOT EXISTS (
    SELECT 1 FROM submission_versions existing
    WHERE existing.submission_id = s.id AND existing.version_number = 1
  );

INSERT INTO grades (
  task_id, student_id, submission_id, graded_by, score, max_score,
  feedback, is_published, published_at
)
SELECT s.task_id, s.student_id, s.id, tp.user_id, 4.50, 5.00,
       s.teacher_feedback, TRUE, CURRENT_TIMESTAMP(3)
FROM submissions s
JOIN tasks t ON t.id = s.task_id
JOIN users student ON student.id = s.student_id AND student.login = '1000000001'
JOIN teacher_profiles tp ON tp.staff_code = 'DEMO-DOC-001'
WHERE t.title = 'Práctica de fracciones - Sexto A (muestra calificada)'
  AND NOT EXISTS (
    SELECT 1 FROM grades existing
    WHERE existing.task_id = s.task_id AND existing.student_id = s.student_id
  );

INSERT INTO grade_change_history (
  grade_id, changed_by, old_score, new_score, old_feedback, new_feedback
)
SELECT gr.id, gr.graded_by, NULL, gr.score, NULL, gr.feedback
FROM grades gr
JOIN tasks t ON t.id = gr.task_id
JOIN users student ON student.id = gr.student_id AND student.login = '1000000001'
WHERE t.title = 'Práctica de fracciones - Sexto A (muestra calificada)'
  AND NOT EXISTS (
    SELECT 1 FROM grade_change_history h WHERE h.grade_id = gr.id
  );

COMMIT;

-- Resultado de verificación legible tras la carga.
SELECT g.display_name AS grupo, u.login AS documento, u.first_name, u.last_name
FROM enrollments e
JOIN class_groups g ON g.id = e.class_group_id
JOIN users u ON u.id = e.student_id
WHERE u.login IN ('1000000001', '1000000002') AND e.status = 'active'
ORDER BY g.display_name;

SELECT g.display_name AS grupo, s.name AS asignatura, t.title AS tarea,
       u.login AS documento_profesor, t.status, t.due_at
FROM tasks t
JOIN classes c ON c.id = t.class_id
JOIN class_groups g ON g.id = c.class_group_id
JOIN subjects s ON s.id = c.subject_id
JOIN users u ON u.id = t.created_by
WHERE t.title LIKE '%Sexto % (muestra calificada)'
   OR t.title LIKE '%Sexto % (prueba de entrega)'
   OR t.title LIKE '%Sexto % (prueba de grupo)'
ORDER BY g.display_name, t.title;

SELECT t.title AS tarea, u.login AS documento_estudiante,
       gr.score, gr.max_score, gr.feedback, gr.is_published,
       teacher.login AS documento_profesor, s.status AS estado_entrega
FROM grades gr
JOIN tasks t ON t.id = gr.task_id
JOIN users u ON u.id = gr.student_id
JOIN users teacher ON teacher.id = gr.graded_by
JOIN submissions s ON s.id = gr.submission_id
WHERE t.title = 'Práctica de fracciones - Sexto A (muestra calificada)';
