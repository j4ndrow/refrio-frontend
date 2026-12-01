import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { Component, computed, DestroyRef, effect, untracked, ElementRef, inject, signal, ViewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IamStore } from '../../../../iam/application/iam.store';
import { finalize } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { OperationsStore } from '../../../../operations/application/operations.store';
import { OperationalMonitoringService } from '../../../../events/application/operational-monitoring.service';
import {
  Allocation,
  statusLabels,
  nextStatus,
} from '../../../../operations/domain/operations.rules';

interface LocationCandidate {
  latitude: number;
  longitude: number;
  label: string;
}
interface SavedLocation extends LocationCandidate {
  source: 'MANUAL';
  updatedAt: string;
}
interface LeafletMarker {
  addTo(map: LeafletMap): LeafletMarker;
}
interface LeafletMap {
  setView(point: [number, number], zoom: number): LeafletMap;
  on(event: 'click', handler: (event: { latlng: { lat: number; lng: number } }) => void): LeafletMap;
  removeLayer(marker: LeafletMarker): void;
  remove(): void;
}
interface LeafletApi {
  map(element: HTMLElement): LeafletMap;
  tileLayer(url: string, options: { maxZoom: number; attribution: string }): { addTo(map: LeafletMap): unknown };
  circleMarker(point: [number, number], options: Record<string, unknown>): LeafletMarker;
}
declare const L: LeafletApi | undefined;

@Component({
  selector: 'app-shipment-detail',
  standalone: true,
  imports: [TranslatePipe, RouterLink, FormsModule, DatePipe, DecimalPipe],
  templateUrl: './shipment-detail.html',
  styleUrl: './shipment-detail.css',
})
export class ShipmentDetailComponent {
  ops = inject(OperationsStore);
  private monitoring = inject(OperationalMonitoringService);
  private route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly iam = inject(IamStore);
  id = this.route.snapshot.paramMap.get('id') || '';
  shipment = computed(() => this.ops.shipments().find((s) => s.id === this.id));
  readonly trackingError = signal('');
  readonly isSupervisor = computed(() => this.iam.currentUser()?.role === 'Supervisor');
  readonly canSimulate = computed(() => this.canEditLocation() && ['In Transit','Delayed','Awaiting Receipt'].includes(this.shipment()?.status ?? ''));
  readonly canChangeEta = computed(() => this.canEditLocation() && ['Preparing','In Transit','Delayed'].includes(this.shipment()?.status ?? ''));
  readonly shipmentReadings = computed(() => this.ops.database.data().telemetry.filter(t => t.shipmentId === this.id).slice(-12).reverse());
  etaInput='';etaReason='';operatorUsername='';
  operatorAccounts=signal<{id:string;username:string}[]>([]);
  operatorLoading=signal(false);operatorError=signal(false);
  private operatorEffect=effect(()=>{if(this.isSupervisor())untracked(()=>this.loadOperators());});
  loadOperators(){if(this.operatorLoading())return;this.operatorLoading.set(true);this.operatorError.set(false);this.http.get<{id:string;username:string}[]>(`${environment.serverBasePath}/operator-accounts`).pipe(finalize(()=>this.operatorLoading.set(false))).subscribe({next:rows=>this.operatorAccounts.set(rows),error:()=>this.operatorError.set(true)});}
  cancelReason='';damageReason='';
  cancelShipment(){this.run(async()=>{await this.ops.database.execute<void>('cancelShipment',[this.id,this.cancelReason]);this.cancelReason='';this.success.set('FINAL.CANCEL_DONE');});}
  reportDamage(){this.run(async()=>{await this.ops.database.execute<void>('reportShipmentDamage',[this.id,this.damageReason]);this.damageReason='';this.success.set('FINAL.DAMAGE_DONE');});}
  selectedBatch=signal('');
  thermalSeries=computed(()=>{const readings=this.ops.database.data().telemetry.filter(t=>t.shipmentId===this.id);const batch=this.selectedBatch()||this.shipment()?.allocations?.[0]?.batchId;return readings.filter(r=>r.batchId===batch).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-60);});
  thermalBounds=computed(()=>{const rows=this.thermalSeries();const min=Math.min(...rows.flatMap(r=>[r.value,r.rangeMin??r.value]));const max=Math.max(...rows.flatMap(r=>[r.value,r.rangeMax??r.value]));return {min:Number.isFinite(min)?min-1:0,max:Number.isFinite(max)?max+1:10};});
  chartY(value:number){const {min,max}=this.thermalBounds();return 144-(value-min)/(max-min)*120;}
  chartX(index:number){return 42+index/Math.max(1,this.thermalSeries().length-1)*286;}
  thermalPath=computed(()=>this.thermalSeries().map((r,i)=>`${this.chartX(i)},${this.chartY(r.value)}`).join(' '));
  printCertificate(){const c=this.certificate();if(!c)return;const win=window.open('','_blank','width=760,height=800');if(!win){this.error.set('FINAL.POPUP');return;}win.opener=null;const doc=win.document;doc.title='Refrio - '+c.shipmentId;const heading=doc.createElement('h1');heading.textContent='Refrio — Informe académico de trazabilidad';doc.body.append(heading);const lines=['No acredita inocuidad ni constituye un certificado oficial.',`Despacho: ${c.shipmentId}`,`Producto: ${c.productName}`,`Periodo: ${c.startDate} — ${c.endDate}`,`Lecturas: ${c.samples}`,`Temperatura mínima: ${c.minTemp} °C`,`Temperatura máxima: ${c.maxTemp} °C`,`Temperatura media: ${c.avgTemp} °C`,`Unidades no recibidas: ${c.losses}`,`Origen: ${c.evidenceMode==='SIMULATED'?'Simulado':'Manual o histórico'}`,`Resultado: ${c.thermalOutcome==='DEVIATIONS_RECORDED'?'Desviaciones registradas':c.thermalOutcome==='NO_DEVIATIONS_RECORDED'?'Sin desviaciones en lecturas disponibles':'No evaluado'}`,`Referencia: ${c.qrCode}`];for(const line of lines){const el=doc.createElement('p');el.textContent=line;doc.body.append(el);}doc.body.style.cssText='font:16px system-ui;max-width:680px;margin:48px auto;padding:20px;';win.print();}
  readonly certificate=signal<null|{id:string;shipmentId:string;productName:string;minTemp:number;maxTemp:number;avgTemp:number;samples:number;startDate:string;endDate:string;losses:number;evidenceMode?:string;thermalOutcome?:string;qrCode:string}>(null);
  readonly certificateLoading=signal(false);
  loadCertificate(create=false){
    if(this.certificateLoading())return;
    this.certificateLoading.set(true);this.error.set('');
    const endpoint=`${environment.serverBasePath}/certificates/shipment/${encodeURIComponent(this.id)}`;
    const request=create?this.http.post<NonNullable<ReturnType<typeof this.certificate>>>(endpoint,{}):this.http.get<NonNullable<ReturnType<typeof this.certificate>>>(endpoint);
    request.pipe(finalize(()=>this.certificateLoading.set(false))).subscribe({next:c=>this.certificate.set(c),error:(e:HttpErrorResponse)=>this.error.set(e.error?.detail||'WORKFLOW.CERT_ERROR')});
  }
  downloadCertificate(){
    const c=this.certificate();if(!c)return;
    const content=['Refrio — Informe de trazabilidad académica','No certifica inocuidad ni constituye un certificado oficial.','Despacho: '+c.shipmentId,'Producto: '+c.productName,'Periodo: '+c.startDate+' — '+c.endDate,'Lecturas: '+c.samples,'Temperaturas (°C): min '+c.minTemp+', max '+c.maxTemp+', media '+c.avgTemp,'Unidades no recibidas: '+c.losses,'Origen: '+(c.evidenceMode==='SIMULATED'?'Simulado':'Manual o histórico'),'Resultado: '+(c.thermalOutcome==='DEVIATIONS_RECORDED'?'Desviaciones registradas':c.thermalOutcome==='NO_DEVIATIONS_RECORDED'?'Sin desviaciones en las lecturas disponibles':'No evaluado'),'Referencia: '+c.qrCode].join('\\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='refrio-'+c.shipmentId+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  setShipmentSimulation(mode:'normal'|'risk'|'offline'|'off'|'warming'|'cooling'){
    this.run(async()=>{await this.ops.database.execute<void>('setShipmentSimulation',[this.id,mode]);this.success.set(mode==='off'?'MONITORING.STOPPED':'MONITORING.STARTED');});
  }
  updateEta(){this.run(async()=>{await this.ops.database.execute<void>('updateShipmentEta',[this.id,this.etaInput,this.etaReason]);this.etaReason='';this.success.set('WORKFLOW.ETA_SAVED');});}
  assignOperator(){this.run(async()=>{await this.ops.database.execute<void>('assignShipment',[this.id,this.operatorUsername]);this.operatorUsername='';this.success.set('WORKFLOW.ASSIGNED');});}
  readonly selectedLocation = signal<LocationCandidate | null>(null);
  readonly savingLocation = signal(false);
  readonly mapUnavailable = signal(false);
  readonly locationLabel = signal('');
  private readonly lastSavedLocation = signal<SavedLocation | null>(null);
  private map: LeafletMap | null = null;
  private leaflet: LeafletApi | null = null;
  private marker: LeafletMarker | null = null;
  private drawnPoint: string | null = null;
  latitudeInput: string | number = '';
  longitudeInput: string | number = '';
  readonly position = computed(() => {
    const remote = this.shipment()?.location;
    const recent = this.lastSavedLocation();
    const location = recent && (!remote || recent.updatedAt > remote.updatedAt) ? recent : remote;
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)
        || Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) return null;
    return location;
  });
  readonly canEditLocation = computed(() => {
    const user = this.iam.currentUser();
    const responsible = this.shipment()?.trackingOperatorId;
    if(['Delivered','Rejected','Cancelled'].includes(this.shipment()?.status??''))return false;
    return user?.role === 'Supervisor' ||
      (user?.role === 'Operario' && (!responsible || responsible === String(user.id)));
  });
  private readonly mapPosition = computed(() => {
    const location = this.selectedLocation() || this.position();
    return location ? `${location.latitude},${location.longitude}` : '';
  });
  readonly googlePositionUrl = computed(() => {
    const point = this.mapPosition();
    return point ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: point })}` : '';
  });
  readonly googleSearchUrl = computed(() => {
    const query = this.locationLabel().trim();
    return query ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}` : '';
  });
  readonly googleMapsUrl = computed(() => {
    const parts = (this.shipment()?.route || '').split('→').map(value => value.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) return '';
    return `https://www.google.com/maps/dir/?${new URLSearchParams({
      api: '1', origin: parts[0], destination: parts[1], travelmode: 'driving',
    })}`;
  });
  @ViewChild('shipmentMap')
  set mapElement(reference: ElementRef<HTMLElement> | undefined) {
    if (!reference) {
      this.map?.remove();
      this.map = null;
      this.marker = null;
      this.drawnPoint = null;
      return;
    }
    if (this.map) return;
    if (typeof L === 'undefined' || !L) {
      this.mapUnavailable.set(true);
      return;
    }
    this.leaflet = L;
    this.map = L.map(reference.nativeElement).setView([-12.0464, -77.0428], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.map);
    this.map.on('click', event => {
      if (!this.canEditLocation()) return;
      this.latitudeInput = event.latlng.lat.toFixed(6);
      this.longitudeInput = event.latlng.lng.toFixed(6);
      this.previewCoordinates();
    });
    this.drawMarker(this.mapPosition());
  }
  labels: Record<string, string> = statusLabels;
  nextStatus = nextStatus;
  steps = computed(() => {
    const status = this.shipment()?.status;
    if(status==='Cancelled')return ['Preparing','Cancelled'];
    return [
      'Preparing',
      status === 'Delayed' ? 'Delayed' : 'In Transit',
      'Awaiting Receipt',
      status === 'Rejected' ? 'Rejected' : 'Delivered',
    ];
  });
  incidents = computed(() =>
    this.monitoring.alerts().filter(
      (alert) =>
        alert.aggregateId === this.shipment()?.id &&
        !!alert.aggregateId &&
        (alert.audience === 'ALL' || alert.audience === this.ops.role()),
    ),
  );
  error = signal('');
  success = signal('');
  receiptOpen = signal(false);
  receiptStep = signal(0);
  decision = 'accepted';
  notes = '';
  quantities: Allocation[] = [];
  constructor() {
    effect(() => this.drawMarker(this.mapPosition()));
    inject(DestroyRef).onDestroy(() => this.map?.remove());
  }
  private drawMarker(point: string): void {
    if (!this.map || !this.leaflet || point === this.drawnPoint) return;
    if (this.marker) this.map.removeLayer(this.marker);
    this.marker = null;
    this.drawnPoint = point;
    if (!point) return;
    const [latitude, longitude] = point.split(',').map(Number);
    this.marker = this.leaflet.circleMarker([latitude, longitude], {
      radius: 10, color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
    }).addTo(this.map);
    this.map.setView([latitude, longitude], 13);
  }
  previewCoordinates(): void {
    this.trackingError.set('');
    const latitudeText = String(this.latitudeInput ?? '').trim();
    const longitudeText = String(this.longitudeInput ?? '').trim();
    if (!latitudeText || !longitudeText) {
      this.trackingError.set('TRACKING.COORDINATES_REQUIRED');
      return;
    }
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
        || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      this.trackingError.set('TRACKING.INVALID_COORDINATES');
      return;
    }
    this.selectedLocation.set({ latitude, longitude, label: this.locationLabel().trim() });
  }
  saveLocation(): void {
    const selected = this.selectedLocation();
    if (!selected || this.savingLocation() || !this.canEditLocation()) return;
    const label = this.locationLabel().trim() || `${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}`;
    this.trackingError.set('');
    this.savingLocation.set(true);
    this.http.post<SavedLocation>(
      `${environment.serverBasePath}/v1/operations/shipments/${encodeURIComponent(this.id)}/location`,
      { ...selected, label },
    ).pipe(finalize(() => this.savingLocation.set(false))).subscribe({
      next: saved => {
        this.lastSavedLocation.set(saved);
        this.selectedLocation.set(null);
        this.locationLabel.set('');
        this.latitudeInput = '';
        this.longitudeInput = '';
        this.ops.database.refreshNow();
      },
      error: (error: HttpErrorResponse) => this.trackingError.set(error.error?.detail || 'TRACKING.SAVE_ERROR'),
    });
  }
  batch(id: string) {
    return this.ops.database.data().batches.find((b) => b.id === id);
  }
  product(id: string) {
    return this.ops.database.data().inventory.find((p) => p.id === id)?.name || this.ops.products().find(p=>p.sourceProductId===id||p.id===id)?.name || id;
  }
  eventAt(status: string) {
    return this.shipment()?.timeline?.find((t) => t.status === status)?.at;
  }
  get history() {
    return this.ops.database
      .data()
      .events.filter((e) => e.aggregateId === this.id)
      .slice(0, 12);
  }
  async run(action: () => void | Promise<void>) {
    this.error.set('');
    this.success.set('');
    try {
      await action();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  advance() {
    this.run(async () => {
      await this.ops.advanceShipment(this.id);
      this.success.set('Estado del envío actualizado.');
    });
  }
  startReceipt() {
    this.decision = 'accepted';
    this.notes = '';
    this.quantities = structuredClone(this.shipment()?.allocations || []);
    this.receiptStep.set(0);
    this.receiptOpen.set(true);
    this.error.set('');
  }
  chooseDecision() {
    this.quantities = (this.shipment()?.allocations || []).map((a) => ({
      ...a,
      quantity: this.decision === 'rejected' ? 0 : a.quantity,
    }));
    this.receiptStep.set(0);
  }
  review() {
    this.run(() => {
      if (this.decision !== 'accepted' && !this.notes.trim())
        throw new Error('Indica el motivo antes de continuar.');
      if (
        this.quantities.some(
          (q, i) =>
            !Number.isSafeInteger(Number(q.quantity)) ||
            Number(q.quantity) < 0 ||
            Number(q.quantity) > this.shipment()!.allocations![i].quantity,
        )
      )
        throw new Error('Revisa las cantidades recibidas por lote.');
      this.receiptStep.set(1);
    });
  }
  confirmReceipt() {
    this.run(async () => {
      await this.ops.receiveShipment(
        this.id,
        this.decision,
        this.quantities.map((a) => ({ ...a, quantity: Number(a.quantity) })),
        this.notes,
      );
      this.receiptOpen.set(false);
      this.success.set('Recepción guardada. El inventario y el historial ya están actualizados.');
    });
  }
}

