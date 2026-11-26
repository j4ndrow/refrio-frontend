import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';

/** API contract: a SHA-256 checksum is evidence of integrity, NOT a digital signature or PDF. */
export interface CertificateApi {
  id:string;shipmentId:string;batchCode:string;productName:string;
  minTemp:number;maxTemp:number;avgTemp:number;samples:number;
  startDate:string;endDate:string;warehouseName:string;losses:number;
  qrCode:string;digitalSignature:string;signatureType:string;
}

@Injectable({providedIn:'root'})
export class TraceabilityStore {
  private readonly http=inject(HttpClient);
  readonly certificates=signal<CertificateApi[]>([]);
  readonly isLoading=signal(false);
  readonly error=signal<string|null>(null);
  load():void {
    this.isLoading.set(true);this.error.set(null);
    this.http.get<CertificateApi[]>(`${environment.serverBasePath}/certificates`)
      .pipe(finalize(()=>this.isLoading.set(false)))
      .subscribe({next:list=>this.certificates.set(list),
        error:()=>this.error.set('No se pudo consultar certificados en Spring Boot.')});
  }
  findByQr(qrCode:string):CertificateApi|undefined{
    return this.certificates().find(c=>c.qrCode===qrCode);
  }
}
