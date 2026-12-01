import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { TranslationService } from '../../../../shared/services/translation.service';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-forgot-password-form',standalone:true,
  imports: [FormsModule,RouterLink,TranslatePipe],
  templateUrl:'./forgot-password-form.html',styleUrl:'./forgot-password-form.css',
})
export class ForgotPasswordFormComponent {
  private http=inject(HttpClient);
  translationService=inject(TranslationService);
  email='';
  isSubmitting=signal(false);
  success=signal('');
  error=signal('');
  onSubmit():void {
    if(this.isSubmitting())return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())){this.error.set('Ingresa un correo electrónico válido.');return;}
    this.isSubmitting.set(true);this.error.set('');this.success.set('');
    this.http.post<{message:string}>(`${environment.serverBasePath}/password-reset/request`,{email:this.email.trim()})
      .pipe(finalize(()=>this.isSubmitting.set(false)))
      .subscribe({next:r=>this.success.set(r.message),
        error:(e:HttpErrorResponse)=>this.error.set(e.status===503
          ?'No podemos enviar el correo en este momento. Inténtalo más tarde.'
          :'No se pudo solicitar la recuperación. Inténtalo nuevamente.')});
  }
}
