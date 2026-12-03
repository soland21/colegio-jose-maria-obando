import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ORIGIN } from '../../core/auth/auth.config';

export interface ClaseEstudianteApi {
  id: number;
  grado: string;
  grupo: string;
  nombreGrupo: string;
  asignatura: string;
  periodo: string;
  nombreProfesor: string;
}

export interface TareaEstudianteApi {
  id: number;
  claseId: number;
  titulo: string;
  contenido: string;
  asignatura: string;
  grado: string;
  grupo: string;
  fechaEntrega: string;
  periodo: string;
  nombreArchivo: string;
  fechaPublicacion: string;
  nombreProfesor: string;
  estadoEntrega: 'submitted' | 'reviewed' | null;
  fechaEntregaAlumno: string | null;
  nombreArchivoEntrega: string;
  calificacion: number | null;
  retroalimentacion: string | null;
}

export interface AnuncioEstudianteApi {
  id: number;
  titulo: string;
  mensaje: string;
  grado: string;
  grupo: string;
  nombreProfesor: string;
  fecha: string;
}

export interface EntregaEstudianteApi {
  id: number;
  tareaId: number;
  titulo: string;
  asignatura: string;
  grado: string;
  grupo: string;
  fechaEntrega: string;
  estado: string;
  calificacion: number | null;
  retroalimentacion: string | null;
  periodo: string;
  nombreArchivo: string;
}

@Injectable({ providedIn: 'root' })
export class EstudianteApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_ORIGIN}/api/estudiante`;

  clases(): Observable<ClaseEstudianteApi[]> {
    return this.http.get<ClaseEstudianteApi[]>(`${this.base}/clases`);
  }

  tareas(): Observable<TareaEstudianteApi[]> {
    return this.http.get<TareaEstudianteApi[]>(`${this.base}/tareas`);
  }

  entregas(): Observable<EntregaEstudianteApi[]> {
    return this.http.get<EntregaEstudianteApi[]>(`${this.base}/entregas`);
  }

  anuncios(): Observable<AnuncioEstudianteApi[]> {
    return this.http.get<AnuncioEstudianteApi[]>(`${this.base}/anuncios`);
  }

  entregar(tareaId: number, archivo: File | null, respuesta = ''): Observable<EntregaEstudianteApi> {
    const form = new FormData();
    if (archivo) form.append('archivo', archivo, archivo.name);
    if (respuesta.trim()) form.append('respuesta', respuesta.trim());
    return this.http.post<EntregaEstudianteApi>(`${this.base}/tareas/${tareaId}/entregas`, form);
  }

  archivoTarea(tareaId: number): Observable<Blob> {
    return this.http.get(`${this.base}/tareas/${tareaId}/archivo`, { responseType: 'blob' });
  }

  archivoEntrega(entregaId: number): Observable<Blob> {
    return this.http.get(`${this.base}/entregas/${entregaId}/archivo`, { responseType: 'blob' });
  }
}
