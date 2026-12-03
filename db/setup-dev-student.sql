-- Cuenta de demostración para desarrollo. Ejecutar una sola vez en MySQL Workbench.
-- Documento: 1000000001 | Contraseña: Estudiante2026!
-- El hash se generó con BCrypt (el mismo algoritmo del backend).
USE colegio_jose_maria_obando;

START TRANSACTION;

INSERT INTO users (login, password_hash, role, first_name, last_name, is_active)
VALUES (
  '1000000001',
  '$2a$10$Y6UwhuwFk476zXjeH8kOreT1BGl6stVfCHE.NhsuhH2vEJurooKHK',
  'student',
  'Estudiante',
  'Demostración',
  TRUE
)
ON DUPLICATE KEY UPDATE
  password_hash = VALUES(password_hash),
  role = 'student',
  first_name = 'Estudiante',
  last_name = 'Demostración',
  is_active = TRUE;

SET @student_user_id = (SELECT id FROM users WHERE login = '1000000001');
INSERT INTO student_profiles (user_id, student_code)
VALUES (@student_user_id, 'DEMO-EST-001')
ON DUPLICATE KEY UPDATE student_code = VALUES(student_code);

-- Inscribe la cuenta de demostración en el primer grupo activo del año vigente,
-- si la institución ya configuró alguno.
SET @active_group_id = (
  SELECT g.id
  FROM class_groups g
  JOIN academic_years y ON y.id = g.academic_year_id
  WHERE g.is_active = TRUE AND y.is_active = TRUE
  ORDER BY g.id
  LIMIT 1
);

INSERT INTO enrollments (class_group_id, student_id, status)
SELECT @active_group_id, @student_user_id, 'active'
WHERE @active_group_id IS NOT NULL
ON DUPLICATE KEY UPDATE status = 'active';

COMMIT;

SELECT u.login AS documento, u.first_name, u.last_name, u.role,
       g.display_name AS grupo
FROM users u
LEFT JOIN enrollments e ON e.student_id = u.id AND e.status = 'active'
LEFT JOIN class_groups g ON g.id = e.class_group_id
WHERE u.login = '1000000001';
