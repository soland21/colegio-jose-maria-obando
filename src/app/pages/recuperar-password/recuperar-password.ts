import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_ORIGIN } from '../../core/auth/auth.config';

@Component({
  selector: 'app-recuperar-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './recuperar-password.html',
  styleUrl: './recuperar-password.css'
})
export class RecuperarPassword {

  private fb = inject(FormBuilder);
  private http = inject(HttpClient);

  formulario = this.fb.group({
    documento: ['', Validators.required]
  });

  mensaje = '';
  cargando = false;

  enviarSolicitud() {

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.cargando = true;
    this.mensaje = '';
    this.http.post(`${API_ORIGIN}/api/auth/forgot-password`, {
      documento: this.formulario.controls.documento.value?.trim()
    }).subscribe({
      next: () => {
        this.mensaje = 'Si el documento corresponde a una cuenta registrada, recibirás instrucciones en el correo asociado.';
        this.cargando = false;
      },
      error: () => {
        this.mensaje = 'No fue posible procesar la solicitud. Intenta nuevamente más tarde.';
        this.cargando = false;
      }
    });
  }

}
