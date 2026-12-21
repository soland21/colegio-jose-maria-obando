package co.edu.jmo.estudiante;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/** Consultas y entregas limitadas al usuario y los grupos autenticados. */
@RestController
@RequestMapping("/api/estudiante")
public class EstudianteController {
    private final JdbcTemplate jdbc;
    private final Path storageRoot;

    public EstudianteController(JdbcTemplate jdbc, @Value("${app.storage.path:./storage}") String storagePath) {
        this.jdbc = jdbc;
        this.storageRoot = Path.of(storagePath).toAbsolutePath().normalize();
    }

    public record Clase(long id, String grado, String grupo, String nombreGrupo, String asignatura,
                        String periodo, String nombreProfesor) {}
    public record Tarea(long id, long claseId, String titulo, String contenido, String asignatura,
                        String grado, String grupo, LocalDate fechaEntrega, String periodo,
                        String nombreArchivo, LocalDateTime fechaPublicacion, String nombreProfesor,
                        String estadoEntrega, LocalDateTime fechaEntregaAlumno, String nombreArchivoEntrega,
                        Double calificacion, String retroalimentacion) {}
    public record Anuncio(long id, String titulo, String mensaje, String grado, String grupo,
                          String nombreProfesor, LocalDateTime fecha) {}
    public record Entrega(long id, long tareaId, String titulo, String asignatura, String grado,
                          String grupo, LocalDateTime fechaEntrega, String estado, Double calificacion,
                          String retroalimentacion, String periodo, String nombreArchivo) {}

    private long studentId(Authentication auth) {
        if (!(auth instanceof JwtAuthenticationToken jwt) || !"STUDENT".equals(jwt.getToken().getClaimAsString("role"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Se requiere una cuenta de estudiante.");
        }
        List<Long> ids = jdbc.query("""
            SELECT sp.user_id FROM student_profiles sp JOIN users u ON u.id=sp.user_id
            WHERE u.login=? AND u.role='student' AND u.is_active=TRUE
            """, (rs, row) -> rs.getLong(1), auth.getName());
        if (ids.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "La cuenta no tiene perfil de estudiante.");
        return ids.get(0);
    }

    @GetMapping("/clases")
    public List<Clase> clases(Authentication auth) {
        long student = studentId(auth);
        return jdbc.query("""
            SELECT c.id,g.grade_level,g.group_name,g.display_name,s.name,p.name,
                   CONCAT(teacher.first_name,' ',teacher.last_name)
            FROM enrollments e JOIN class_groups g ON g.id=e.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN classes c ON c.class_group_id=g.id JOIN subjects s ON s.id=c.subject_id
            JOIN academic_periods p ON p.id=c.academic_period_id
            JOIN class_teachers ct ON ct.class_id=c.id
            JOIN teacher_profiles tp ON tp.user_id=ct.teacher_id
            JOIN users teacher ON teacher.id=tp.user_id
            WHERE e.student_id=? AND e.status='active' AND g.is_active=TRUE
              AND y.is_active=TRUE AND c.is_active=TRUE AND s.is_active=TRUE
            ORDER BY g.grade_level,g.group_name,s.name,p.starts_on
            """, (rs, row) -> new Clase(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
            rs.getString(5), rs.getString(6), rs.getString(7)), student);
    }

    @GetMapping("/tareas")
    public List<Tarea> tareas(Authentication auth) {
        long student = studentId(auth);
        return jdbc.query("""
            SELECT t.id,c.id,t.title,t.instructions,su.name,g.grade_level,g.group_name,t.due_at,p.name,
              COALESCE((SELECT a.original_filename FROM task_attachments a WHERE a.task_id=t.id ORDER BY a.id DESC LIMIT 1),''),
              t.published_at,CONCAT(teacher.first_name,' ',teacher.last_name),sub.status,sub.submitted_at,
              COALESCE((SELECT sa.original_filename FROM submission_versions sv
                JOIN submission_attachments sa ON sa.submission_version_id=sv.id
                WHERE sv.submission_id=sub.id ORDER BY sv.version_number DESC LIMIT 1),''),
              CASE WHEN gr.is_published=TRUE THEN gr.score ELSE NULL END,
              CASE WHEN gr.is_published=TRUE THEN COALESCE(gr.feedback,sub.teacher_feedback) ELSE NULL END
            FROM enrollments e JOIN class_groups g ON g.id=e.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN classes c ON c.class_group_id=g.id JOIN subjects su ON su.id=c.subject_id
            JOIN academic_periods p ON p.id=c.academic_period_id
            JOIN tasks t ON t.class_id=c.id JOIN users teacher ON teacher.id=t.created_by
            LEFT JOIN submissions sub ON sub.task_id=t.id AND sub.student_id=e.student_id AND sub.status<>'withdrawn'
            LEFT JOIN grades gr ON gr.task_id=t.id AND gr.student_id=e.student_id
            WHERE e.student_id=? AND e.status='active' AND g.is_active=TRUE AND y.is_active=TRUE
              AND c.is_active=TRUE AND su.is_active=TRUE AND t.status='published'
            ORDER BY t.due_at,t.published_at DESC
            """, (rs, row) -> new Tarea(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
            rs.getString(5), rs.getString(6), rs.getString(7), date(rs, 8), rs.getString(9), rs.getString(10),
            dateTime(rs, 11), rs.getString(12), rs.getString(13), dateTime(rs, 14), rs.getString(15),
            nullableDouble(rs, 16), rs.getString(17)), student);
    }

    @GetMapping("/entregas")
    public List<Entrega> entregas(Authentication auth) {
        long student = studentId(auth);
        return jdbc.query("""
            SELECT sub.id,t.id,t.title,su.name,g.grade_level,g.group_name,sub.submitted_at,
              CASE WHEN sub.status='reviewed' THEN 'Revisada' ELSE 'Pendiente de revisión' END,
              CASE WHEN gr.is_published=TRUE THEN gr.score ELSE NULL END,
              CASE WHEN gr.is_published=TRUE THEN COALESCE(gr.feedback,sub.teacher_feedback) ELSE sub.teacher_feedback END,
              p.name,COALESCE((SELECT sa.original_filename FROM submission_versions sv
                JOIN submission_attachments sa ON sa.submission_version_id=sv.id
                WHERE sv.submission_id=sub.id ORDER BY sv.version_number DESC LIMIT 1),'')
            FROM submissions sub JOIN tasks t ON t.id=sub.task_id
            JOIN classes c ON c.id=t.class_id JOIN class_groups g ON g.id=c.class_group_id
            JOIN academic_periods p ON p.id=c.academic_period_id JOIN subjects su ON su.id=c.subject_id
            LEFT JOIN grades gr ON gr.task_id=t.id AND gr.student_id=sub.student_id
            WHERE sub.student_id=? AND sub.status<>'withdrawn'
            ORDER BY sub.submitted_at DESC
            """, (rs, row) -> new Entrega(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
            rs.getString(5), rs.getString(6), dateTime(rs, 7), rs.getString(8), nullableDouble(rs, 9),
            rs.getString(10), rs.getString(11), rs.getString(12)), student);
    }

    @GetMapping("/anuncios")
    public List<Anuncio> anuncios(Authentication auth) {
        long student = studentId(auth);
        return jdbc.query("""
            SELECT DISTINCT a.id,a.title,a.message,g.grade_level,g.group_name,
              CONCAT(author.first_name,' ',author.last_name),COALESCE(a.published_at,a.created_at)
            FROM enrollments e JOIN class_groups g ON g.id=e.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN announcement_classes ac ON ac.class_group_id=g.id
            JOIN announcements a ON a.id=ac.announcement_id
            JOIN teacher_profiles tp ON tp.user_id=a.author_id
            JOIN users author ON author.id=tp.user_id
            WHERE e.student_id=? AND e.status='active' AND g.is_active=TRUE AND y.is_active=TRUE
              AND a.status='published'
            ORDER BY COALESCE(a.published_at,a.created_at) DESC
            """, (rs, row) -> new Anuncio(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
            rs.getString(5), rs.getString(6), dateTime(rs, 7)), student);
    }

    @PostMapping(value="/tareas/{id}/entregas", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public Entrega entregar(Authentication auth, @PathVariable long id,
                            @RequestPart(value="archivo", required=false) MultipartFile archivo,
                            @RequestPart(value="respuesta", required=false) String respuesta) {
        long student = studentId(auth);
        var tasks = jdbc.query("""
            SELECT t.id,t.allow_late_submissions,t.allow_resubmissions,t.due_at
            FROM tasks t JOIN classes c ON c.id=t.class_id JOIN class_groups g ON g.id=c.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN enrollments e ON e.class_group_id=g.id
            WHERE t.id=? AND t.status='published' AND c.is_active=TRUE AND g.is_active=TRUE
              AND y.is_active=TRUE AND e.student_id=? AND e.status='active'
            """, (rs, row) -> new Object[]{rs.getBoolean(2), rs.getBoolean(3), dateTime(rs, 4)}, id, student);
        if (tasks.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró una actividad asignada a tu grupo.");
        if ((archivo == null || archivo.isEmpty()) && (respuesta == null || respuesta.isBlank()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Adjunta un PDF o escribe tu respuesta.");
        validateFile(archivo);
        Object[] task = tasks.get(0);
        boolean allowLate = (boolean) task[0];
        boolean allowResubmissions = (boolean) task[1];
        LocalDateTime due = (LocalDateTime) task[2];
        if (!allowLate && due != null && due.isBefore(LocalDateTime.now()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La fecha de entrega ya venció.");

        var existing = jdbc.query("SELECT id FROM submissions WHERE task_id=? AND student_id=? AND status<>'withdrawn'",
            (rs, row) -> rs.getLong(1), id, student);
        long submissionId;
        int version;
        if (!existing.isEmpty()) {
            if (!allowResubmissions) throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya entregaste esta actividad.");
            submissionId = existing.get(0);
            version = jdbc.queryForObject("SELECT COALESCE(MAX(version_number),0)+1 FROM submission_versions WHERE submission_id=?", Integer.class, submissionId);
            jdbc.update("UPDATE submissions SET answer_text=?,teacher_feedback=NULL,reviewed_by=NULL,reviewed_at=NULL,status='submitted',submitted_at=CURRENT_TIMESTAMP(3) WHERE id=?",
                respuesta, submissionId);
            jdbc.update("UPDATE grades SET is_published=FALSE,published_at=NULL WHERE task_id=? AND student_id=?", id, student);
        } else {
            jdbc.update("INSERT INTO submissions(task_id,student_id,answer_text,status,submitted_at) VALUES(?,?,?,'submitted',CURRENT_TIMESTAMP(3))",
                id, student, respuesta);
            submissionId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
            version = 1;
        }
        jdbc.update("INSERT INTO submission_versions(submission_id,version_number,answer_text) VALUES(?,?,?)",
            submissionId, version, respuesta);
        long versionId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
        if (archivo != null && !archivo.isEmpty()) saveAttachment(versionId, archivo);
        return entregas(auth).stream().filter(delivery -> delivery.id() == submissionId).findFirst().orElseThrow();
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) return;
        String filename = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        boolean hasPdfSignature;
        try (InputStream input = file.getInputStream()) {
            byte[] signature = input.readNBytes(5);
            hasPdfSignature = signature.length == 5 && signature[0] == '%'
                && signature[1] == 'P' && signature[2] == 'D' && signature[3] == 'F' && signature[4] == '-';
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No se pudo leer el archivo adjunto.", ex);
        }
        if (file.getSize() > 10 * 1024 * 1024 ||
            !filename.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf") || !hasPdfSignature)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El adjunto debe ser un PDF de máximo 10 MB.");
    }

    private void saveAttachment(long versionId, MultipartFile file) {
        String original = safeFilename(file.getOriginalFilename());
        String key = "submission-" + UUID.randomUUID() + ".pdf";
        try {
            byte[] bytes = file.getBytes();
            Files.createDirectories(storageRoot);
            Files.write(storageRoot.resolve(key).normalize(), bytes);
            String checksum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            jdbc.update("""
                INSERT INTO submission_attachments(submission_version_id,storage_key,original_filename,mime_type,file_size_bytes,checksum_sha256)
                VALUES(?,?,?,?,?,?)
                """, versionId, key, original, MediaType.APPLICATION_PDF_VALUE, bytes.length, checksum);
        } catch (IOException | java.security.NoSuchAlgorithmException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo guardar el archivo de entrega.", ex);
        }
    }

    @GetMapping("/tareas/{id}/archivo")
    public ResponseEntity<byte[]> archivoTarea(Authentication auth, @PathVariable long id) {
        long student = studentId(auth);
        return download("""
            SELECT a.storage_key,a.original_filename,a.mime_type FROM task_attachments a
            JOIN tasks t ON t.id=a.task_id JOIN classes c ON c.id=t.class_id
            JOIN class_groups g ON g.id=c.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN enrollments e ON e.class_group_id=g.id
            WHERE t.id=? AND e.student_id=? AND e.status='active'
              AND g.is_active=TRUE AND y.is_active=TRUE AND c.is_active=TRUE AND t.status='published'
            ORDER BY a.id DESC LIMIT 1
            """, id, student);
    }

    @GetMapping("/entregas/{id}/archivo")
    public ResponseEntity<byte[]> archivoEntrega(Authentication auth, @PathVariable long id) {
        long student = studentId(auth);
        return download("""
            SELECT a.storage_key,a.original_filename,a.mime_type FROM submission_attachments a
            JOIN submission_versions v ON v.id=a.submission_version_id
            JOIN submissions s ON s.id=v.submission_id
            WHERE s.id=? AND s.student_id=? ORDER BY v.version_number DESC LIMIT 1
            """, id, student);
    }

    private ResponseEntity<byte[]> download(String sql, Object... args) {
        var files = jdbc.query(sql, (rs, row) -> new Object[]{rs.getString(1), rs.getString(2), rs.getString(3)}, args);
        if (files.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el archivo.");
        Object[] file = files.get(0);
        try {
            Path path = storageRoot.resolve((String) file[0]).normalize();
            if (!path.startsWith(storageRoot)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el archivo.");
            return ResponseEntity.ok().contentType(MediaType.parseMediaType((String) file[2]))
                .header("Content-Disposition", ContentDisposition.inline()
                    .filename(safeFilename((String) file[1]), StandardCharsets.UTF_8).build().toString())
                .body(Files.readAllBytes(path));
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "El archivo no está disponible.", ex);
        }
    }

    private static String safeFilename(String filename) {
        if (filename == null || filename.isBlank()) return "entrega.pdf";
        String normalized = filename.replace('\\', '/');
        String basename = normalized.substring(normalized.lastIndexOf('/') + 1)
            .replaceAll("[\\r\\n\\p{Cntrl}]", "").trim();
        if (basename.isBlank()) return "entrega.pdf";
        return basename.length() > 255 ? basename.substring(basename.length() - 255) : basename;
    }

    private static LocalDate date(ResultSet rs, int column) throws SQLException {
        var value = rs.getTimestamp(column);
        return value == null ? null : value.toLocalDateTime().toLocalDate();
    }
    private static LocalDateTime dateTime(ResultSet rs, int column) throws SQLException {
        var value = rs.getTimestamp(column);
        return value == null ? null : value.toLocalDateTime();
    }
    private static Double nullableDouble(ResultSet rs, int column) throws SQLException {
        var value = rs.getBigDecimal(column);
        return value == null ? null : value.doubleValue();
    }
}
