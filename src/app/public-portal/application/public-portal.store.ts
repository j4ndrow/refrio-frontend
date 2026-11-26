import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LeadSubmission {
  companyName:string;contactName:string;email:string;
  phone:string;interestedPlan:string;notes:string;
}
export interface LeadResult extends LeadSubmission {id:string;status:string;submittedAt:string;}

@Injectable({providedIn:'root'})
export class PublicPortalStore {
  private readonly http=inject(HttpClient);
  leads=signal<LeadResult[]>([]);
  isLoading=signal(false);
  error=signal<string|null>(null);
  successMessage=signal<string|null>(null);
  submitLead(lead:LeadSubmission):void {
    this.isLoading.set(true);this.error.set(null);this.successMessage.set(null);
    this.http.post<LeadResult>(`${environment.serverBasePath}/leads`,lead)
      .pipe(finalize(()=>this.isLoading.set(false))).subscribe({
      next:item=>{this.leads.update(list=>[item,...list]);this.successMessage.set('Solicitud registrada con código '+item.id);},
      error:(e:HttpErrorResponse)=>this.error.set(e.error?.detail||e.error?.message||'No fue posible registrar la solicitud.')
    });
  }
}
