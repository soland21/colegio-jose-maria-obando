import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription } from 'rxjs';
import { AnuncioPublicado, Entrega, TareaPublicada } from '../../services/entrega.service';
import { AnuncioEstudianteApi, ClaseEstudianteApi, EstudianteApiService } from '../../services/estudiante-api.service';

type SeccionEstudiante = 'tareas' | 'calificaciones' | 'anuncios' | 'calendario' | 'materias' | 'perfil';

@Component({
  selector: 'app-portal-estudiante',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './portal.html',
  styleUrl: './portal.css'
})
export class PortalEstudiante implements OnInit, OnDestroy {
  nombre = 'Estudiante';
  grado = '';
  documento = '';
  correo = '';
  seccion: SeccionEstudiante = 'tareas';
  tareas: TareaPublicada[] = [];
  entregas: Entrega[] = [];
  anuncios: AnuncioPublicado[] = [];
  clases: ClaseEstudianteApi[] = [];
  materiaFiltro = 'Todas';
  mostrandoFormularioEntrega = false;
  tareaSeleccionada: TareaPublicada | null = null;
  archivoSeleccionado: File | null = null;
  mensajeEntrega = '';
  enviandoEntrega = false;
  errorCarga = '';
  mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  readonly meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  private readonly subscription = new Subscription();

  constructor(private readonly route: ActivatedRoute, private readonly router: Router, private readonly api: EstudianteApiService, private readonly cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const user = this.readUser();
    this.nombre = String(user['nombre'] || user['nombreEstudiante'] || user['nombreCompleto'] || 'Estudiante');
    this.grado = String(user['grado'] ?? user['gradoEstudiante'] ?? user['curso'] ?? user['nivel'] ?? '').trim();
    this.documento = String(user['documento'] ?? user['documentoEstudiante'] ?? user['numeroDocumento'] ?? user['identificacion'] ?? '').trim();
    this.correo = String(user['correo'] || user['email'] || '');
    this.subscription.add(this.route.paramMap.subscribe(params => {
      const section = params.get('seccion') as SeccionEstudiante | null;
      this.seccion = ['tareas', 'calificaciones', 'anuncios', 'calendario', 'materias', 'perfil'].includes(section || '') ? section! : 'tareas';
    }));
    this.cargarDatos();
  }

  ngOnDestroy(): void { this.subscription.unsubscribe(); }

  private readUser(): Record<string, unknown> {
    try { return JSON.parse(localStorage.getItem('usuarioActual') || '{}') as Record<string, unknown>; }
    catch { return {}; }
  }

  cargarDatos(): void {
    this.errorCarga = '';
    this.api.clases().subscribe({ next: clases => { this.clases = clases; this.cdr.markForCheck(); }, error: error => this.registrarErrorCarga('asignaturas', error) });
    this.api.tareas().subscribe({
      next: tareas => {
        this.tareas = tareas.map(task => ({
          id: String(task.id), claseId: task.claseId, titulo: task.titulo, contenido: task.contenido,
          asignatura: task.asignatura, grado: task.grado, fechaEntrega: task.fechaEntrega,
          profesorDocumento: '', nombreProfesor: task.nombreProfesor, nombreArchivo: task.nombreArchivo,
          fechaPublicacion: task.fechaPublicacion, periodo: task.periodo as TareaPublicada['periodo']
        }));
        this.cdr.markForCheck();
      },
      error: error => this.registrarErrorCarga('tareas', error)
    });
    this.api.entregas().subscribe({
      next: entregas => {
        this.entregas = entregas.map(delivery => ({
          id: String(delivery.id), tareaId: String(delivery.tareaId), titulo: delivery.titulo,
          asignatura: delivery.asignatura, fechaTarea: '', nombreEstudiante: this.nombre,
          documentoEstudiante: this.documento, grado: delivery.grado, profesorDocumento: '',
          nombreArchivo: delivery.nombreArchivo, fechaEntrega: delivery.fechaEntrega,
          estado: delivery.estado === 'Revisada' ? 'Revisada' : 'Pendiente de revisión',
          calificacion: delivery.calificacion, retroalimentacion: delivery.retroalimentacion || '',
          periodo: delivery.periodo as Entrega['periodo']
        }));
        this.cdr.markForCheck();
      },
      error: error => this.registrarErrorCarga('entregas', error)
    });
    this.api.anuncios().subscribe({
      next: notices => {
        this.anuncios = notices.map((notice: AnuncioEstudianteApi) => ({
          id: String(notice.id), titulo: notice.titulo, mensaje: notice.mensaje, grado: notice.grado,
          profesorDocumento: '', nombreProfesor: notice.nombreProfesor, fecha: notice.fecha
        }));
        this.cdr.markForCheck();
      },
      error: error => this.registrarErrorCarga('anuncios', error)
    });
  }

  private registrarErrorCarga(seccion: string, error: { status?: number; message?: string; error?: { message?: string } }): void {
    const detalle = error.error?.message || error.message || 'No se pudo conectar con el servidor.';
    const codigo = error.status ? `HTTP ${error.status}` : 'sin respuesta del servidor';
    this.errorCarga = `No se pudieron cargar ${seccion} (${codigo}): ${detalle}`;
    console.error(this.errorCarga, error);
    this.cdr.markForCheck();
  }

  get titulo(): string {
    const labels: Record<SeccionEstudiante, string> = { tareas: 'Mis tareas', calificaciones: 'Mis calificaciones', anuncios: 'Anuncios', calendario: 'Mi calendario', materias: 'Mis asignaturas', perfil: 'Mi perfil' };
    return labels[this.seccion];
  }

  get materias(): string[] { return [...new Set(this.clases.map(clase => clase.asignatura))].sort((a, b) => a.localeCompare(b, 'es')); }
  get tareasVisibles(): TareaPublicada[] { return this.tareas.filter(task => this.materiaFiltro === 'Todas' || task.asignatura === this.materiaFiltro); }
  get pendientes(): TareaPublicada[] { return this.tareasVisibles.filter(task => !this.entregaDe(task.id)); }
  get entregadas(): TareaPublicada[] { return this.tareasVisibles.filter(task => !!this.entregaDe(task.id)); }
  get notasPublicadas(): Entrega[] { return this.entregas.filter(item => item.calificacion !== null && item.calificacion !== undefined); }
  get materiasConNota(): number { return new Set(this.notasPublicadas.map(item => `${item.asignatura}|${item.periodo || ''}`)).size; }
  get nombreMes(): string { return `${this.meses[this.mes.getMonth()]} ${this.mes.getFullYear()}`; }
  get eventosDelMes(): { fecha: string; titulo: string; detalle: string; tipo: string }[] {
    const year = this.mes.getFullYear(); const month = this.mes.getMonth();
    const tasks = this.tareas.filter(task => { const date = new Date(`${task.fechaEntrega.slice(0, 10)}T12:00:00`); return date.getFullYear() === year && date.getMonth() === month; })
      .map(task => ({ fecha: task.fechaEntrega, titulo: task.titulo, detalle: `${task.asignatura} · Entrega de actividad`, tipo: 'tarea' }));
    const notices = this.anuncios.filter(notice => { const date = new Date(notice.fecha); return date.getFullYear() === year && date.getMonth() === month; })
      .map(notice => ({ fecha: notice.fecha.slice(0, 10), titulo: notice.titulo, detalle: `${notice.nombreProfesor} · Anuncio`, tipo: 'anuncio' }));
    return [...tasks, ...notices].sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  get asignaturas(): { nombre: string; docente: string; tareas: number }[] {
    return this.materias.map(nombre => ({
      nombre,
      docente: this.clases.find(clase => clase.asignatura === nombre)?.nombreProfesor || 'Por confirmar',
      tareas: this.tareas.filter(task => task.asignatura === nombre).length
    }));
  }

  abrirEntrega(task: TareaPublicada): void {
    if (this.entregaDe(task.id)) return;
    this.tareaSeleccionada = task;
    this.archivoSeleccionado = null;
    this.mensajeEntrega = '';
    this.mostrandoFormularioEntrega = true;
  }

  seleccionarArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.archivoSeleccionado = null;
    this.mensajeEntrega = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.mensajeEntrega = 'Solo se permiten archivos PDF.';
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.mensajeEntrega = 'El archivo supera el tamaño máximo de 10 MB.';
      input.value = '';
      return;
    }
    this.archivoSeleccionado = file;
  }

  confirmarEntrega(): void {
    if (!this.tareaSeleccionada || !this.archivoSeleccionado || this.enviandoEntrega) return;
    this.enviandoEntrega = true;
    this.mensajeEntrega = '';
    this.api.entregar(Number(this.tareaSeleccionada.id), this.archivoSeleccionado).subscribe({
      next: () => {
        this.enviandoEntrega = false;
        this.cerrarEntrega();
        this.cargarDatos();
        this.cdr.markForCheck();
      },
      error: error => {
        this.enviandoEntrega = false;
        this.mensajeEntrega = this.mensajeErrorEntrega(error);
        this.cdr.markForCheck();
      }
    });
  }

  private mensajeErrorEntrega(error: any): string {
    const body = error?.error;
    if (typeof body === 'string' && body.trim()) return body;
    return body?.detail || body?.message || body?.title
      || (error?.status ? `No se pudo registrar la entrega (HTTP ${error.status}).` : error?.message)
      || 'No se pudo registrar la entrega. Verifica el archivo e inténtalo de nuevo.';
  }

  cerrarEntrega(): void {
    this.mostrandoFormularioEntrega = false;
    this.tareaSeleccionada = null;
    this.archivoSeleccionado = null;
    this.mensajeEntrega = '';
    this.enviandoEntrega = false;
    this.cdr.markForCheck();
  }

  nombreArchivo(): string { return this.archivoSeleccionado?.name || ''; }

  tamanioArchivo(): string {
    return this.archivoSeleccionado ? `${(this.archivoSeleccionado.size / (1024 * 1024)).toFixed(2)} MB` : '';
  }

  entregaDe(id: string): Entrega | undefined { return this.entregas.find(delivery => delivery.tareaId === id); }
  docenteDe(delivery: Entrega): string { return this.tareas.find(task => task.id === delivery.tareaId)?.nombreProfesor || 'Docente'; }
  mesCorto(value: string): string { const date = new Date(`${value.slice(0, 10)}T12:00:00`); return new Intl.DateTimeFormat('es-CO', { month: 'short' }).format(date).replace('.', ''); }
  formatearFecha(value: string): string {
    if (!value) return 'Fecha por definir';
    const date = new Date(`${value.slice(0, 10)}T12:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }
  formatearFechaHora(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? this.formatearFecha(value) : new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }
  cambiarMes(delta: number): void { this.mes = new Date(this.mes.getFullYear(), this.mes.getMonth() + delta, 1); }
  volverAHoy(): void { const today = new Date(); this.mes = new Date(today.getFullYear(), today.getMonth(), 1); }
  cerrarSesion(): void { localStorage.removeItem('accessToken'); localStorage.removeItem('usuarioActual'); void this.router.navigate(['/']); }
}
