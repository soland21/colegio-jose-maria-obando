package co.edu.jmo.profesor;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/** Endpoints de trabajo docente. La identidad siempre se obtiene del JWT. */
@RestController
@RequestMapping("/api/profesor")
public class ProfesorController {
    private final JdbcTemplate jdbc;
    private final Path storageRoot;

    public ProfesorController(JdbcTemplate jdbc, @Value("${app.storage.path:./storage}") String storagePath) {
        this.jdbc = jdbc;
        this.storageRoot = Path.of(storagePath).toAbsolutePath().normalize();
    }

    public record Clase(long id, String grado, String grupo, String nombreGrupo, String asignatura, String periodo,
                       long estudiantes, long tareasPublicadas, Double promedio) {}
    public record Estudiante(long id, String nombre, String documento, String grado, String grupo) {}
    public record Tarea(long id, long claseId, String titulo, String contenido, String asignatura, String grado,
                        String grupo, LocalDate fechaEntrega, String periodo, String nombreArchivo,
                        LocalDateTime fechaPublicacion, long entregas) {}
    public record TareaRequest(long claseId, String titulo, String contenido, LocalDate fechaEntrega,
                               String periodo, boolean permitirEntregasTardias, boolean permitirReentregas) {}
    public record Entrega(long id, long tareaId, String titulo, String asignatura, String grado,
                          String nombreEstudiante, String documentoEstudiante, String nombreArchivo,
                          LocalDateTime fechaEntrega, String estado, Double calificacion,
                          String retroalimentacion, String periodo, Integer numeroNota) {}
    public record CalificarRequest(double calificacion, String retroalimentacion) {}
    public record RetroalimentacionRequest(String retroalimentacion) {}
    public record Anuncio(long id, String titulo, String mensaje, String grado, String asignatura,
                          LocalDateTime fecha) {}
    public record AnuncioRequest(long claseId, String titulo, String mensaje) {}
    public record Evento(long id, String titulo, String descripcion, LocalDate fecha,
                         String tipo, String grado, String asignatura) {}

    private long teacherId(Authentication auth) {
        if (!(auth instanceof JwtAuthenticationToken jwt) || !"TEACHER".equals(jwt.getToken().getClaimAsString("role")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Se requiere una cuenta de profesor.");
        List<Long> ids = jdbc.query("SELECT tp.user_id FROM teacher_profiles tp JOIN users u ON u.id=tp.user_id WHERE u.login=? AND u.is_active=TRUE",
            (rs, n) -> rs.getLong(1), auth.getName());
        if (ids.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"La cuenta no tiene perfil docente.");
        return ids.get(0);
    }

    private void requireClass(long teacher, long classId) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM classes c JOIN class_teachers ct ON ct.class_id=c.id WHERE ct.teacher_id=? AND c.id=? AND c.is_active=TRUE", Integer.class, teacher, classId);
        if (count == null || count == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No tienes asignada esta clase.");
    }

    @GetMapping("/clases")
    public List<Clase> clases(Authentication auth, @RequestParam(required=false) String grado,
                              @RequestParam(required=false) String grupo) {
        long teacher = teacherId(auth);
        return jdbc.query("""
            SELECT c.id,g.grade_level,g.group_name,g.display_name,s.name,p.name,
              (SELECT COUNT(*) FROM enrollments e WHERE e.class_group_id=g.id AND e.status='active') estudiantes,
              (SELECT COUNT(*) FROM tasks t WHERE t.class_id=c.id AND t.status='published') tareas,
              (SELECT AVG(gr.score/gr.max_score*5) FROM grades gr JOIN tasks t ON t.id=gr.task_id WHERE t.class_id=c.id AND gr.is_published=TRUE) promedio
            FROM classes c JOIN class_teachers ct ON ct.class_id=c.id
            JOIN class_groups g ON g.id=c.class_group_id JOIN subjects s ON s.id=c.subject_id
            JOIN academic_periods p ON p.id=c.academic_period_id JOIN academic_years y ON y.id=p.academic_year_id
            WHERE ct.teacher_id=? AND c.is_active=TRUE AND g.is_active=TRUE AND y.is_active=TRUE
              AND (? IS NULL OR LOWER(g.grade_level)=LOWER(?))
              AND (? IS NULL OR UPPER(g.group_name)=UPPER(?))
            ORDER BY g.grade_level,g.group_name,s.name
            """, (rs,n)->new Clase(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6),rs.getLong(7),rs.getLong(8),nullableDouble(rs,9)), teacher, grado, grado, grupo, grupo);
    }

    @GetMapping("/dashboard")
    public Map<String,Object> dashboard(Authentication auth) {
        long teacher=teacherId(auth);
        return Map.of("clases", scalar("SELECT COUNT(*) FROM classes c JOIN class_teachers ct ON ct.class_id=c.id JOIN class_groups g ON g.id=c.class_group_id JOIN academic_years y ON y.id=g.academic_year_id WHERE ct.teacher_id=? AND c.is_active=TRUE AND g.is_active=TRUE AND y.is_active=TRUE",teacher),
          "estudiantes", scalar("SELECT COUNT(DISTINCT e.student_id) FROM enrollments e JOIN class_groups g ON g.id=e.class_group_id JOIN classes c ON c.class_group_id=g.id JOIN class_teachers ct ON ct.class_id=c.id JOIN academic_years y ON y.id=g.academic_year_id WHERE ct.teacher_id=? AND e.status='active' AND y.is_active=TRUE",teacher),
          "tareasPublicadas", scalar("SELECT COUNT(*) FROM tasks WHERE created_by=? AND status='published'",teacher),
          "entregasPendientes", scalar("SELECT COUNT(*) FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE t.created_by=? AND s.status='submitted'",teacher));
    }

    @GetMapping("/estudiantes")
    public List<Estudiante> estudiantes(Authentication auth,@RequestParam String grado,
                                        @RequestParam(required=false) String grupo) {
        long teacher=teacherId(auth);
        return jdbc.query("""
            SELECT DISTINCT u.id,u.first_name,u.last_name,u.login,g.grade_level,g.display_name
            FROM enrollments e JOIN student_profiles sp ON sp.user_id=e.student_id
            JOIN users u ON u.id=sp.user_id JOIN class_groups g ON g.id=e.class_group_id
            JOIN academic_years y ON y.id=g.academic_year_id
            JOIN classes c ON c.class_group_id=g.id JOIN class_teachers ct ON ct.class_id=c.id
            WHERE ct.teacher_id=? AND e.status='active' AND g.is_active=TRUE AND y.is_active=TRUE
              AND LOWER(g.grade_level)=LOWER(?) AND (? IS NULL OR UPPER(g.group_name)=UPPER(?))
            ORDER BY u.last_name,u.first_name
            """,(rs,n)->new Estudiante(rs.getLong(1),rs.getString(2)+" "+rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6)),teacher,grado,grupo,grupo);
    }

    @GetMapping("/tareas")
    public List<Tarea> tareas(Authentication auth, @RequestParam(required=false) Long claseId) {
        long teacher=teacherId(auth);
        return jdbc.query("""
          SELECT t.id,c.id,t.title,t.instructions,s.name,g.grade_level,g.group_name,t.due_at,
            p.name,COALESCE((SELECT original_filename FROM task_attachments a WHERE a.task_id=t.id ORDER BY a.id DESC LIMIT 1),''),
            t.published_at,(SELECT COUNT(*) FROM submissions sub WHERE sub.task_id=t.id)
          FROM tasks t JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id
          JOIN subjects s ON s.id=c.subject_id JOIN class_groups g ON g.id=c.class_group_id
          JOIN academic_periods p ON p.id=c.academic_period_id
          WHERE ct.teacher_id=? AND (? IS NULL OR c.id=?) ORDER BY t.created_at DESC
          """,(rs,n)->new Tarea(rs.getLong(1),rs.getLong(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6),rs.getString(7),date(rs,8),rs.getString(9),rs.getString(10),dateTime(rs,11),rs.getLong(12)),teacher,claseId,claseId);
    }

    @PostMapping("/tareas") @Transactional
    public Tarea crearTarea(Authentication auth,@RequestPart("datos") TareaRequest request,
                            @RequestPart(value="archivo",required=false) MultipartFile file) {
        long teacher=teacherId(auth); requireClass(teacher,request.claseId()); validateTask(request);
        jdbc.update("INSERT INTO tasks(class_id,created_by,title,instructions,status,published_at,due_at,allow_late_submissions,allow_resubmissions) VALUES(?,?,?,?,'published',CURRENT_TIMESTAMP(3),?,?,?)",
            request.claseId(),teacher,request.titulo().trim(),request.contenido().trim(),request.fechaEntrega(),request.permitirEntregasTardias(),request.permitirReentregas());
        long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        if(file!=null&&!file.isEmpty()) saveTaskFile(id,teacher,file);
        return tareas(auth,request.claseId()).stream().filter(t->t.id()==id).findFirst().orElseThrow();
    }

    @PutMapping("/tareas/{id}") @Transactional
    public Tarea actualizarTarea(Authentication auth,@PathVariable long id,@RequestPart("datos") TareaRequest request,
                                 @RequestPart(value="archivo",required=false) MultipartFile file) {
        long teacher=teacherId(auth); requireClass(teacher,request.claseId()); validateTask(request);
        int updated=jdbc.update("UPDATE tasks SET class_id=?,title=?,instructions=?,due_at=?,allow_late_submissions=?,allow_resubmissions=? WHERE id=? AND created_by=? AND status<>'withdrawn'",
            request.claseId(),request.titulo().trim(),request.contenido().trim(),request.fechaEntrega(),request.permitirEntregasTardias(),request.permitirReentregas(),id,teacher);
        if(updated==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró la tarea.");
        if(file!=null&&!file.isEmpty()) saveTaskFile(id,teacher,file);
        return tareas(auth,request.claseId()).stream().filter(t->t.id()==id).findFirst().orElseThrow();
    }

    @DeleteMapping("/tareas/{id}")
    public ResponseEntity<Void> retirarTarea(Authentication auth,@PathVariable long id) {
        int count=jdbc.update("UPDATE tasks SET status='withdrawn' WHERE id=? AND created_by=?",id,teacherId(auth));
        if(count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró la tarea.");
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/tareas/{id}/archivo")
    public ResponseEntity<byte[]> archivoTarea(Authentication auth,@PathVariable long id) {
        long teacher=teacherId(auth);
        return download("SELECT a.storage_key,a.original_filename,a.mime_type FROM task_attachments a JOIN tasks t ON t.id=a.task_id JOIN class_teachers ct ON ct.class_id=t.class_id WHERE t.id=? AND ct.teacher_id=? ORDER BY a.id DESC LIMIT 1",id,teacher);
    }

    @GetMapping("/entregas")
    public List<Entrega> entregas(Authentication auth,@RequestParam(required=false) Long tareaId) {
        long teacher=teacherId(auth);
        return jdbc.query("""
          SELECT s.id,t.id,t.title,su.name, g.grade_level,u.first_name,u.last_name,u.login,
            COALESCE(sa.original_filename,''),s.submitted_at,s.status,gr.score,COALESCE(gr.feedback,s.teacher_feedback),p.name,
            gr.grade_number
          FROM submissions s JOIN tasks t ON t.id=s.task_id JOIN classes c ON c.id=t.class_id
          JOIN class_teachers ct ON ct.class_id=c.id JOIN subjects su ON su.id=c.subject_id
          JOIN class_groups g ON g.id=c.class_group_id JOIN academic_periods p ON p.id=c.academic_period_id
          JOIN users u ON u.id=s.student_id LEFT JOIN (
            SELECT grade.*,ROW_NUMBER() OVER (PARTITION BY grade.student_id,cls.class_group_id,cls.subject_id,cls.academic_period_id ORDER BY grade.created_at,grade.id) grade_number
            FROM grades grade JOIN tasks graded_task ON graded_task.id=grade.task_id
            JOIN classes cls ON cls.id=graded_task.class_id
          ) gr ON gr.submission_id=s.id
          LEFT JOIN submission_versions sv ON sv.id=(SELECT MAX(v.id) FROM submission_versions v WHERE v.submission_id=s.id)
          LEFT JOIN submission_attachments sa ON sa.submission_version_id=sv.id
          WHERE ct.teacher_id=? AND s.status<>'withdrawn' AND (? IS NULL OR t.id=?) ORDER BY s.submitted_at DESC
          """,(rs,n)->new Entrega(rs.getLong(1),rs.getLong(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6)+" "+rs.getString(7),rs.getString(8),rs.getString(9),dateTime(rs,10),"reviewed".equals(rs.getString(11))?"Revisada":"Pendiente de revisión",nullableDouble(rs,12),rs.getString(13),rs.getString(14),nullableInteger(rs,15)),teacher,tareaId,tareaId);
    }

    @GetMapping("/entregas/{id}/archivo")
    public ResponseEntity<byte[]> archivoEntrega(Authentication auth,@PathVariable long id) {
        long teacher=teacherId(auth);
        return download("SELECT a.storage_key,a.original_filename,a.mime_type FROM submissions s JOIN tasks t ON t.id=s.task_id JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id JOIN submission_versions v ON v.submission_id=s.id JOIN submission_attachments a ON a.submission_version_id=v.id WHERE s.id=? AND ct.teacher_id=? ORDER BY v.version_number DESC LIMIT 1",id,teacher);
    }

    @PutMapping("/entregas/{id}/revision")
    public Map<String,Object> marcarRevisada(Authentication auth,@PathVariable long id) {
        long teacher=teacherId(auth);
        int updated=jdbc.update("UPDATE submissions s JOIN tasks t ON t.id=s.task_id JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id SET s.status='reviewed',s.reviewed_by=?,s.reviewed_at=CURRENT_TIMESTAMP(3) WHERE s.id=? AND ct.teacher_id=? AND s.status<>'withdrawn'",teacher,id,teacher);
        if(updated==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró la entrega.");
        return Map.of("entregaId",id,"estado","Revisada");
    }

    @PutMapping("/entregas/{id}/retroalimentacion")
    public Map<String,Object> retroalimentacion(Authentication auth,@PathVariable long id,@RequestBody RetroalimentacionRequest request) {
        long teacher=teacherId(auth);
        if(request.retroalimentacion()==null||request.retroalimentacion().isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escribe una retroalimentación antes de guardar.");
        int updated=jdbc.update("UPDATE submissions s JOIN tasks t ON t.id=s.task_id JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id SET s.teacher_feedback=? WHERE s.id=? AND ct.teacher_id=? AND s.status<>'withdrawn'",request.retroalimentacion().trim(),id,teacher);
        if(updated==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró la entrega.");
        return Map.of("entregaId",id,"retroalimentacion",request.retroalimentacion().trim());
    }

    @PutMapping("/entregas/{id}/calificacion") @Transactional
    public Map<String,Object> calificar(Authentication auth,@PathVariable long id,@RequestBody CalificarRequest request) {
        long teacher=teacherId(auth);
        if(!Double.isFinite(request.calificacion())||request.calificacion()<1||request.calificacion()>5)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"La calificación debe estar entre 1 y 5.");
        var rows=jdbc.query("SELECT s.task_id,s.student_id,s.id,t.class_id,c.academic_period_id,g.score,g.feedback FROM submissions s JOIN tasks t ON t.id=s.task_id JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id LEFT JOIN grades g ON g.task_id=s.task_id AND g.student_id=s.student_id WHERE s.id=? AND ct.teacher_id=?",(rs,n)->new Object[]{rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getLong(4),rs.getLong(5),rs.getObject(6),rs.getString(7)},id,teacher);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró la entrega.");
        Object[] row=rows.get(0); long task=(long)row[0], student=(long)row[1];
        Double oldScore=row[5]==null?null:((Number)row[5]).doubleValue(); String oldFeedback=(String)row[6];
        if(oldScore==null) {
            Integer graded=jdbc.queryForObject("SELECT COUNT(*) FROM grades WHERE student_id=? AND task_id IN (SELECT t.id FROM tasks t JOIN classes c ON c.id=t.class_id WHERE c.class_group_id=(SELECT class_group_id FROM classes WHERE id=?) AND c.subject_id=(SELECT subject_id FROM classes WHERE id=?) AND c.academic_period_id=(SELECT academic_period_id FROM classes WHERE id=?))",Integer.class,student,row[3],row[3],row[3]);
            if(graded!=null&&graded>=4) throw new ResponseStatusException(HttpStatus.CONFLICT,"El estudiante ya tiene cuatro calificaciones para la materia y periodo.");
        }
        jdbc.update("INSERT INTO grades(task_id,student_id,submission_id,graded_by,score,max_score,feedback,is_published,published_at) VALUES(?,?,?,?,?,5,?,TRUE,CURRENT_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE submission_id=VALUES(submission_id),graded_by=VALUES(graded_by),score=VALUES(score),max_score=VALUES(max_score),feedback=VALUES(feedback),is_published=TRUE,published_at=CURRENT_TIMESTAMP(3)",task,student,id,teacher,request.calificacion(),request.retroalimentacion());
        jdbc.update("UPDATE submissions SET status='reviewed',teacher_feedback=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP(3) WHERE id=?",request.retroalimentacion(),teacher,id);
        Long gradeId=jdbc.queryForObject("SELECT id FROM grades WHERE task_id=? AND student_id=?",Long.class,task,student);
        jdbc.update("INSERT INTO grade_change_history(grade_id,changed_by,old_score,new_score,old_feedback,new_feedback) VALUES(?,?,?,?,?,?)",gradeId,teacher,oldScore,request.calificacion(),oldFeedback,request.retroalimentacion());
        return Map.of("entregaId",id,"calificacion",request.calificacion(),"estado","Revisada");
    }

    @GetMapping("/anuncios")
    public List<Anuncio> anuncios(Authentication auth) {
        long teacher=teacherId(auth);
        return jdbc.query("SELECT a.id,a.title,a.message,g.grade_level,s.name,a.created_at FROM announcements a JOIN announcement_classes ac ON ac.announcement_id=a.id JOIN class_groups g ON g.id=ac.class_group_id JOIN classes c ON c.class_group_id=g.id JOIN class_teachers ct ON ct.class_id=c.id JOIN subjects s ON s.id=c.subject_id WHERE a.author_id=? AND a.status='published' AND ct.teacher_id=? GROUP BY a.id,g.id,s.id ORDER BY a.created_at DESC",(rs,n)->new Anuncio(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),dateTime(rs,6)),teacher,teacher);
    }

    @PostMapping("/anuncios") @Transactional
    public Anuncio crearAnuncio(Authentication auth,@RequestBody AnuncioRequest request) {
        long teacher=teacherId(auth); requireClass(teacher,request.claseId());
        if(request.titulo()==null||request.titulo().isBlank()||request.mensaje()==null||request.mensaje().isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Completa el título y el mensaje.");
        Long group=jdbc.queryForObject("SELECT class_group_id FROM classes WHERE id=?",Long.class,request.claseId());
        jdbc.update("INSERT INTO announcements(author_id,title,message,audience,status,published_at) VALUES(?,?,?,'selected_classes','published',CURRENT_TIMESTAMP(3))",teacher,request.titulo().trim(),request.mensaje().trim());
        long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        jdbc.update("INSERT INTO announcement_classes(announcement_id,class_group_id) VALUES(?,?)",id,group);
        return jdbc.queryForObject("SELECT a.id,a.title,a.message,g.grade_level,s.name,a.created_at FROM announcements a JOIN announcement_classes ac ON ac.announcement_id=a.id JOIN class_groups g ON g.id=ac.class_group_id JOIN classes c ON c.class_group_id=g.id JOIN subjects s ON s.id=c.subject_id WHERE a.id=? AND c.id=?",(rs,n)->new Anuncio(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),dateTime(rs,6)),id,request.claseId());
    }

    @GetMapping("/calendario")
    public List<Evento> calendario(Authentication auth,@RequestParam LocalDate desde,@RequestParam LocalDate hasta) {
        long teacher=teacherId(auth);
        if(hasta.isBefore(desde)||hasta.isAfter(desde.plusMonths(12))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Rango de fechas inválido.");
        var events=jdbc.query("SELECT t.id,t.title,t.instructions,t.due_at,g.grade_level,s.name FROM tasks t JOIN classes c ON c.id=t.class_id JOIN class_teachers ct ON ct.class_id=c.id JOIN class_groups g ON g.id=c.class_group_id JOIN subjects s ON s.id=c.subject_id WHERE ct.teacher_id=? AND t.status='published' AND t.due_at>=? AND t.due_at<?",(rs,n)->new Evento(rs.getLong(1),rs.getString(2),rs.getString(3),date(rs,4),"tarea",rs.getString(5),rs.getString(6)),teacher,desde,hasta.plusDays(1));
        events.addAll(jdbc.query("SELECT a.id,a.title,a.message,a.created_at,g.grade_level,'' FROM announcements a JOIN announcement_classes ac ON ac.announcement_id=a.id JOIN class_groups g ON g.id=ac.class_group_id WHERE a.author_id=? AND a.status='published' AND a.created_at>=? AND a.created_at<?",(rs,n)->new Evento(rs.getLong(1),rs.getString(2),rs.getString(3),date(rs,4),"anuncio",rs.getString(5),rs.getString(6)),teacher,desde,hasta.plusDays(1)));
        return events;
    }

    private long scalar(String sql,long id){Long value=jdbc.queryForObject(sql,Long.class,id);return value==null?0:value;}
    private static LocalDate date(ResultSet rs,int col)throws SQLException{var value=rs.getTimestamp(col);return value==null?null:value.toLocalDateTime().toLocalDate();}
    private static LocalDateTime dateTime(ResultSet rs,int col)throws SQLException{var value=rs.getTimestamp(col);return value==null?null:value.toLocalDateTime();}
    private static Double nullableDouble(ResultSet rs,int col)throws SQLException{var value=rs.getBigDecimal(col);return value==null?null:value.doubleValue();}
    private static Integer nullableInteger(ResultSet rs,int col)throws SQLException{int value=rs.getInt(col);return rs.wasNull()?null:value;}
    private void validateTask(TareaRequest r){if(r.titulo()==null||r.titulo().isBlank()||r.contenido()==null||r.contenido().isBlank()||r.fechaEntrega()==null||r.periodo()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Título, instrucciones, fecha y periodo son obligatorios.");}
    private void saveTaskFile(long task,long teacher,MultipartFile file){
        try{String filename=file.getOriginalFilename()==null?"":file.getOriginalFilename();if(file.getSize()>10*1024*1024||(!MediaType.APPLICATION_PDF_VALUE.equalsIgnoreCase(file.getContentType())&&!filename.toLowerCase().endsWith(".pdf")))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"El adjunto debe ser PDF de máximo 10 MB.");
            byte[] bytes=file.getBytes();String key="task-"+task+"-"+System.nanoTime()+".pdf";Files.createDirectories(storageRoot);Files.write(storageRoot.resolve(key),bytes);
            String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            jdbc.update("INSERT INTO task_attachments(task_id,uploaded_by,storage_key,original_filename,mime_type,file_size_bytes,checksum_sha256) VALUES(?,?,?,?,?,?,?)",task,teacher,key,file.getOriginalFilename(),"application/pdf",bytes.length,hash);
        }catch(IOException|java.security.NoSuchAlgorithmException e){throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,"No se pudo guardar el archivo.",e);}
    }
    private ResponseEntity<byte[]> download(String sql,Object...args){var files=jdbc.query(sql,(rs,n)->new Object[]{rs.getString(1),rs.getString(2),rs.getString(3)},args);if(files.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró el archivo.");Object[] f=files.get(0);try{Path resolved=storageRoot.resolve((String)f[0]).normalize();if(!resolved.startsWith(storageRoot))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No se encontró el archivo.");byte[] bytes=Files.readAllBytes(resolved);return ResponseEntity.ok().contentType(MediaType.parseMediaType((String)f[2])).header("Content-Disposition","inline; filename=\""+((String)f[1]).replace("\"","")+"\"").body(bytes);}catch(IOException e){throw new ResponseStatusException(HttpStatus.NOT_FOUND,"El archivo no está disponible.",e);}}
}
