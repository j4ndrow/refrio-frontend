import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../../../environments/environment';

@Component({selector:'app-reset-password-form',standalone:true,imports:[FormsModule,RouterLink],
  template:`<main class="forgot-page"><section class="forgot-card" style="max-width:430px;padding:24px">
    <h1>Restablecer contraseña</h1><p>El enlace es de un solo uso y caduca en 15 minutos.</p>
    @if(success()){<p role="status">{{success()}} <a routerLink="/sign-in">Inicia sesión</a></p>}
    @if(error()){<p role="alert" style="color:#b91c1c">{{error()}}</p>}
    @if(!success()){<form (ngSubmit)="submit()" class="forgot-form">
      <label class="form-group">Nueva contraseña (mínimo 8 caracteres)
        <input type="password" name="newPassword" [(ngModel)]="password" required autocomplete="new-password"></label>
      <label class="form-group">Confirma la nueva contraseña<input type="password" name="confirmation" [(ngModel)]="confirmation" required autocomplete="new-password"></label>
      @if(!token){<p role="alert">Solicita un nuevo enlace de recuperación.</p>}
      <button class="btn-primary" type="submit" [disabled]="loading()||!token">{{loading()?'Guardando...':'Cambiar contraseña'}}</button>
    </form>}
  </section></main>`,styleUrl:'../forgot-password-form/forgot-password-form.css'})
export class ResetPasswordFormComponent {
  private readonly http=inject(HttpClient);
  private readonly route=inject(ActivatedRoute);
  readonly token=this.route.snapshot.queryParamMap.get('token')??'';
  password='';confirmation='';loading=signal(false);success=signal('');error=signal('');
  submit():void {
    if(this.loading()||!this.token)return;
    if(this.password.length<8){this.error.set('Usa al menos 8 caracteres.');return;}
    if(new TextEncoder().encode(this.password).length>72){this.error.set('La contraseña es demasiado larga. Elige una más corta.');return;}
    if(this.password!==this.confirmation){this.error.set('Las contraseñas no coinciden.');return;}
    this.loading.set(true);this.error.set('');
    this.http.post<{message:string}>(`${environment.serverBasePath}/password-reset/confirm`,
      {token:this.token,newPassword:this.password}).pipe(finalize(()=>this.loading.set(false)))
      .subscribe({next:r=>{this.password='';this.confirmation='';this.success.set(r.message)},
        error:(e:HttpErrorResponse)=>this.error.set(e.error?.detail||'Enlace caducado o no válido.')});
  }
}
