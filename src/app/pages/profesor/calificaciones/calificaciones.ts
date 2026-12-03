
import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import {
  Entrega,
  EntregaService,
  PeriodoAcademico,
  PERIODOS_ACADEMICOS
} from '../../services/entrega.service';
import { ClaseProfesor, ProfesorApiService } from '../../services/profesor-api.service';


interface FilaCalificacion {
  documentoEstudiante: string;
  nombreEstudiante: string;
  asignatura: string;
  grado: string;
  notas: Record<PeriodoAcademico, (number | null)[]>;
  promedios: Record<PeriodoAcademico, number | null>;
}


@Component({
  selector: 'app-calificaciones-profesor',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './calificaciones.html',
  styleUrl: './calificaciones.css'
})
export class Calificaciones {

  nombreProfesor = 'Profesor';

  profesorDocumento = '';

  readonly periodos = PERIODOS_ACADEMICOS;

  materiaSeleccionada = 'Todas';

  entregas: Entrega[] = [];
  clases: ClaseProfesor[] = [];


  mostrarMasOpciones = false;

  alternarOpciones(): void {
    this.mostrarMasOpciones = !this.mostrarMasOpciones;
  }

  constructor(
    public entregaService: EntregaService,
    private router: Router,
    private profesorApi: ProfesorApiService
  ) {


    const usuarioGuardado = localStorage.getItem('usuarioActual');

    if (usuarioGuardado) {

      try {

        const usuario = JSON.parse(usuarioGuardado);

        this.nombreProfesor = usuario.nombre || 'Profesor';

        this.profesorDocumento = usuario.documento || '';

      } catch (error) {

        console.error(
          'Error al recuperar el profesor:',
          error
        );

      }

    }

    this.entregaService.entregas$.subscribe(entregas => this.entregas = [...entregas]);
    this.profesorApi.clases().subscribe({
      next: clases => {
        this.clases = clases;
      },
      error: error => console.error('No se pudieron cargar las materias:', error)
    });
    this.profesorApi.entregas().subscribe({
      next: entregas => this.entregaService.establecerEntregasProfesor(entregas.map(entrega => ({
        id: String(entrega.id), tareaId: String(entrega.tareaId), titulo: entrega.titulo,
        asignatura: entrega.asignatura, fechaTarea: '', nombreEstudiante: entrega.nombreEstudiante,
        documentoEstudiante: entrega.documentoEstudiante, grado: entrega.grado,
        profesorDocumento: this.profesorDocumento, nombreArchivo: entrega.nombreArchivo,
        fechaEntrega: entrega.fechaEntrega,
        estado: entrega.estado === 'Revisada' ? 'Revisada' : 'Pendiente de revisión',
        calificacion: entrega.calificacion, retroalimentacion: entrega.retroalimentacion || '',
        periodo: entrega.periodo as PeriodoAcademico, numeroNota: entrega.numeroNota
      }))),
      error: error => console.error('No se pudieron cargar las calificaciones:', error)
    });

  }

  get materias(): string[] {

    return [...new Set(this.clases.map(clase => clase.asignatura))];

  }


  get filas(): FilaCalificacion[] {

    const calificadas = this.entregas

      .filter(entrega =>

        entrega.profesorDocumento === this.profesorDocumento &&

        entrega.calificacion !== null &&

        entrega.calificacion !== undefined &&

        (
          this.materiaSeleccionada === 'Todas' ||

          this.normalizarTexto(entrega.asignatura) ===
          this.normalizarTexto(this.materiaSeleccionada)
        )

      )

      .sort((a, b) => {

        return new Date(a.fechaEntrega).getTime() -
          new Date(b.fechaEntrega).getTime();

      });

    const grupos = new Map<string, FilaCalificacion>();

    calificadas.forEach(entrega => {

      const llave = [

        entrega.documentoEstudiante,

        this.normalizarTexto(entrega.asignatura),

        this.normalizarTexto(entrega.grado)

      ].join('|');

      if (!grupos.has(llave)) {

        grupos.set(llave, {

          documentoEstudiante: entrega.documentoEstudiante,

          nombreEstudiante: entrega.nombreEstudiante,

          asignatura: entrega.asignatura,

          grado: entrega.grado,

          notas: {

            'Primer periodo': [null, null, null, null],

            'Segundo periodo': [null, null, null, null],

            'Tercer periodo': [null, null, null, null],

            'Cuarto periodo': [null, null, null, null]

          },

          promedios: {

            'Primer periodo': null,

            'Segundo periodo': null,

            'Tercer periodo': null,

            'Cuarto periodo': null

          }

        });

      }

      const fila = grupos.get(llave)!;

      const periodo = this.normalizarPeriodo(entrega.periodo);

      const notasPeriodo = fila.notas[periodo];

      let indice = -1;

      const numeroNota = Number(entrega.numeroNota);

      if (
        Number.isInteger(numeroNota) &&
        numeroNota >= 1 &&
        numeroNota <= 4 &&
        notasPeriodo[numeroNota - 1] === null
      ) {

        indice = numeroNota - 1;

      } else {

        indice = notasPeriodo.findIndex(nota => nota === null);

      }

      if (indice !== -1) {

        fila.notas[periodo][indice] = Number(entrega.calificacion);

      }

    });


    grupos.forEach(fila => {

      this.periodos.forEach(periodo => {

        const notas = fila.notas[periodo].filter(

          (nota): nota is number => nota !== null

        );

        if (notas.length > 0) {

          const suma = notas.reduce(

            (total, nota) => total + nota,

            0

          );

          fila.promedios[periodo] = Math.round(

            (suma / notas.length) * 10

          ) / 10;

        } else {

          fila.promedios[periodo] = null;

        }

      });

    });


    return Array.from(grupos.values()).sort((a, b) =>

      a.nombreEstudiante.localeCompare(b.nombreEstudiante)

    );

  }

  normalizarPeriodo(periodo?: string): PeriodoAcademico {

    return this.periodos.includes(periodo as PeriodoAcademico)

      ? periodo as PeriodoAcademico

      : 'Primer periodo';

  }


  normalizarTexto(texto: string): string {

    return String(texto || '')

      .trim()

      .toLowerCase()

      .normalize('NFD')

      .replace(/[\u0300-\u036f]/g, '');

  }


  formatoNota(nota: number | null): string {

    return nota === null

      ? '—'

      : nota.toFixed(1);

  }


  cerrarSesion(): void {

    localStorage.removeItem('usuarioActual');

    this.router.navigate(['/']);

  }

}
