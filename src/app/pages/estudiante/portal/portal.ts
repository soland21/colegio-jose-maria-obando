import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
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
  mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  readonly meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  private readonly subscription = new Subscription();

  constructor(private readonly route: ActivatedRoute, private readonly router: Router, private readonly api: EstudianteApiService) {}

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

  private cargarDatos(): void {
    this.api.clases().subscribe({ next: clases => this.clases = clases, error: () => this.clases = [] });
    this.api.tareas().subscribe({
      next: tareas => this.tareas = tareas.map(task => ({
        id: String(task.id), claseId: task.claseId, titulo: task.titulo, contenido: task.contenido,
        asignatura: task.asignatura, grado: task.grado, fechaEntrega: task.fechaEntrega,
        profesorDocumento: '', nombreProfesor: task.nombreProfesor, nombreArchivo: task.nombreArchivo,
        fechaPublicacion: task.fechaPublicacion, periodo: task.periodo as TareaPublicada['periodo']
      })),
      error: () => this.tareas = []
    });
    this.api.entregas().subscribe({
      next: entregas => this.entregas = entregas.map(delivery => ({
        id: String(delivery.id), tareaId: String(delivery.tareaId), titulo: delivery.titulo,
        asignatura: delivery.asignatura, fechaTarea: '', nombreEstudiante: this.nombre,
        documentoEstudiante: this.documento, grado: delivery.grado, profesorDocumento: '',
        nombreArchivo: delivery.nombreArchivo, fechaEntrega: delivery.fechaEntrega,
        estado: delivery.estado === 'Revisada' ? 'Revisada' : 'Pendiente de revisión',
        calificacion: delivery.calificacion, retroalimentacion: delivery.retroalimentacion || '',
        periodo: delivery.periodo as Entrega['periodo']
      })),
      error: () => this.entregas = []
    });
    this.api.anuncios().subscribe({
      next: notices => this.anuncios = notices.map((notice: AnuncioEstudianteApi) => ({
        id: String(notice.id), titulo: notice.titulo, mensaje: notice.mensaje, grado: notice.grado,
        profesorDocumento: '', nombreProfesor: notice.nombreProfesor, fecha: notice.fecha
      })),
      error: () => this.anuncios = []
    });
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
