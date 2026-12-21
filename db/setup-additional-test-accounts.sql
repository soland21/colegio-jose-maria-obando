-- Cuentas adicionales de demostración para desarrollo local.
-- Ejecutar después de db/seed-test-data.sql.
-- Docente: documento 1000000003 / contraseña Docente2026!
-- Estudiante Sexto A: documento 1000000004 / contraseña Estudiante2026!
-- Estudiante Sexto B: documento 1000000005 / contraseña Estudiante2026!
-- Seguro para volver a ejecutar: no reemplaza usuarios ya existentes.
USE colegio_jose_maria_obando;
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
SELECT '1000000003', '$2a$10$wU6E9utsbNT.stkTCRH/nuGW8Wl.UbM2xpdE09cQ1uf9Fxyb4hLLG',
       'teacher', 'Docente', 'Pruebas Dos', TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE login = '1000000003');

INSERT INTO teacher_profiles (user_id, staff_code)
SELECT u.id, 'DEMO-DOC-003'
FROM users u
WHERE u.login = '1000000003' AND u.role = 'teacher'
  AND NOT EXISTS (SELECT 1 FROM teacher_profiles WHERE user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM teacher_profiles WHERE staff_code = 'DEMO-DOC-003');

INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
SELECT '1000000004', '$2a$10$Y6UwhuwFk476zXjeH8kOreT1BGl6stVfCHE.NhsuhH2vEJurooKHK',
       'student', 'Estudiante', 'Pruebas Dos', TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE login = '1000000004');

INSERT INTO student_profiles (user_id, student_code)
SELECT u.id, 'DEMO-EST-004'
FROM users u
WHERE u.login = '1000000004' AND u.role = 'student'
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE student_code = 'DEMO-EST-004');

INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
SELECT '1000000005', '$2a$10$JAY6HtDhbbR9Hrv.WXhiz.lIeZp7iR3MJQw8wx9v0kaH7dtFJFo4m',
       'student', 'Estudiante', 'Pruebas Sexto B', TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE login = '1000000005');

INSERT INTO student_profiles (user_id, student_code)
SELECT u.id, 'DEMO-EST-005'
FROM users u
WHERE u.login = '1000000005' AND u.role = 'student'
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM student_profiles WHERE student_code = 'DEMO-EST-005');

-- Asigna al docente de pruebas a los grados Sexto a Undécimo.
INSERT INTO class_teachers (class_id, teacher_id)
SELECT c.id, tp.user_id
FROM classes c
JOIN class_groups g ON g.id = c.class_group_id
JOIN academic_years y ON y.id = g.academic_year_id
JOIN teacher_profiles tp ON tp.staff_code = 'DEMO-DOC-003'
WHERE y.name = '2026' AND y.is_active = TRUE
  AND g.grade_level IN ('Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo')
  AND g.group_name IN ('A', 'B')
  AND g.is_active = TRUE
  AND c.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM class_teachers existing
    WHERE existing.class_id = c.id AND existing.teacher_id = tp.user_id
  );

-- Matricula una estudiante en cada grupo para comprobar el aislamiento entre Sexto A y B.
INSERT INTO enrollments (class_group_id, student_id, status)
SELECT g.id, sp.user_id, 'active'
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id
JOIN student_profiles sp ON sp.student_code = 'DEMO-EST-004'
WHERE y.name = '2026' AND y.is_active = TRUE
  AND g.grade_level = 'Sexto' AND g.group_name = 'A' AND g.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM enrollments existing
    WHERE existing.class_group_id = g.id AND existing.student_id = sp.user_id
  );

INSERT INTO enrollments (class_group_id, student_id, status)
SELECT g.id, sp.user_id, 'active'
FROM class_groups g
JOIN academic_years y ON y.id = g.academic_year_id
JOIN student_profiles sp ON sp.student_code = 'DEMO-EST-005'
WHERE y.name = '2026' AND y.is_active = TRUE
  AND g.grade_level = 'Sexto' AND g.group_name = 'B' AND g.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM enrollments existing
    WHERE existing.class_group_id = g.id AND existing.student_id = sp.user_id
  );

COMMIT;

SELECT u.login AS documento, u.role AS rol,
       CONCAT(u.first_name, ' ', u.last_name) AS nombre,
       GROUP_CONCAT(DISTINCT g.display_name ORDER BY g.display_name SEPARATOR ', ') AS grupos
FROM users u
JOIN teacher_profiles tp ON tp.user_id = u.id
LEFT JOIN class_teachers ct ON ct.teacher_id = tp.user_id
LEFT JOIN classes c ON c.id = ct.class_id
LEFT JOIN class_groups g ON g.id = c.class_group_id
WHERE u.login = '1000000003'
GROUP BY u.id, u.login, u.role, u.first_name, u.last_name;

SELECT u.login AS documento, u.role AS rol,
       CONCAT(u.first_name, ' ', u.last_name) AS nombre,
       GROUP_CONCAT(DISTINCT g.display_name ORDER BY g.display_name SEPARATOR ', ') AS grupos
FROM users u
LEFT JOIN enrollments e ON e.student_id = u.id AND e.status = 'active'
LEFT JOIN class_groups g ON g.id = e.class_group_id
WHERE u.login IN ('1000000004', '1000000005')
GROUP BY u.id, u.login, u.role, u.first_name, u.last_name;
