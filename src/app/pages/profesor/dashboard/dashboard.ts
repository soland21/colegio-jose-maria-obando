
import { Component } from '@angular/core';

import {
  ActivatedRoute,
  Router,
  RouterLink,
  RouterLinkActive
} from '@angular/router';

import {
  Entrega,
  EntregaService,
  TareaPublicada,
  PeriodoAcademico,
  PERIODOS_ACADEMICOS
} from '../../services/entrega.service';
import { AnuncioApi, ClaseProfesor, ProfesorApiService } from '../../services/profesor-api.service';


interface Tarea {
  id: string;
  titulo: string;
  asignatura: string;
  grado: string;
  fecha: string;
  pendientes: number;
  entregas: number;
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
  selector: 'app-dashboard-profesor',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})

export class Dashboard {

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    public entregaService: EntregaService,
    private profesorApi: ProfesorApiService
  ) {


    const usuarioGuardado = localStorage.getItem('usuarioActual');

    if (usuarioGuardado) {

      try {

        const usuario = JSON.parse(usuarioGuardado);

        this.nombreProfesor =
          usuario.nombre || 'Profesor';

        this.profesorDocumento =
          String(
            usuario.documento ??
            usuario.documentoProfesor ??
            usuario.numeroDocumento ??
            ''
          ).trim();

      } catch (error) {

        console.error(
          'Error al recuperar el profesor:',
          error
        );

      }

    }

    console.log('Profesor actual:', this.nombreProfesor);
    console.log('Documento:', this.profesorDocumento);



    this.route.queryParamMap.subscribe(params => {

      this.materiaSeleccionada =
        params.get('materia') || '';

      const numeroGrado = Number(params.get('grado'));
      const grupoParametro = String(params.get('grupo') || '').toUpperCase();
      if (numeroGrado >= 6 && numeroGrado <= 11) {
        this.gradoSeleccionado = this.nombreDeGrado(numeroGrado);
        this.grupoSeleccionado = ['A', 'B'].includes(grupoParametro) ? grupoParametro : '';
      } else {
        const guardado = localStorage.getItem('gradoSeleccionado');
        if (guardado) {
          try {
            const seleccion = JSON.parse(guardado) as { nombre?: string; grupo?: string };
            this.gradoSeleccionado = seleccion.nombre || '';
            const grupo = String(seleccion.grupo || '').toUpperCase();
            this.grupoSeleccionado = ['A', 'B'].includes(grupo) ? grupo : '';
          } catch {
            this.gradoSeleccionado = '';
            this.grupoSeleccionado = '';
          }
        }
      }

      this.cargarClasesAsignadas();

    });



    this.entregaService.entregas$.subscribe(entregas => this.entregasCambio = entregas);
    this.entregaService.tareas$.subscribe(tareas => this.tareasCambio = tareas);
  }

  private cargarClasesAsignadas(): void {
    this.profesorApi.clases(this.gradoSeleccionado || undefined, this.grupoSeleccionado || undefined).subscribe({
      next: clases => {
        this.clasesProfesor = clases;
        this.profesorApi.dashboard().subscribe({
          next: resumen => this.totalEstudiantes = resumen.estudiantes,
          error: error => this.mostrarErrorApi(error)
        });
        this.cargarDatosProfesor();
      },
      error: error => this.mostrarErrorApi(error)
    });
  }



  nombreProfesor = 'Profesor';

  profesorDocumento = '';

  clasesProfesor: ClaseProfesor[] = [];

  gradoSeleccionado = '';

  grupoSeleccionado = '';

  private nombreDeGrado(numero: number): string {
    const nombres: Record<number, string> = {
      6: 'Sexto', 7: 'Séptimo', 8: 'Octavo', 9: 'Noveno', 10: 'Décimo', 11: 'Undécimo'
    };
    return nombres[numero] || '';
  }

  private cargarDatosProfesor(): void {
    this.profesorApi.tareas().subscribe({
      next: tareas => {
        this.profesorApi.entregas().subscribe({
          next: entregas => {
            this.profesorApi.anuncios().subscribe({
              next: anuncios => {
                const tareasLocales = tareas.map(tarea => ({
                  id: String(tarea.id), claseId: tarea.claseId, titulo: tarea.titulo,
                  contenido: tarea.contenido, asignatura: tarea.asignatura, grado: tarea.grado,
                  fechaEntrega: tarea.fechaEntrega, profesorDocumento: this.profesorDocumento,
                  nombreProfesor: this.nombreProfesor, nombreArchivo: tarea.nombreArchivo,
                  fechaPublicacion: tarea.fechaPublicacion, periodo: tarea.periodo as PeriodoAcademico
                }));
                const entregasLocales = entregas.map(entrega => ({
                  id: String(entrega.id), tareaId: String(entrega.tareaId), titulo: entrega.titulo,
                  asignatura: entrega.asignatura, fechaTarea: '', nombreEstudiante: entrega.nombreEstudiante,
                  documentoEstudiante: entrega.documentoEstudiante, grado: entrega.grado,
                  profesorDocumento: this.profesorDocumento, nombreArchivo: entrega.nombreArchivo,
                  fechaEntrega: entrega.fechaEntrega,
                  estado: entrega.estado === 'Revisada' ? 'Revisada' as const : 'Pendiente de revisión' as const,
                  calificacion: entrega.calificacion, retroalimentacion: entrega.retroalimentacion || '',
                  periodo: entrega.periodo as PeriodoAcademico, numeroNota: entrega.numeroNota
                }));
                this.entregaService.reemplazarDatosProfesor(tareasLocales, entregasLocales,
                  anuncios.map(anuncio => ({ id: String(anuncio.id), titulo: anuncio.titulo,
                    mensaje: anuncio.mensaje, grado: anuncio.grado,
                    profesorDocumento: this.profesorDocumento, nombreProfesor: this.nombreProfesor,
                    fecha: anuncio.fecha })));
                this.anuncios = [...new Map(anuncios.map(anuncio => [anuncio.id, this.mapearAnuncio(anuncio)] as const)).values()];
              },
              error: error => this.mostrarErrorApi(error)
            });
          },
          error: error => this.mostrarErrorApi(error)
        });
      },
      error: error => this.mostrarErrorApi(error)
    });
  }

  private mapearAnuncio(anuncio: AnuncioApi): Anuncio {
    return { id: anuncio.id, titulo: anuncio.titulo, mensaje: anuncio.mensaje, grado: anuncio.grado,
      profesorDocumento: this.profesorDocumento, nombreProfesor: this.nombreProfesor, fecha: anuncio.fecha };
  }

  private mostrarErrorApi(error: unknown): void {
    console.error('Error al consultar la API del profesor:', error);
    alert('No se pudo conectar con el servidor. Verifica que Spring Boot esté iniciado e inténtalo de nuevo.');
  }



  normalizarTexto(texto: string): string {

    return String(texto || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  }


  get materias(): string[] {
    return [...new Set(this.clasesProfesor.map(clase => clase.asignatura))];

  }

  materiaSeleccionada = '';

  mostrarMaterias = false;

  alternarMaterias(): void {

    this.mostrarMaterias = !this.mostrarMaterias;

  }

  seleccionarMateria(materia: string): void {

    this.materiaSeleccionada = materia;

    this.mostrarMaterias = false;

    this.router.navigate([], {

      relativeTo: this.route,

      queryParams: {
        materia: materia
      },

      queryParamsHandling: 'merge'

    });

  }



  totalEstudiantes = 0;

  tareasCambio: TareaPublicada[] = [];

  entregasCambio: Entrega[] = [];



  get tareas(): Tarea[] {

    return this.tareasCambio

      // Mostrar únicamente las tareas del profesor actual.

      .filter(tarea =>
        String(tarea.profesorDocumento).trim() ===
        String(this.profesorDocumento).trim()
      )

      .filter(tarea => this.clasesProfesor.some(clase => clase.id === tarea.claseId))

      // Filtrar por materia seleccionada.

      .filter(tarea => {

        if (!this.materiaSeleccionada) {
          return true;
        }

        return this.normalizarTexto(tarea.asignatura) ===
          this.normalizarTexto(this.materiaSeleccionada);

      })

      // IMPORTANTE:
      // No se excluyen tareas que ya tienen entregas.
      // Así también se pueden editar las actividades
      // que los estudiantes ya enviaron.

      .map(tarea => {

        const entregasTarea =
          this.obtenerEntregasDeTarea(tarea);
        const totalDelGrupo = this.clasesProfesor.find(clase => clase.id === tarea.claseId)?.estudiantes
          ?? this.totalEstudiantes;

        return {

          id: tarea.id,

          titulo: tarea.titulo,

          asignatura: tarea.asignatura,

          grado: tarea.grado,

          fecha: tarea.fechaEntrega,

          entregas: entregasTarea.length,

          pendientes: Math.max(
            totalDelGrupo - entregasTarea.length,
            0
          )

        };

      });

  }


  get tareasVisibles(): Tarea[] {

    return this.tareas;

  }

  get tareasPublicadas(): number {

    return this.tareas.length;

  }


  get entregasRecibidas(): Entrega[] {

    const tareasDelGrupo = new Set(this.tareasCambio
      .filter(tarea => this.clasesProfesor.some(clase => clase.id === tarea.claseId))
      .map(tarea => String(tarea.id)));
    const entregas = this.entregasCambio.filter(entrega =>

      tareasDelGrupo.has(String(entrega.tareaId)) &&

      String(entrega.profesorDocumento).trim() ===
      String(this.profesorDocumento).trim()

    );

    if (!this.materiaSeleccionada) {

      return entregas;

    }

    return entregas.filter(entrega =>

      this.normalizarTexto(entrega.asignatura) ===
      this.normalizarTexto(this.materiaSeleccionada)

    );

  }


  get entregasPendientesRevision(): Entrega[] {

    return this.entregasRecibidas.filter(entrega =>

      entrega.estado === 'Pendiente de revisión'

    );

  }

  get entregasPorRevisar(): number {

    return this.entregasPendientesRevision.length;

  }


  mostrarModalEntregasPendientes = false;

  abrirModalEntregasPendientes(): void {

    this.mostrarModalEntregasPendientes = true;

  }

  cerrarModalEntregasPendientes(): void {

    this.mostrarModalEntregasPendientes = false;

  }


  obtenerEntregasDeTarea(tarea: TareaPublicada): Entrega[] {

    return this.entregasCambio.filter(entrega => {

      if (
        String(entrega.profesorDocumento).trim() !==
        String(this.profesorDocumento).trim()
      ) {

        return false;

      }

      if (entrega.tareaId) {

        return entrega.tareaId === tarea.id;

      }

      return (

        this.normalizarTexto(entrega.titulo) ===
        this.normalizarTexto(tarea.titulo) &&

        this.normalizarTexto(entrega.asignatura) ===
        this.normalizarTexto(tarea.asignatura) &&

        this.normalizarTexto(entrega.grado) ===
        this.normalizarTexto(tarea.grado)

      );

    });

  }


  abrirArchivo(entrega: Entrega): void {
    this.profesorApi.archivoEntrega(entrega.id).subscribe({
      next: archivo => {
        const url = URL.createObjectURL(archivo);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: error => alert(error?.error?.message || 'No se pudo abrir el archivo de la entrega.')
    });

  }


  guardarCalificacionEntrega(
    entrega: Entrega,
    nota: string | number,
    comentario: string
  ): void {

    const calificacion = Number(nota);

    if (nota === '' || nota === null || nota === undefined) {

      alert('Ingresa una calificación.');

      return;

    }

    if (
      !Number.isFinite(calificacion) ||
      calificacion < 1 ||
      calificacion > 5
    ) {

      alert('La calificación debe estar entre 1.0 y 5.0.');

      return;

    }

    this.profesorApi.calificar(entrega.id, calificacion, comentario || '').subscribe({
      next: () => {
        alert('Calificación guardada correctamente.');
        this.cargarDatosProfesor();
      },
      error: error => alert(error?.error?.message || 'No se pudo guardar la calificación.')
    });

  }


  marcarComoRevisada(entrega: Entrega): void {
    this.profesorApi.marcarRevisada(entrega.id).subscribe({
      next: () => {
        alert('La entrega se marcó como revisada.');
        this.cargarDatosProfesor();
      },
      error: error => alert(error?.error?.message || 'No se pudo actualizar la entrega.')
    });

  }


  guardarRetroalimentacion(
    entrega: Entrega,
    comentario: string
  ): void {

    if (!comentario || !comentario.trim()) {

      alert('Escribe una retroalimentación antes de guardar.');

      return;

    }

    this.profesorApi.guardarRetroalimentacion(entrega.id, comentario.trim()).subscribe({
      next: () => {
        alert('Retroalimentación guardada correctamente.');
        this.cargarDatosProfesor();
      },
      error: error => alert(error?.error?.message || 'No se pudo guardar la retroalimentación.')
    });

  }


  mostrarModalAnuncio = false;

  mostrarMasOpciones = false;

  alternarOpciones(): void {

    this.mostrarMasOpciones = !this.mostrarMasOpciones;

  }

  mostrarModalTarea = false;

  // ID de la tarea que se está editando.
  // Si es null, se está creando una tarea nueva.

  tareaEditandoId: string | null = null;

  // Datos del formulario.

  tituloTareaModal = '';

  contenidoTareaModal = '';

  fechaEntregaTareaModal = '';

  materiaTareaSeleccionada = '';

  gradoTareaSeleccionado = '';

  gradosDisponibles: string[] = [];

  grupoTareaSeleccionado = '';

  gruposDisponibles: string[] = [];

  archivoTareaSeleccionado: File | null = null;

  periodoTareaSeleccionado: PeriodoAcademico | '' = '';

  get periodosDisponibles(): PeriodoAcademico[] {
    return PERIODOS_ACADEMICOS.filter(periodo => this.clasesProfesor.some(clase =>
      this.normalizarTexto(clase.asignatura) === this.normalizarTexto(this.materiaTareaSeleccionada) &&
      this.normalizarTexto(clase.grado) === this.normalizarTexto(this.gradoTareaSeleccionado) &&
      clase.grupo === this.grupoTareaSeleccionado && clase.periodo === periodo));
  }



  abrirModalTarea(): void {

    this.limpiarFormularioTarea();

    this.tareaEditandoId = null;

    this.tituloTareaModal = '';

    this.contenidoTareaModal = '';

    this.fechaEntregaTareaModal = '';

    this.periodoTareaSeleccionado = '';

    this.materiaTareaSeleccionada =
      this.materiaSeleccionada || this.materias[0] || '';

    this.actualizarGradosDisponibles();

    if (this.gradosDisponibles.includes(this.gradoSeleccionado)) {
      this.gradoTareaSeleccionado = this.gradoSeleccionado;
      this.actualizarGruposDisponibles();
    }

    if (this.gruposDisponibles.includes(this.grupoSeleccionado)) {
      this.grupoTareaSeleccionado = this.grupoSeleccionado;
      this.actualizarPeriodosDisponibles();
    }

    this.mostrarModalTarea = true;

  }


  editarTarea(tareaResumen: Tarea): void {

    // Buscar la tarea original en el servicio.

    const tarea = this.tareasCambio.find(
      item => item.id === tareaResumen.id
    );

    if (!tarea) {

      alert('No se encontró la tarea que deseas editar.');

      return;

    }

    // Comprobar que la tarea pertenezca al profesor actual.

    if (
      String(tarea.profesorDocumento).trim() !==
      String(this.profesorDocumento).trim()
    ) {

      alert('No tienes permiso para editar esta tarea.');

      return;

    }

    // Limpiar los datos de una edición anterior.

    this.limpiarFormularioTarea();

    // Guardar el ID original.
    // Esto permite actualizar el registro y no crear otro.

    this.tareaEditandoId = tarea.id;

    // Precargar información.

    this.tituloTareaModal = tarea.titulo || '';

    this.contenidoTareaModal = tarea.contenido || '';

    this.fechaEntregaTareaModal =
      String(tarea.fechaEntrega || '').substring(0, 10);

    this.materiaTareaSeleccionada = tarea.asignatura;

    // Cargar los grados, grupos y periodos que sí tiene asignados el profesor.

    this.actualizarGradosDisponibles();

    // Mantener el grado original si continúa asignado.

    if (
      this.gradosDisponibles.includes(tarea.grado)
    ) {

      this.gradoTareaSeleccionado = tarea.grado;

    }

    this.actualizarGruposDisponibles();

    const claseOriginal = this.clasesProfesor.find(clase => clase.id === tarea.claseId);
    if (claseOriginal && this.gruposDisponibles.includes(claseOriginal.grupo)) {
      this.grupoTareaSeleccionado = claseOriginal.grupo;
    }

    this.actualizarPeriodosDisponibles();

    // Recuperar el periodo original.

    this.periodoTareaSeleccionado = this.periodosDisponibles.includes(tarea.periodo as PeriodoAcademico)
      ? tarea.periodo as PeriodoAcademico
      : this.periodoTareaSeleccionado;

    // Abrir el modal.

    this.mostrarModalTarea = true;

  }


  private limpiarFormularioTarea(): void {

    this.archivoTareaSeleccionado = null;

    this.tituloTareaModal = '';

    this.contenidoTareaModal = '';

    this.fechaEntregaTareaModal = '';

    this.gradoTareaSeleccionado = '';

    this.gradosDisponibles = [];

    this.grupoTareaSeleccionado = '';

    this.gruposDisponibles = [];

    this.periodoTareaSeleccionado = '';

  }


  cerrarModalTarea(): void {

    this.mostrarModalTarea = false;

    this.tareaEditandoId = null;

    this.limpiarFormularioTarea();

  }


  actualizarGradosDisponibles(): void {

    if (!this.materiaTareaSeleccionada) {

      this.gradosDisponibles = [];

      this.gradoTareaSeleccionado = '';

      this.actualizarGruposDisponibles();

      return;

    }

    this.gradosDisponibles = [...new Set(this.clasesProfesor
      .filter(clase => this.normalizarTexto(clase.asignatura) === this.normalizarTexto(this.materiaTareaSeleccionada))
      .map(clase => clase.grado))];

    this.gradoTareaSeleccionado =
      this.gradosDisponibles[0] || '';

    this.actualizarGruposDisponibles();

  }

  actualizarGruposDisponibles(): void {
    this.gruposDisponibles = [...new Set(this.clasesProfesor
      .filter(clase =>
        this.normalizarTexto(clase.asignatura) === this.normalizarTexto(this.materiaTareaSeleccionada) &&
        this.normalizarTexto(clase.grado) === this.normalizarTexto(this.gradoTareaSeleccionado))
      .map(clase => clase.grupo))].sort();

    if (!this.gruposDisponibles.includes(this.grupoTareaSeleccionado)) {
      this.grupoTareaSeleccionado = this.gruposDisponibles[0] || '';
    }

    this.actualizarPeriodosDisponibles();
  }

  actualizarPeriodosDisponibles(): void {
    const periodos = this.periodosDisponibles;
    if (!periodos.includes(this.periodoTareaSeleccionado as PeriodoAcademico)) {
      this.periodoTareaSeleccionado = periodos[0] || '';
    }

  }

  seleccionarArchivo(event: Event): void {

    const input = event.target as HTMLInputElement;

    if (!input.files || input.files.length === 0) {

      return;

    }

    const archivo = input.files[0];

    if (
      archivo.type !== 'application/pdf' &&
      !archivo.name.toLowerCase().endsWith('.pdf')
    ) {

      alert('Solo se permiten archivos PDF.');

      input.value = '';

      this.archivoTareaSeleccionado = null;

      return;

    }

    const tamanioMaximo = 10 * 1024 * 1024;

    if (archivo.size > tamanioMaximo) {

      alert('El archivo no puede superar los 10 MB.');

      input.value = '';

      this.archivoTareaSeleccionado = null;

      return;

    }

    this.archivoTareaSeleccionado = archivo;

  }

  quitarArchivo(): void {

    this.archivoTareaSeleccionado = null;

  }


  publicarTarea(titulo: string, contenido: string, fechaEntrega: string): void {
    if (!titulo.trim() || !contenido.trim() || !fechaEntrega || !this.materiaTareaSeleccionada || !this.gradoTareaSeleccionado || !this.grupoTareaSeleccionado || !this.periodoTareaSeleccionado) {
      alert('Completa los datos y elige una clase asignada, con materia, grado, grupo y periodo.');
      return;
    }
    this.guardarTareaEnApi(titulo, contenido, fechaEntrega);
  }

  private guardarTareaEnApi(titulo: string, contenido: string, fechaEntrega: string): void {
    const clase = this.clasesProfesor.find(item =>
      this.normalizarTexto(item.asignatura) === this.normalizarTexto(this.materiaTareaSeleccionada) &&
      this.normalizarTexto(item.grado) === this.normalizarTexto(this.gradoTareaSeleccionado) &&
      item.grupo === this.grupoTareaSeleccionado &&
      item.periodo === this.periodoTareaSeleccionado);
    if (!clase) {
      alert('No tienes una clase asignada para esa materia, grado, grupo y periodo.');
      return;
    }
    const datos = {
      claseId: clase.id,
      titulo: titulo.trim(), contenido: contenido.trim(), asignatura: clase.asignatura,
      grado: clase.grado, fechaEntrega, periodo: this.periodoTareaSeleccionado,
      permitirEntregasTardias: false, permitirReentregas: false
    };
    const request = this.tareaEditandoId
      ? this.profesorApi.actualizarTarea(this.tareaEditandoId, datos, this.archivoTareaSeleccionado)
      : this.profesorApi.crearTarea(datos, this.archivoTareaSeleccionado);
    request.subscribe({
      next: () => {
        alert(this.tareaEditandoId ? 'La tarea se actualizó correctamente.' : 'Tarea publicada correctamente.');
        this.cerrarModalTarea();
        this.cargarDatosProfesor();
      },
      error: error => alert(error?.error?.message || 'No se pudo guardar la tarea.')
    });
  }


  anuncios: Anuncio[] = [];

  gradoAnuncioSeleccionado = '';



  get gradosAnuncioDisponibles(): string[] {
    return [...new Set(this.clasesProfesor.map(clase => clase.grado.trim()).filter(Boolean))];

  }



  cargarAnuncios(): void {
    this.profesorApi.anuncios().subscribe({
      next: anuncios => this.anuncios = [...new Map(anuncios.map(anuncio => [anuncio.id, this.mapearAnuncio(anuncio)] as const)).values()],
      error: error => this.mostrarErrorApi(error)
    });
  }


  abrirModalAnuncio(): void {

    console.log('========== ANUNCIOS ==========');

    console.log('Profesor:', this.nombreProfesor);

    console.log('Documento:', this.profesorDocumento);

    console.log(
      'Asignaciones:',
      this.entregaService.asignacionesDocentes
    );

    console.log(
      'Grados disponibles:',
      this.gradosAnuncioDisponibles
    );

    this.gradoAnuncioSeleccionado =
      this.gradosAnuncioDisponibles[0] || '';

    this.mostrarModalAnuncio = true;

  }

  cerrarModalAnuncio(): void {

    this.mostrarModalAnuncio = false;

  }


  crearAnuncio(titulo: string, mensaje: string, grado: string): void {
    if (!titulo.trim() || !mensaje.trim()) {
      alert('Completa el título y el mensaje del anuncio.');
      return;
    }
    if (!grado.trim()) {
      alert('Selecciona el grado al que va dirigido el anuncio.');
      return;
    }
    const clase = this.clasesProfesor.find(item =>
      this.normalizarTexto(item.grado) === this.normalizarTexto(grado));
    if (!clase) {
      alert('No tienes asignada una clase para el grado seleccionado.');
      return;
    }
    this.profesorApi.crearAnuncio(clase.id, titulo.trim(), mensaje.trim()).subscribe({
      next: anuncio => {
        this.anuncios = [this.mapearAnuncio(anuncio), ...this.anuncios];
        this.cerrarModalAnuncio();
        alert(`Anuncio publicado correctamente para ${grado}.`);
      },
      error: error => alert(error?.error?.message || 'No se pudo guardar el anuncio.')
    });
  }

irAEstudiantes(): void {

  this.router.navigate(['/profesor/estudiantes']);

}


  cerrarSesion(): void {

    localStorage.removeItem('accessToken');
    localStorage.removeItem('usuarioActual');

    this.router.navigate(['/']);

  }
  

}
