
import { Component } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  ActivatedRoute
} from '@angular/router';

import { EntregaService } from '../../services/entrega.service';
import { ClaseProfesor, ProfesorApiService, TareaApi, EntregaApi } from '../../services/profesor-api.service';


interface Materia {
  nombre: string;
  descripcion: string;
  icono: string;
  estudiantes: number;
  tareasPublicadas: number;
  promedio: number;
}

interface Anuncio {
  id: number;
  titulo: string;
  mensaje: string;
  asignatura: string;
  fecha: string;
}

interface Calificacion {
  id: number;
  estudiante: string;
  asignatura: string;
  nota: number;
}

interface Estudiante {
  id: number;
  nombre: string;
  grado: string;
}


@Component({
  selector: 'app-mis-materias',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    DecimalPipe
  ],
  templateUrl: './mis-materias.html',
  styleUrl: './mis-materias.css'
})

export class MisMaterias {


  nombreProfesor = 'Profesor';
  documentoProfesor = '';



  gradoSeleccionado = '';
  gradoNumero = 0;
  grupoSeleccionado = '';
  clasesProfesor: ClaseProfesor[] = [];
  tareasProfesor: TareaApi[] = [];
  entregasProfesor: EntregaApi[] = [];



  materiaSeleccionada = '';



  mostrarMaterias = false;
  mostrarMasOpciones = false;

  alternarOpciones(): void {
    this.mostrarMasOpciones = !this.mostrarMasOpciones;
  }

  alternarMaterias(): void {
    this.mostrarMaterias = !this.mostrarMaterias;
  }



  private configuracionMaterias: Record<string, {
    icono: string;
    tareasPublicadas: number;
    promedio: number;
  }> = {
    'Matemáticas': {
      icono: '∑',
      tareasPublicadas: 4,
      promedio: 4.2
    },
    'Español': {
      icono: 'Aa',
      tareasPublicadas: 3,
      promedio: 4.5
    },
    'Biología': {
      icono: '♧',
      tareasPublicadas: 2,
      promedio: 4.0
    },
    'Estadística': {
      icono: '％',
      tareasPublicadas: 3,
      promedio: 3.9
    },
    'Religión': {
      icono: '✧',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Ética': {
      icono: '◇',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Cátedra de paz': {
      icono: '☮',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Sociales': {
      icono: '◎',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Artística': {
      icono: '✎',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Lectoescritura': {
      icono: 'Aa',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Historia': {
      icono: '⌛',
      tareasPublicadas: 0,
      promedio: 0
    },
    'Geografía': {
      icono: '🌎',
      tareasPublicadas: 0,
      promedio: 0
    }
  };


  get materias(): Materia[] {


    if (!this.documentoProfesor || !this.gradoSeleccionado) {
      return [];
    }

    const clases = this.clasesProfesor.filter(clase =>
      this.normalizarTexto(clase.grado) === this.normalizarTexto(this.gradoSeleccionado) &&
      (!this.grupoSeleccionado || clase.grupo === this.grupoSeleccionado));
    const materiasUnicas = [...new Set(clases.map(clase => clase.asignatura.trim()))];


    return materiasUnicas.map(nombre => {

      const configuracion = this.configuracionMaterias[nombre];
      const clasesMateria = clases.filter(clase => clase.asignatura === nombre);
      const tareas = this.tareasProfesor.filter(tarea => tarea.asignatura === nombre &&
        this.normalizarTexto(tarea.grado) === this.normalizarTexto(this.gradoSeleccionado) &&
        (!this.grupoSeleccionado || tarea.grupo === this.grupoSeleccionado));
      const promedios = clasesMateria.map(clase => clase.promedio).filter((value): value is number => value !== null);

      return {
        nombre,
        descripcion: 'Gestiona notas, actividades y asistencia.',
        icono: configuracion?.icono || '📚',
        estudiantes: Math.max(0, ...clasesMateria.map(clase => clase.estudiantes)),
        tareasPublicadas: tareas.length,
        promedio: promedios.length ? Number((promedios.reduce((a, b) => a + b, 0) / promedios.length).toFixed(1)) : 0
      };

    });

  }


  private normalizarTexto(texto: string): string {

    return texto
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  }


  get totalMaterias(): number {
    return this.materias.length;
  }

  get totalEstudiantes(): number {
    const grupos = new Map(this.clasesProfesor
      .filter(clase => this.normalizarTexto(clase.grado) === this.normalizarTexto(this.gradoSeleccionado) &&
        (!this.grupoSeleccionado || clase.grupo === this.grupoSeleccionado))
      .map(clase => [clase.nombreGrupo, clase.estudiantes] as const));
    return [...grupos.values()].reduce((total, cantidad) => total + cantidad, 0);
  }

  get totalTareas(): number {

    return this.tareasProfesor.filter(tarea =>
      this.normalizarTexto(tarea.grado) === this.normalizarTexto(this.gradoSeleccionado) &&
      (!this.grupoSeleccionado || tarea.grupo === this.grupoSeleccionado)).length;

  }

  get promedioGeneral(): number {

    if (this.materias.length === 0) {
      return 0;
    }

    const suma = this.materias.reduce(
      (total, materia) => total + materia.promedio,
      0
    );

    return Number((suma / this.materias.length).toFixed(2));

  }


  get entregasPorRevisar(): number {
    return this.entregasProfesor.filter(entrega => entrega.estado !== 'Revisada').length;
  }


  anuncios: Anuncio[] = [];


  calificacionesRecientes: Calificacion[] = [];

  estudiantes: Estudiante[] = [];

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private entregaService: EntregaService,
    private profesorApi: ProfesorApiService
  ) {

    const usuarioGuardado = localStorage.getItem('usuarioActual');

    if (usuarioGuardado) {

      try {

        const usuario = JSON.parse(usuarioGuardado);

        this.nombreProfesor = usuario.nombre || 'Profesor';

        this.documentoProfesor = String(
          usuario.documento ?? ''
        ).trim();

      } catch {

        localStorage.removeItem('usuarioActual');

      }

    }

    this.route.queryParams.subscribe(params => {

      let numeroGrado = Number(params['grado']);
      let grupo = String(params['grupo'] || '').toUpperCase();

      if (!numeroGrado) {

        const gradoGuardado = localStorage.getItem('gradoSeleccionado');

        if (gradoGuardado) {

          try {

            const grado = JSON.parse(gradoGuardado);

            numeroGrado = Number(grado.numero);
            grupo ||= String(grado.grupo || '').toUpperCase();

          } catch {

            localStorage.removeItem('gradoSeleccionado');

          }

        }

      }

      if (numeroGrado >= 6 && numeroGrado <= 11) {

        this.gradoNumero = numeroGrado;
        this.grupoSeleccionado = ['A', 'B'].includes(grupo) ? grupo : '';

        this.gradoSeleccionado =
          this.obtenerNombreGrado(numeroGrado);

        this.cargarDatosProfesor();


        console.log('========== MIS MATERIAS ==========');
        console.log('Profesor:', this.nombreProfesor);
        console.log('Documento:', this.documentoProfesor);
        console.log('Grado seleccionado:', this.gradoSeleccionado);
        console.log('Grupo seleccionado:', this.grupoSeleccionado);
        console.log('Materias asignadas:', this.materias);
        console.log('==================================');

      } else {

        this.gradoNumero = 0;
        this.gradoSeleccionado = '';
        this.grupoSeleccionado = '';

        this.router.navigate(['/profesor/inicio']);

      }

    });

  }

  private cargarDatosProfesor(): void {
    this.profesorApi.clases(this.gradoSeleccionado, this.grupoSeleccionado).subscribe({
      next: clases => {
        this.clasesProfesor = clases;
      },
      error: error => console.error('No se pudieron cargar las materias:', error)
    });
    this.profesorApi.estudiantes(this.gradoSeleccionado, this.grupoSeleccionado).subscribe({
      next: estudiantes => this.estudiantes = estudiantes.map(estudiante => ({
        id: estudiante.id, nombre: estudiante.nombre, grado: estudiante.grado
      })),
      error: error => console.error('No se pudieron cargar los estudiantes:', error)
    });
    this.profesorApi.tareas().subscribe({
      next: tareas => this.tareasProfesor = tareas,
      error: error => console.error('No se pudieron cargar las tareas:', error)
    });
    this.profesorApi.entregas().subscribe({
      next: entregas => {
        this.entregasProfesor = entregas.filter(item => this.normalizarTexto(item.grado) === this.normalizarTexto(this.gradoSeleccionado));
        this.calificacionesRecientes = this.entregasProfesor.filter(item => item.calificacion !== null)
          .slice(0, 6).map(item => ({ id: item.id, estudiante: item.nombreEstudiante, asignatura: item.asignatura, nota: item.calificacion || 0 }));
      },
      error: error => console.error('No se pudieron cargar las entregas:', error)
    });
    this.profesorApi.anuncios().subscribe({
      next: anuncios => this.anuncios = [...new Map(anuncios
        .filter(item => this.normalizarTexto(item.grado) === this.normalizarTexto(this.gradoSeleccionado))
        .map(item => [item.id, ({
        id: item.id, titulo: item.titulo, mensaje: item.mensaje,
        asignatura: item.asignatura, fecha: new Date(item.fecha).toLocaleDateString('es-CO')
      })] as const)).values()],
      error: error => console.error('No se pudieron cargar los anuncios:', error)
    });
  }


  obtenerNombreGrado(numero: number): string {

    const nombres: Record<number, string> = {
      6: 'Sexto',
      7: 'Séptimo',
      8: 'Octavo',
      9: 'Noveno',
      10: 'Décimo',
      11: 'Undécimo'
    };

    return nombres[numero] || '';

  }


  seleccionarMateria(nombreMateria: string): void {

    this.mostrarMaterias = false;
    this.mostrarMasOpciones = false;

    this.materiaSeleccionada = nombreMateria;

    localStorage.setItem('materiaSeleccionada', nombreMateria);

    localStorage.setItem(
      'gradoSeleccionado',
      JSON.stringify({
        numero: this.gradoNumero,
        nombre: this.gradoSeleccionado,
        grupo: this.grupoSeleccionado
      })
    );

    this.router.navigate(['/profesor/inicio'], {

      queryParams: {
        grado: this.gradoNumero,
        grupo: this.grupoSeleccionado || undefined,
        materia: nombreMateria
      }

    });

  }


  obtenerAnunciosPorMateria(nombreMateria: string): Anuncio[] {

    return this.anuncios.filter(
      anuncio => anuncio.asignatura === nombreMateria
    );

  }


  obtenerCalificacionesPorMateria(
    nombreMateria: string
  ): Calificacion[] {

    return this.calificacionesRecientes.filter(
      calificacion => calificacion.asignatura === nombreMateria
    );

  }


  cerrarSesion(): void {

    localStorage.removeItem('accessToken');
    localStorage.removeItem('usuarioActual');
    localStorage.removeItem('gradoSeleccionado');
    localStorage.removeItem('materiaSeleccionada');

    this.router.navigate(['/']);

  }

}
