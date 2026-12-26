import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { API_ORIGIN } from '../../core/auth/auth.config';

@Component({
  selector: 'app-nueva-contrasena',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './nueva-contrasena.html',
  styleUrl: './nueva-contrasena.css'
})
export class NuevaContrasena {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);

  token = this.route.snapshot.queryParamMap.get('token') ?? '';
  tokenValido = signal(!!this.token);
  completado = signal(false);
  guardando = signal(false);
  mensaje = signal('');

  formulario = this.fb.group({
    nueva: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(64)]],
    confirmar: ['', Validators.required]
  });

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const { nueva, confirmar } = this.formulario.getRawValue();
    if (nueva !== confirmar) {
      this.mensaje.set('Las contraseñas no coinciden.');
      return;
    }

    this.guardando.set(true);
    this.mensaje.set('');
    this.http.post(`${API_ORIGIN}/api/auth/reset-password`, {
      token: this.token,
      newPassword: nueva
    }).subscribe({
      next: () => {
        this.mensaje.set('Tu contraseña fue actualizada. Ya puedes iniciar sesión.');
        this.completado.set(true);
        this.tokenValido.set(false);
        this.guardando.set(false);
      },
      error: (error) => {
        this.mensaje.set(error.error?.message ?? 'No fue posible cambiar la contraseña. Solicita un enlace nuevo e intenta otra vez.');
        if (error.status === 400 || error.status === 401) this.tokenValido.set(false);
        this.guardando.set(false);
      }
    });
  }
}
