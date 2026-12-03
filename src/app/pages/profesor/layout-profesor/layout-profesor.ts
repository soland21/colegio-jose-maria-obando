import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, Subscription } from 'rxjs';

interface DatosBienvenida {
  etiqueta: string;
  titulo: string;
  descripcion: string;
}

@Component({
  selector: 'app-layout-profesor',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './layout-profesor.html',
  styleUrl: './layout-profesor.css'
})
export class LayoutProfesor implements OnInit, OnDestroy {
  nombreProfesor = 'Profesor';
  datosBienvenida: DatosBienvenida = {
    etiqueta: 'PLATAFORMA DOCENTE',
    titulo: 'Bienvenido',
    descripcion: 'Gestiona tus herramientas académicas desde un solo lugar.'
  };

  private navegacion?: Subscription;
  private readonly bienvenidas: Record<string, DatosBienvenida> = {
    inicio: { etiqueta: 'PLATAFORMA DOCENTE', titulo: '¡Bienvenido!', descripcion: 'Selecciona el grado con el que deseas trabajar para acceder a tus herramientas académicas.' },
    materias: { etiqueta: 'GESTIÓN ACADÉMICA', titulo: 'Mis materias', descripcion: 'Consulta tus materias asignadas y acompaña el avance de tus estudiantes.' },
    'seleccionar-grado': { etiqueta: 'GESTIÓN ACADÉMICA', titulo: 'Seleccionar grado', descripcion: 'Elige el grado que deseas gestionar.' },
    calificaciones: { etiqueta: 'PANEL DEL DOCENTE', titulo: 'Calificaciones', descripcion: 'Consulta las notas y los promedios de tus estudiantes organizados por periodo académico.' },
    calendario: { etiqueta: 'ORGANIZACIÓN ACADÉMICA', titulo: 'Mi calendario', descripcion: 'Consulta las fechas de entrega de tus tareas y las publicaciones realizadas a tus estudiantes.' }
  };

  constructor(private router: Router, private route: ActivatedRoute) {
    try {
      const usuario = JSON.parse(localStorage.getItem('usuarioActual') || '{}');
      this.nombreProfesor = usuario.nombre || 'Profesor';
    } catch {
      this.nombreProfesor = 'Profesor';
    }
  }

  ngOnInit(): void {
    this.actualizarBienvenida();
    this.navegacion = this.router.events
      .pipe(filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd))
      .subscribe(() => this.actualizarBienvenida());
  }

  ngOnDestroy(): void {
    this.navegacion?.unsubscribe();
  }

  cerrarSesion(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('usuarioActual');
    this.router.navigate(['/']);
  }

  private actualizarBienvenida(): void {
    let ruta = this.route;
    while (ruta.firstChild) ruta = ruta.firstChild;
    const segmento = ruta.snapshot.url[0]?.path || 'inicio';
    this.datosBienvenida = this.bienvenidas[segmento] || this.bienvenidas['inicio'];
    if (this.datosBienvenida.titulo === '¡Bienvenido!') {
      this.datosBienvenida = { ...this.datosBienvenida, titulo: `¡Bienvenido, ${this.nombreProfesor}!` };
    }
  }
}
