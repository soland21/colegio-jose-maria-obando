# Cambios realizados y pendientes para publicar

Este documento registra el estado revisado del proyecto frente al PDF de requisitos de la plataforma del Colegio José María Obando. La configuración añadida permite construir y ejecutar una primera instalación en un servidor con Docker Compose. No significa que el servicio ya esté publicado en Internet: todavía hace falta un servidor, dominio y configuración institucional real.

## Cambios realizados

- Añadí `Dockerfile` para compilar Angular y servir los archivos finales con Nginx.
- Añadí `backend/Dockerfile` para empaquetar Spring Boot en una imagen Java de ejecución.
- Añadí `deploy/nginx.conf`: sirve la aplicación, redirige rutas de Angular al `index.html` y pasa `/api` al backend.
- Añadí `compose.yaml` con frontend, backend y MySQL; incluye persistencia de base de datos y archivos, y espera a que MySQL esté listo.
- Añadí `.env.production.example` como plantilla de configuración. Las claves reales no se guardan en Git.
- La API web usa el backend local al ejecutar `ng serve` y una ruta `/api` del mismo dominio en el despliegue.
- CORS del backend se puede configurar con `APP_CORS_ALLOWED_ORIGINS` si en el futuro frontend y API usan dominios distintos.
- Para pruebas en red local, agregar a `APP_CORS_ALLOWED_ORIGINS` el origen exacto usado por el navegador, incluida la IP y el puerto (por ejemplo `http://192.168.1.26:8080`).

## Publicación inicial con Docker

1. Instalar Docker Engine con Docker Compose en el servidor.
2. Copiar el proyecto al servidor y crear `.env` a partir de `.env.production.example`.
3. Reemplazar todas las claves de ejemplo. Generar el JWT con `openssl rand -base64 32`.
4. Ejecutar `docker compose up -d --build` desde la raíz del proyecto.
5. Revisar `docker compose ps` y `docker compose logs -f backend`.
6. La web queda en el puerto indicado por `WEB_PORT` (8080 por defecto). Configurar el dominio y HTTPS en el servidor o en un proxy frontal antes de dar acceso público.

MySQL carga `db/schema.sql` automáticamente solo al inicializar el volumen vacío por primera vez. En bases existentes, no borrar el volumen ni volver a cargar el esquema sin una copia de seguridad y un plan de migración. Ejecutar las migraciones pendientes de forma controlada antes de la puesta en marcha.

## Pendientes para que el MVP cumpla el documento

### Decisiones del colegio

- Confirmar grados, grupos, materias, periodos, cuentas y asignaciones reales de estudiantes y profesores.
- Aprobar la escala de notas, fórmula de promedios y política de entregas tardías o reemplazos.
- Definir formatos y límites de archivos, audiencia de anuncios, política de recuperación de contraseña y quién puede corregir notas publicadas.
- Entregar el logo oficial. No sustituirlo por un escudo inventado.

### Funciones y datos

- Revisar el portal de estudiante: actualmente hay pantallas y servicios que conservan tareas, entregas o anuncios en `localStorage`; esos datos pertenecen a ese navegador y no se sincronizan con otros usuarios. Conectar esos flujos a la API antes del uso real.
- Completar o verificar pantallas y rutas para anuncios y tareas del estudiante, y confirmar que las operaciones de edición/retiro y borradores exigidas estén completas.
- Implementar el proceso institucional de alta/desactivación de usuarios y recuperación segura de contraseñas.
- Confirmar notificaciones, historial de cambios y calendario de eventos de acuerdo con las historias P1/P2 del PDF.
- Cargar datos reales mediante un proceso administrativo revisado. Los SQL de demostración son solo para desarrollo y no deben ejecutarse en producción.

### Operación y seguridad

- Contratar/seleccionar servidor, dominio y DNS; habilitar HTTPS y renovación automática de certificados.
- Configurar secretos reales como variables protegidas del servidor; no usar las contraseñas de demostración.
- Definir backups periódicos de MySQL y `uploads`, retención y prueba de restauración.
- Establecer actualizaciones, monitoreo, límites de almacenamiento y responsables de operación.
- Revisar almacenamiento de JWT en el navegador: actualmente usa `localStorage`; para producción escolar conviene evaluar cookies seguras `HttpOnly` y protección CSRF.
- Completar validación de seguridad, permisos por rol/clase, privacidad, accesibilidad y pruebas de los flujos principales antes del piloto.

## Estado

La configuración de despliegue está preparada en el repositorio, pero no se ha desplegado en un servidor ni se han validado servicios, credenciales o dominio reales. El proyecto ya contiene frontend Angular, backend Spring Boot, esquema MySQL y módulos parciales de autenticación, clases, tareas, entregas, notas, anuncios y calendario. Los puntos anteriores deben cerrarse antes de considerar el MVP listo para el colegio.
