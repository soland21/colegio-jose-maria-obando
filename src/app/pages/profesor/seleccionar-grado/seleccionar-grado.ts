
import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ProfesorApiService } from '../../services/profesor-api.service';

interface Grado {
  nombre: string;
  numero: number;
  descripcion: string;
}

interface UsuarioActual {
  documento: string;
  nombre: string;
  rol: 'profesor' | 'estudiante';
}

@Component({
  selector: 'app-seleccionar-grado',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './seleccionar-grado.html',
  styleUrl: './seleccionar-grado.css'
})
export class SeleccionarGrado implements OnInit {

  private router = inject(Router);
  private profesorApi = inject(ProfesorApiService);

  nombreProfesor = '';
  profesorDocumento = '';

  ngOnInit(): void {
    this.cargarProfesor();
    this.profesorApi.clases().subscribe({
      next: clases => {
        const nombres = [...new Set(clases.map(clase => clase.grado))];
        this.grados = nombres.map(nombre => ({
          nombre,
          numero: Number(nombre.match(/\d+/)?.[0] || this.numeroGrado(nombre)),
          descripcion: `Seleccionar grado ${nombre.toLowerCase()}`
        })).filter(grado => grado.numero > 0).sort((a, b) => a.numero - b.numero);
      },
      error: error => {
        console.error('No se pudieron cargar los grados asignados:', error);
        this.grados = [];
      }
    });
  }

  private numeroGrado(nombre: string): number {
    const numeros: Record<string, number> = {
      sexto: 6, séptimo: 7, septimo: 7, octavo: 8, noveno: 9,
      décimo: 10, decimo: 10, undécimo: 11, undecimo: 11
    };
    return numeros[nombre.trim().toLocaleLowerCase('es')] || 0;
  }


  cargarProfesor(): void {

    const usuarioGuardado = localStorage.getItem('usuarioActual');

    if (!usuarioGuardado) {
      this.router.navigate(['/']);
      return;
    }

    try {

      const usuario: UsuarioActual = JSON.parse(usuarioGuardado);

      if (usuario.rol !== 'profesor') {
        this.router.navigate(['/']);
        return;
      }

      this.nombreProfesor = usuario.nombre;
      this.profesorDocumento = String(usuario.documento);

    } catch (error) {

      console.error('Error al recuperar el usuario:', error);
      this.router.navigate(['/']);

    }
  }


  grados: Grado[] = [];


  seleccionarGrado(grado: Grado): void {


    localStorage.setItem(
      'gradoSeleccionado',
      JSON.stringify(grado)
    );

    this.router.navigate(['/profesor/materias'], {
      queryParams: {
        grado: grado.numero
      }
    });

  }

  cerrarSesion(): void {

    localStorage.removeItem('accessToken');
    localStorage.removeItem('usuarioActual');
    localStorage.removeItem('gradoSeleccionado');

    this.router.navigate(['/']);

  }

}
