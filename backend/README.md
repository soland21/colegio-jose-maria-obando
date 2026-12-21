# Backend del sistema académico

API Spring Boot para autenticación y gestión de los módulos de profesor y estudiante. El login autentica el documento (`users.login`) y contraseña contra MySQL y emite un JWT HS256 válido durante una hora. Las contraseñas se comparan con BCrypt y las cuentas inactivas no pueden ingresar.

## Requisitos y ejecución

Se requiere Java 17+, Maven 3.6.3+ y MySQL 8. Primero crea la base ejecutando `../db/schema.sql`. Copia `.env.local.example` como `.env.local`, completa `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` y `JWT_SECRET` (Base64 que decodifique a 32 bytes o más). Spring Boot carga automáticamente ese archivo cuando ejecutas el comando desde `backend/`:

```sh
mvn spring-boot:run
```

Genera un secreto local con `openssl rand -base64 32`. No subas `.env.local` al repositorio. Crea las cuentas mediante un proceso administrativo que aplique BCrypt y guarde el hash en `users.password_hash`; este MVP no incluye registro ni contraseñas predeterminadas.

## API del profesor

Todas las rutas `/api/profesor/**` requieren el JWT de una cuenta con rol `TEACHER` y un registro en `teacher_profiles`. La identidad docente se toma del token, y las operaciones se limitan a las clases asignadas en `class_teachers` del año activo.

- `GET /api/profesor/dashboard`, `GET /api/profesor/clases?grado=...` y `GET /api/profesor/estudiantes?grado=...` devuelven resumen, asignaciones y estudiantes activos matriculados en los grupos que dicta el profesor.
- `GET /api/profesor/tareas?claseId=...`, `POST /api/profesor/tareas`, `PUT /api/profesor/tareas/{id}`, `DELETE /api/profesor/tareas/{id}` gestionan actividades publicadas. Las solicitudes de creación/edición son multipart con `datos` (JSON) y un `archivo` PDF opcional (máximo 10 MB).
- `GET /api/profesor/entregas?tareaId=...` lista entregas; `GET /api/profesor/entregas/{id}/archivo` descarga el PDF; `PUT /api/profesor/entregas/{id}/calificacion` guarda nota de 1 a 5 y retroalimentación.
- `PUT /api/profesor/entregas/{id}/revision` marca una entrega como revisada; `PUT /api/profesor/entregas/{id}/retroalimentacion` guarda comentarios sin exigir una nota.
- `GET /api/profesor/anuncios`, `POST /api/profesor/anuncios` y `GET /api/profesor/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` gestionan anuncios por grupo y consultan fechas de tareas/anuncios.

Los adjuntos se guardan fuera de MySQL en `./storage` por defecto. Se puede cambiar la ruta con `APP_STORAGE_PATH` mediante la propiedad `app.storage.path` del entorno de Spring. En una base ya creada, ejecuta una sola vez `../db/migrations/V002__teacher_submission_review.sql`. El esquema requiere que los cursos, periodos, profesores, asignaciones y matrículas estén cargados en las tablas relacionadas antes de usar estas rutas.

## API del estudiante

Todas las rutas `/api/estudiante/**` requieren el JWT de una cuenta con rol `STUDENT` y un perfil en `student_profiles`. `GET /api/estudiante/clases`, `/tareas`, `/entregas` y `/anuncios` solo devuelven información de grupos con matrícula activa del estudiante. `POST /api/estudiante/tareas/{id}/entregas` acepta un PDF y/o una respuesta escrita, valida pertenencia al grupo, vencimiento y política de reentregas. `GET /api/estudiante/tareas/{id}/archivo` y `/entregas/{id}/archivo` entregan adjuntos autorizados. Las notas solo se muestran si el profesor las publicó.

## Pruebas

Desde `backend/`, `mvn test` ejecuta pruebas de integración HTTP con H2 en memoria; valida credenciales correctas, contraseña incorrecta y cuenta inactiva sin modificar MySQL ni requerir una cuenta real.

## Contrato de login

`POST http://localhost:8081/api/auth/login` (o el puerto definido en `PORT`)

```json
{"documento":"1234567890","password":"..."}
```

Respuesta exitosa: `accessToken`, `tokenType`, `expiresIn` y `usuario` (`id`, `documento`, `nombre`, `rol`, `grado`). Los roles son `profesor`/`estudiante`; `grado` es el grado del grupo activo en el año académico activo y puede ser `null`. Credenciales incorrectas o cuenta inactiva devuelven 401 con un mensaje genérico.
