import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '../../../pipes/translate.pipe';
import { IamStore } from '../../../../iam/application/iam.store';
import { SignInAssembler } from '../../../../iam/infrastructure/sign-in-assembler';
import { UsersResponse } from '../../../../iam/infrastructure/users-response';
import { environment } from '../../../../../environments/environment';
import { finalize } from 'rxjs';
import { RouterLink } from '@angular/router';

@Component({selector:'app-settings',standalone:true,imports:[FormsModule,TranslatePipe,RouterLink],
  template:`<div class="flow-page"><header><h1>{{'SETTINGS.TITLE'|translate}}</h1>
    <p>Los cambios de perfil se guardan en el backend Refrio.</p></header>
    @if(error()){<p class="flow-error" role="alert">{{error()|translate}}</p>}
    @if(success()){<p class="flow-success" role="status">{{success()|translate}}</p>}
    <section class="flow-card">
      <h2>{{'PLANS.CURRENT_TITLE'|translate}}</h2>
      <p>{{'PLANS.CURRENT_LABEL'|translate}}: <strong>{{iam.currentUser()?.subscriptionPlan || 'Basico'}}</strong></p>
      <a class="btn-primary" routerLink="/plans" style="display:inline-flex;width:auto;margin-top:12px;text-decoration:none">
        {{'PLANS.VIEW_PLANS'|translate}}
      </a>
    </section>
    <section class="flow-card"><h2>Perfil personal</h2>
      <p>Usuario: <strong>{{iam.currentUser()?.username}}</strong> · Rol: {{iam.currentUser()?.role}}</p>
      <form (ngSubmit)="save()" style="display:grid;gap:14px;max-width:520px">
        <label class="flow-field">Nombres<input type="text" name="firstName" [(ngModel)]="form.firstName" maxlength="120" required></label>
        <label class="flow-field">Apellidos<input type="text" name="lastName" [(ngModel)]="form.lastName" maxlength="120" required></label>
        <label class="flow-field">Correo<input type="email" name="email" [(ngModel)]="form.email" maxlength="254" required></label>
        <label class="flow-field">Sede<input type="text" name="sede" [(ngModel)]="form.sede" maxlength="160"></label>
        <p class="flow-hint">El rol y el plan no se modifican desde este formulario.</p>
        <button class="btn-primary" type="submit" [disabled]="saving()||!iam.currentUser()">{{saving()?'Guardando...':'Guardar perfil'}}</button>
      </form></section>
    <section class="flow-card"><h2>{{'WORKFLOW.PASSWORD_CHANGE'|translate}}</h2>
      <form (ngSubmit)="changePassword()" style="display:grid;gap:14px;max-width:520px">
        <label class="flow-field">{{'WORKFLOW.CURRENT_PASSWORD'|translate}}<input type="password" name="current" [(ngModel)]="passwordForm.currentPassword" autocomplete="current-password" required></label>
        <label class="flow-field">{{'WORKFLOW.NEW_PASSWORD'|translate}}<input type="password" name="newPassword" [(ngModel)]="passwordForm.newPassword" autocomplete="new-password" required></label>
        <p class="flow-hint">{{'WORKFLOW.PASSWORD_SHORT'|translate}}</p>
        <label class="flow-field">{{'WORKFLOW.CONFIRM_PASSWORD'|translate}}<input type="password" name="confirmPassword" [(ngModel)]="confirmation" autocomplete="new-password" required></label>
        <button class="btn-primary" type="submit" [disabled]="savingPassword()">{{'WORKFLOW.PASSWORD_CHANGE'|translate}}</button>
      </form></section></div>`})
export class SettingsComponent {
  readonly iam=inject(IamStore);
  private readonly http=inject(HttpClient);
  private readonly assembler=inject(SignInAssembler);
  readonly saving=signal(false);readonly error=signal('');readonly success=signal('');
  readonly savingPassword=signal(false);
  passwordForm={currentPassword:'',newPassword:''};confirmation='';
  changePassword():void {
    if(this.savingPassword())return;
    this.error.set('');this.success.set('');
    if(this.passwordForm.newPassword.length<8){this.error.set('WORKFLOW.PASSWORD_SHORT');return;}
    if(new TextEncoder().encode(this.passwordForm.newPassword).length>72){this.error.set('WORKFLOW.PASSWORD_LONG');return;}
    if(this.passwordForm.newPassword!==this.confirmation){this.error.set('WORKFLOW.PASSWORD_MATCH');return;}
    this.savingPassword.set(true);
    this.http.post(`${environment.serverBasePath}/v1/iam/users/me/password`,this.passwordForm).pipe(finalize(()=>this.savingPassword.set(false))).subscribe({next:()=>{this.passwordForm={currentPassword:'',newPassword:''};this.confirmation='';this.success.set('WORKFLOW.PASSWORD_CHANGED');},error:(e:HttpErrorResponse)=>this.error.set(e.error?.detail||'WORKFLOW.PASSWORD_FAIL')});
  }
  form={firstName:'',lastName:'',email:'',sede:''};
  constructor(){effect(()=>{
    const user=this.iam.currentUser();if(!user)return;
    this.form={firstName:user.firstName,lastName:user.lastName,email:user.email,sede:user.sede};
  });}
  save():void {
    if(this.saving()||!this.form.email||!this.form.firstName||!this.form.lastName)return;
    this.error.set('');this.success.set('');this.saving.set(true);
    this.http.patch<UsersResponse>(`${environment.serverBasePath}/v1/iam/users/me`,this.form)
      .pipe(finalize(()=>this.saving.set(false))).subscribe({
      next:user=>{this.iam.currentUser.set(this.assembler.toEntityFromResponse(user));this.success.set('Perfil actualizado correctamente.');},
      error:(e:HttpErrorResponse)=>this.error.set(e.error?.detail||'No se pudo guardar el perfil.')
    });
  }
}
