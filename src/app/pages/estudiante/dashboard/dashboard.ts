
import {
  Component,
  ChangeDetectorRef,
  inject,
  OnInit
} from '@angular/core';
import { DecimalPipe } from '@angular/common';

import {
  RouterLink,
  RouterLinkActive
} from '@angular/router';

import {
  Entrega,
  TareaPublicada
} from '../../services/entrega.service';
import { AnuncioEstudianteApi, EntregaEstudianteApi, EstudianteApiService, TareaEstudianteApi } from '../../services/estudiante-api.service';


interface Tarea extends TareaPublicada {
  fecha: string;
  estado: 'Pendiente' | 'Entregada';
}

interface Anuncio {
  id: number;
  titulo: string;
  mensaje: string;
  grado: string;
  profesorDocumento: string;
  nombreProfesor: string;
  fecha: string;
}

@Component({
  selector: 'app-dashboard-estudiante',
  standalone: true,
  imports: [
    DecimalPipe,
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})

export class Dashboard implements OnInit {


  private estudianteApi = inject(EstudianteApiService);
  private cdr = inject(ChangeDetectorRef);

  nombreEstudiante = 'Estudiante';

  grado = '';

  documentoEstudiante = '';

  tareas: Tarea[] = [];

  entregasEstudiante: Entrega[] = [];

  anuncios: Anuncio[] = [];

  ngOnInit(): void {

    this.cargarUsuario();

    this.cargarTareasEstudiante();

    this.cargarEntregasEstudiante();

    this.cargarAnunciosEstudiante();

  }

  cargarUsuario(): void {

    const usuarioGuardado =
      localStorage.getItem('usuarioActual');

    if (!usuarioGuardado) {

      this.tareas = [];

      this.entregasEstudiante = [];

      this.anuncios = [];

      console.warn('No se encontró usuarioActual.');

      return;
    }

    try {

      const usuario = JSON.parse(usuarioGuardado);

      this.nombreEstudiante =
        usuario.nombre ||
        usuario.nombreEstudiante ||
        usuario.nombreCompleto ||
        'Estudiante';

      this.grado =
        String(
          usuario.grado ??
          usuario.gradoEstudiante ??
          usuario.curso ??
          usuario.nivel ??
          ''
        ).trim();

      this.documentoEstudiante =
        String(
          usuario.documento ??
          usuario.documentoEstudiante ??
          usuario.numeroDocumento ??
          usuario.identificacion ??
          ''
        ).trim();

      console.log('Estudiante cargado:', this.nombreEstudiante);

      console.log('Grado cargado:', this.grado);

      console.log('Documento cargado:', this.documentoEstudiante);

    } catch (error) {

      console.error('Error al cargar el usuario:', error);

      this.tareas = [];

      this.entregasEstudiante = [];

      this.anuncios = [];

    }

  }

  cerrarSesion(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('usuarioActual');
  }

  cargarTareasEstudiante(): void {
    this.estudianteApi.tareas().subscribe({
      next: (items: TareaEstudianteApi[]) => {
        this.tareas = items.map(tarea => ({
          id: String(tarea.id), claseId: tarea.claseId, titulo: tarea.titulo, contenido: tarea.contenido,
          asignatura: tarea.asignatura, grado: tarea.grado, fechaEntrega: tarea.fechaEntrega,
          profesorDocumento: '', nombreProfesor: tarea.nombreProfesor, nombreArchivo: tarea.nombreArchivo,
          fechaPublicacion: tarea.fechaPublicacion, periodo: tarea.periodo as TareaPublicada['periodo'],
          fecha: this.formatearFecha(tarea.fechaEntrega),
          estado: tarea.estadoEntrega ? 'Entregada' : 'Pendiente'
        }));
        this.actualizarEstadoTareas();
        this.cdr.markForCheck();
      },
      error: error => {
        console.error('No se pudieron cargar las tareas del estudiante:', error);
        this.tareas = [];
        this.cdr.markForCheck();
      }
    });
  }

  formatearFecha(fecha: string): string {

    if (!fecha) {
      return 'Sin fecha definida';
    }

    const partes = fecha.substring(0, 10).split('-');

    if (partes.length !== 3) {
      return fecha;
    }

    const [anio, mes, dia] = partes;

    return `${dia}/${mes}/${anio}`;

  }

  formatearFechaHora(fecha: string): string {

    if (!fecha) {
      return 'Sin fecha registrada';
    }

    const fechaConvertida = new Date(fecha);

    if (isNaN(fechaConvertida.getTime())) {
      return fecha;
    }

    return fechaConvertida.toLocaleString('es-CO', {

      day: '2-digit',

      month: '2-digit',

      year: 'numeric',

      hour: '2-digit',

      minute: '2-digit'

    });

  }

  cargarEntregasEstudiante(): void {
    this.estudianteApi.entregas().subscribe({
      next: (items: EntregaEstudianteApi[]) => {
        this.entregasEstudiante = items.map(entrega => ({
          id: String(entrega.id), tareaId: String(entrega.tareaId), titulo: entrega.titulo,
          asignatura: entrega.asignatura, fechaTarea: '', nombreEstudiante: this.nombreEstudiante,
          documentoEstudiante: this.documentoEstudiante, grado: entrega.grado,
          profesorDocumento: '', nombreArchivo: entrega.nombreArchivo, fechaEntrega: entrega.fechaEntrega,
          estado: entrega.estado === 'Revisada' ? 'Revisada' : 'Pendiente de revisión',
          calificacion: entrega.calificacion, retroalimentacion: entrega.retroalimentacion || '',
          periodo: entrega.periodo as Entrega['periodo']
        }));
        this.actualizarEstadoTareas();
        this.cdr.markForCheck();
      },
      error: error => {
        console.error('No se pudieron cargar las entregas del estudiante:', error);
        this.entregasEstudiante = [];
        this.actualizarEstadoTareas();
        this.cdr.markForCheck();
      }
    });
  }

  actualizarEstadoTareas(): void {

    this.tareas = this.tareas.map(tarea => {

      const entregaEncontrada =
        this.entregasEstudiante.find(entrega =>
          entrega.tareaId === tarea.id
        );

      const entregaAnterior = !entregaEncontrada
        ? this.entregasEstudiante.find(entrega =>

            !entrega.tareaId &&

            entrega.titulo === tarea.titulo &&

            entrega.asignatura === tarea.asignatura &&

            this.normalizarTexto(entrega.grado) ===
            this.normalizarTexto(tarea.grado)

          )
        : undefined;

      const entrega = entregaEncontrada || entregaAnterior;

      return {

        ...tarea,

        estado: entrega ? 'Entregada' : 'Pendiente'

      };

    });

  }

  private normalizarTexto(texto: string): string {

    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  }

  cargarAnunciosEstudiante(): void {
    this.estudianteApi.anuncios().subscribe({
      next: (items: AnuncioEstudianteApi[]) => {
        this.anuncios = items.map(anuncio => ({
          id: anuncio.id, titulo: anuncio.titulo, mensaje: anuncio.mensaje, grado: anuncio.grado,
          profesorDocumento: '', nombreProfesor: anuncio.nombreProfesor, fecha: anuncio.fecha
        }));
        this.cdr.markForCheck();
      },
      error: error => {
        console.error('No se pudieron cargar los anuncios del estudiante:', error);
        this.anuncios = [];
        this.cdr.markForCheck();
      }
    });
  }


  get tareasPendientesLista(): Tarea[] {

    return this.tareas.filter(
      tarea => tarea.estado === 'Pendiente'
    );

  }


  get tareasEntregadasLista(): Tarea[] {

    return this.tareas.filter(
      tarea => tarea.estado === 'Entregada'
    );

  }

  get tareasPendientes(): number {
    return this.tareasPendientesLista.length;
  }

  get tareasEntregadas(): number {
    return this.tareasEntregadasLista.length;
  }

  get calificacionesRecientes(): Entrega[] {
    return this.entregasEstudiante
      .filter(entrega => entrega.calificacion !== null && entrega.calificacion !== undefined)
      .slice(0, 4);
  }


  mostrarModalEntregadas = false;

  abrirModalEntregadas(): void {
    this.mostrarModalEntregadas = true;
  }

  cerrarModalEntregadas(): void {
    this.mostrarModalEntregadas = false;
  }

  obtenerEntregaDeTarea(tareaId: string): Entrega | undefined {

    return this.entregasEstudiante.find(
      entrega => entrega.tareaId === tareaId
    );

  }

  mostrarMasOpciones = false;

  alternarOpciones(): void {
    this.mostrarMasOpciones = !this.mostrarMasOpciones;
  }

  mostrarFormularioEntrega = false;

  tareaSeleccionada: Tarea | null = null;

  archivoSeleccionado: File | null = null;

  mensajeEntrega = '';

  entregarTarea(tarea: Tarea): void {

    if (tarea.estado === 'Entregada') {
      return;
    }

    this.tareaSeleccionada = tarea;

    this.archivoSeleccionado = null;

    this.mensajeEntrega = '';

    this.mostrarFormularioEntrega = true;

  }


  seleccionarArchivo(event: Event): void {

    const input = event.target as HTMLInputElement;

    const archivo = input.files?.[0];

    this.mensajeEntrega = '';

    if (!archivo) {
      return;
    }

    const esPDF =
      archivo.type === 'application/pdf' ||
      archivo.name.toLowerCase().endsWith('.pdf');

    if (!esPDF) {

      this.mensajeEntrega =
        'Solo se permiten archivos en formato PDF.';

      this.archivoSeleccionado = null;

      input.value = '';

      return;
    }

    const tamanoMaximo = 10 * 1024 * 1024;

    if (archivo.size > tamanoMaximo) {

      this.mensajeEntrega =
        'El archivo supera el tamaño máximo permitido de 10 MB.';

      this.archivoSeleccionado = null;

      input.value = '';

      return;
    }

    this.archivoSeleccionado = archivo;

  }

  obtenerTamanoArchivo(tamano: number): string {

    const tamanoEnMB = tamano / (1024 * 1024);

    return `${tamanoEnMB.toFixed(2)} MB`;

  }


  quitarArchivo(): void {

    this.archivoSeleccionado = null;

    this.mensajeEntrega = '';

    const input = document.getElementById(
      'archivoTarea'
    ) as HTMLInputElement | null;

    if (input) {
      input.value = '';
    }

  }

  confirmarEntrega(): void {

    if (!this.tareaSeleccionada) {
      return;
    }

    if (!this.archivoSeleccionado) {

      this.mensajeEntrega =
        'Debes seleccionar un archivo PDF para continuar.';

      return;
    }

    this.estudianteApi.entregar(Number(this.tareaSeleccionada.id), this.archivoSeleccionado).subscribe({
      next: () => {
        this.cargarEntregasEstudiante();
        this.cargarTareasEstudiante();
        this.cerrarFormularioEntrega();
        this.cdr.markForCheck();
      },
      error: error => {
        console.error('Error al registrar la entrega:', error);
        const body = error?.error;
        this.mensajeEntrega = (typeof body === 'string' && body.trim() ? body : null)
          || body?.detail || body?.message || body?.title
          || (error?.status ? `No se pudo registrar la entrega (HTTP ${error.status}).` : error?.message)
          || 'No se pudo registrar la entrega. Verifica el archivo e inténtalo de nuevo.';
        this.cdr.markForCheck();
      }
    });

  }

  cerrarFormularioEntrega(): void {

    this.mostrarFormularioEntrega = false;

    this.tareaSeleccionada = null;

    this.archivoSeleccionado = null;

    this.mensajeEntrega = '';

  }

}
