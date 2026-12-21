import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ORIGIN } from '../../core/auth/auth.config';

export interface ClaseProfesor {
  id: number;
  grado: string;
  grupo: string;
  nombreGrupo: string;
  asignatura: string;
  periodo: string;
  estudiantes: number;
  tareasPublicadas: number;
  promedio: number | null;
}

export interface EstudianteProfesor {
  id: number;
  nombre: string;
  documento: string;
  grado: string;
  grupo: string;
}

export interface TareaApi {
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
  entregas: number;
}

export interface EntregaApi {
  id: number;
  tareaId: number;
  titulo: string;
  asignatura: string;
  grado: string;
  nombreEstudiante: string;
  documentoEstudiante: string;
  nombreArchivo: string;
  fechaEntrega: string;
  estado: string;
  calificacion: number | null;
  retroalimentacion: string | null;
  periodo: string;
  numeroNota: number | null;
}

export interface AnuncioApi {
  id: number;
  titulo: string;
  mensaje: string;
  grado: string;
  asignatura: string;
  fecha: string;
}

export interface EventoApi {
  id: number;
  titulo: string;
  descripcion: string;
  fecha: string;
  tipo: 'tarea' | 'anuncio';
  grado: string;
  asignatura: string;
}

@Injectable({ providedIn: 'root' })
export class ProfesorApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_ORIGIN}/api/profesor`;

  clases(grado?: string, grupo?: string): Observable<ClaseProfesor[]> {
    const params = new URLSearchParams();
    if (grado) params.set('grado', grado);
    if (grupo) params.set('grupo', grupo);
    const query = params.size ? `?${params.toString()}` : '';
    return this.http.get<ClaseProfesor[]>(`${this.base}/clases${query}`);
  }

  estudiantes(grado: string, grupo?: string): Observable<EstudianteProfesor[]> {
    const params = new URLSearchParams({ grado });
    if (grupo) params.set('grupo', grupo);
    return this.http.get<EstudianteProfesor[]>(`${this.base}/estudiantes?${params.toString()}`);
  }

  dashboard(): Observable<{ clases: number; estudiantes: number; tareasPublicadas: number; entregasPendientes: number }> {
    return this.http.get<{ clases: number; estudiantes: number; tareasPublicadas: number; entregasPendientes: number }>(`${this.base}/dashboard`);
  }

  tareas(): Observable<TareaApi[]> {
    return this.http.get<TareaApi[]>(`${this.base}/tareas`);
  }

  crearTarea(datos: Omit<TareaApi, 'id' | 'grupo' | 'nombreArchivo' | 'fechaPublicacion' | 'entregas'> & { permitirEntregasTardias?: boolean; permitirReentregas?: boolean }, archivo?: File | null): Observable<TareaApi> {
    return this.http.post<TareaApi>(`${this.base}/tareas`, this.multipart(datos, archivo));
  }

  actualizarTarea(id: string, datos: Omit<TareaApi, 'id' | 'grupo' | 'nombreArchivo' | 'fechaPublicacion' | 'entregas'> & { permitirEntregasTardias?: boolean; permitirReentregas?: boolean }, archivo?: File | null): Observable<TareaApi> {
    return this.http.put<TareaApi>(`${this.base}/tareas/${id}`, this.multipart(datos, archivo));
  }

  retirarTarea(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/tareas/${id}`);
  }

  archivoTarea(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/tareas/${id}/archivo`, { responseType: 'blob' });
  }

  entregas(): Observable<EntregaApi[]> {
    return this.http.get<EntregaApi[]>(`${this.base}/entregas`);
  }

  archivoEntrega(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/entregas/${id}/archivo`, { responseType: 'blob' });
  }

  calificar(id: string, calificacion: number, retroalimentacion: string): Observable<unknown> {
    return this.http.put(`${this.base}/entregas/${id}/calificacion`, { calificacion, retroalimentacion });
  }

  marcarRevisada(id: string): Observable<unknown> {
    return this.http.put(`${this.base}/entregas/${id}/revision`, {});
  }

  guardarRetroalimentacion(id: string, retroalimentacion: string): Observable<unknown> {
    return this.http.put(`${this.base}/entregas/${id}/retroalimentacion`, { retroalimentacion });
  }

  anuncios(): Observable<AnuncioApi[]> {
    return this.http.get<AnuncioApi[]>(`${this.base}/anuncios`);
  }

  crearAnuncio(claseId: number, titulo: string, mensaje: string): Observable<AnuncioApi> {
    return this.http.post<AnuncioApi>(`${this.base}/anuncios`, { claseId, titulo, mensaje });
  }

  calendario(desde: string, hasta: string): Observable<EventoApi[]> {
    return this.http.get<EventoApi[]>(`${this.base}/calendario?desde=${desde}&hasta=${hasta}`);
  }

  private multipart(datos: object, archivo?: File | null): FormData {
    const form = new FormData();
    form.append('datos', new Blob([JSON.stringify(datos)], { type: 'application/json' }));
    if (archivo) form.append('archivo', archivo, archivo.name);
    return form;
  }
}
