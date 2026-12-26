# Base de datos del Colegio José María Obando

`schema.sql` crea el esquema inicial para MySQL 8.0. Está pensado para el MVP descrito en los requisitos: clases por grupo, materia y periodo; tareas y archivos; entregas con historial de versiones; notas e historial de cambios; anuncios, eventos y notificaciones.

## Crear la base

Con MySQL instalado y el servicio activo, ejecutar desde la raíz del proyecto:

```sh
mysql -u root -p < db/schema.sql
```

El script crea `colegio_jose_maria_obando` si todavía no existe. No crea cuentas de ejemplo ni contraseñas predeterminadas.

Para habilitar una cuenta de demostración de estudiante en desarrollo, ejecuta `db/setup-dev-student.sql` después de crear la base. Usa el documento `1000000001` y la contraseña `Estudiante2026!`. El script la inscribe en el primer grupo activo del año vigente si ya existe; de lo contrario podrá iniciar sesión, pero todavía no tendrá grado asignado. Esta cuenta es solo para desarrollo y conviene cambiar o eliminar sus credenciales antes de publicar el sistema.

Para cargar un flujo de prueba de profesor a estudiante, ejecuta `db/seed-test-data.sql` después de `schema.sql` y de las migraciones necesarias si la base ya existía. El seed agrega grupos A/B desde Sexto hasta Undécimo, asigna Matemáticas en los cuatro periodos y matricula estudiantes de ejemplo sólo en Sexto A/B. Incluye tres tareas, una entrega ya calificada y otra pendiente. Cuentas originales: profesor `1000000000` / `Docente2026!`; estudiante de Sexto A `1000000001` / `Estudiante2026!`; estudiante de Sexto B `1000000002` / `Estudiante2026!`.

Para crear cuentas adicionales de prueba, ejecuta `db/setup-additional-test-accounts.sql` después de `db/seed-test-data.sql`. El docente `1000000003` (`Docente2026!`) queda asignado a grupos A/B de Sexto a Undécimo; `1000000004` (`Estudiante2026!`) queda matriculada en Sexto A y `1000000005` (`Estudiante2026!`) en Sexto B. Usa estas cuentas sólo en desarrollo local; el script es idempotente y no restablece contraseñas existentes. Para una base que ya tenía el nombre de materia corrupto, ejecuta una vez `db/migrations/V003__merge_duplicate_math_subject.sql`. El archivo `Manual_Pruebas_Proyecto_Colegio.docx`, en la raíz, contiene la guía detallada.

## Relaciones principales

- `users` contiene las credenciales y el rol. `teacher_profiles` y `student_profiles` guardan los datos específicos de cada perfil.
- `academic_years`, `academic_periods`, `class_groups`, `subjects` y `classes` describen la oferta académica.
- `class_teachers` asigna profesores a clases; `enrollments` asigna estudiantes a grupos.
- `tasks` pertenece a una clase y a su profesor creador. `task_attachments` guarda los metadatos de archivos.
- `submissions` limita a una entrega vigente por estudiante y tarea. `submission_versions` y `submission_attachments` conservan reemplazos.
- `submissions.teacher_feedback`, `reviewed_by` y `reviewed_at` guardan la retroalimentación docente independiente de una nota y el estado de revisión.
- `grades` guarda una nota por tarea y estudiante; `grade_change_history` permite auditar correcciones.
- `announcements` puede dirigirse a todo el colegio o a grupos seleccionados. `calendar_events` guarda las fechas de eventos y cambios de horario.
- `notifications` almacena novedades por usuario. `audit_logs` ofrece un registro adicional de cambios relevantes.

## Consideraciones de implementación

- Los archivos no se almacenan como BLOB en MySQL. Guarda el binario en almacenamiento privado y el identificador seguro, nombre original, tipo y tamaño en las tablas de adjuntos.
- Las consultas y escrituras del backend deben verificar el rol, que el docente esté asignado a la clase y que el estudiante pertenezca al grupo. El esquema no reemplaza esa autorización.
- Guarda en `password_hash` únicamente hashes producidos por el backend con un algoritmo seguro; nunca contraseñas en texto plano.
- El esquema deja `max_score` y `score` como valores relativos. Antes de habilitar notas, el colegio debe acordar escala, fórmula de promedio y reglas para entregas tardías y reemplazos.
- Para anunciar a grupos seleccionados, crea filas en `announcement_classes`; para alcance escolar, usa `audience = 'school'`. La lógica de publicación debe comprobar que el profesor esté autorizado para esa audiencia.
- La creación de usuarios, la asignación de grupos y la recuperación de contraseñas siguen pendientes de definición institucional.

Para una base existente creada antes de añadir el flujo de revisión del profesor, ejecutar una sola vez `db/migrations/V002__teacher_submission_review.sql`. Las bases nuevas pueden crearse directamente desde `schema.sql`.

Para una base existente, ejecutar una sola vez `db/migrations/V004__password_reset_tokens.sql` para crear la tabla de tokens de recuperación. Las bases nuevas incluyen la tabla en `schema.sql`. Esta tabla solo aporta almacenamiento; todavía falta implementar el flujo backend/frontend para emitir, validar, caducar y consumir tokens.
