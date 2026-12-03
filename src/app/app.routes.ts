
import { Routes } from '@angular/router';

import { Login } from './pages/login/login';
import { RecuperarPassword } from './pages/recuperar-password/recuperar-password';

import { Dashboard } from './pages/estudiante/dashboard/dashboard';
import { Dashboard as DashboardProfesor } from './pages/profesor/dashboard/dashboard';

import { MisMaterias } from './pages/profesor/mis-materias/mis-materias';
import { SeleccionarGrado } from './pages/profesor/seleccionar-grado/seleccionar-grado';

import { Calificaciones } from './pages/profesor/calificaciones/calificaciones';
import { Calendario } from './pages/profesor/calendario/calendario';
import { LayoutProfesor } from './pages/profesor/layout-profesor/layout-profesor';
import { authGuard, roleGuard } from './core/auth/auth.guards';

export const routes: Routes = [

  {
    path: '',
    component: Login
  },

  {
    path: 'recuperar-password',
    component: RecuperarPassword
  },

  {
    path: 'estudiante/inicio',
    component: Dashboard,
    canActivate: [authGuard, roleGuard],
    data: { roles: ['estudiante'] }
  },

  {
    path: 'profesor',
    component: LayoutProfesor,
    canActivate: [authGuard, roleGuard],
    data: { roles: ['profesor'] },
    children: [
      { path: 'inicio', component: DashboardProfesor },
      { path: 'materias', component: MisMaterias },
      { path: 'seleccionar-grado', component: SeleccionarGrado },
      { path: 'calificaciones', component: Calificaciones },
      { path: 'calendario', component: Calendario },
      { path: '', pathMatch: 'full', redirectTo: 'inicio' }
    ]
  },

  {
    path: '**',
    redirectTo: ''
  }

];
