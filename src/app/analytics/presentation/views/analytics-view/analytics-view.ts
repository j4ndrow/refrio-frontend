import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OperationsStore } from '../../../../operations/application/operations.store';
import { statusLabels, type ShipmentStatus } from '../../../../operations/domain/operations.rules';

const statusColors: Record<ShipmentStatus, string> = {
  Preparing: '#64748b',
  'In Transit': '#2563eb',
  Delayed: '#b45309',
  'Awaiting Receipt': '#7c3aed',
  Delivered: '#047857',
  Rejected: '#b91c1c',
  Cancelled: '#64748b',
};
@Component({
  selector: 'app-analytics-view',
  standalone: true,
  imports: [TranslatePipe, RouterLink],
  templateUrl: './analytics-view.html',
  styleUrl: './analytics-view.css',
})
export class AnalyticsViewComponent {
  ops = inject(OperationsStore);
  damageReports=computed(()=>this.ops.database.data()['alerts'].filter(a=>a.ruleId==='SHIPMENT_DAMAGE'));
  missingUnits=computed(()=>this.ops.shipments().filter(s=>['Delivered','Rejected'].includes(s.status)&&s.receipt).reduce((sum,s)=>sum+Math.max(0,(s.allocations??[]).reduce((n,a)=>n+a.quantity,0)-(s.receipt?.quantities??[]).reduce((n,a)=>n+a.quantity,0)),0));
  exportCsv(kind:'losses'|'events'|'shipments'){
    const d=this.ops.database.data();const rows:unknown[][]=kind==='losses'?[['id','lote','producto','unidades','causa','fecha'],...this.ops.losses().map(l=>[l.id,l.batchId,l.productId,l.quantity,l.cause,l.at])]:kind==='events'?[['id','evento','elemento','responsable','fecha','resultado','detalle'],...d.events.map(e=>[e.id,e.name,e.aggregateId,e.actor,e.occurredAt,e.outcome,e.description])]:[['id','producto','estado','ruta','operario','llegada','unidades_enviadas','unidades_recibidas'],...this.ops.shipments().map(s=>[s.id,s.product,s.status,s.route,s.trackingOperatorName??'',s.eta,(s.allocations??[]).reduce((n,a)=>n+a.quantity,0),s.receipt?(s.receipt.quantities??[]).reduce((n,a)=>n+a.quantity,0):''])];
    const escape=(v:unknown)=>{let s=String(v??'');if(/^[\\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const csv='\\uFEFF'+rows.map(r=>r.map(escape).join(',')).join('\\r\\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='refrio-'+kind+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  readonly incidents = computed(() => this.ops.database.data().incidents);
  readonly riskCount = computed(() => this.incidents().filter(i => i.status !== 'RESOLVED').length);
  readonly resolvedCount = computed(() => this.incidents().filter(i => i.status === 'RESOLVED').length);
  readonly heldUnits = computed(() => this.ops.batches().filter(b => /inmovilizado|bloqueado|hold/i.test(b.status)).reduce((sum,b) => sum + b.quantity, 0));
  dispatched = computed(() => this.ops.shipments().filter((s) => s.allocations?.length && s.status !== 'Cancelled'));
  sent = computed(() =>
    this.dispatched()
      .flatMap((s) => s.allocations || [])
      .reduce((n, a) => n + a.quantity, 0),
  );
  received = computed(() =>
    this.dispatched()
      .flatMap((s) => s.receipt?.quantities || [])
      .reduce((n, a) => n + a.quantity, 0),
  );
  losses = computed(() => this.ops.losses().reduce((n, l) => n + l.quantity, 0));
  productVolumes = computed(() => {
    const products = this.ops.database.data().inventory;
    const volumes = new Map<string, { id: string; name: string; sent: number; received: number }>();
    for (const shipment of this.dispatched()) {
      if (['Preparing','Cancelled'].includes(shipment.status)) continue;
      for (const allocation of shipment.allocations ?? []) {
        const id = allocation.productId;
        let row = volumes.get(id);
        if (!row) {
          row = { id, name: products.find((product) => product.id === id)?.name ?? id, sent: 0, received: 0 };
          volumes.set(id, row);
        }
        row.sent += allocation.quantity;
      }
      for (const allocation of shipment.receipt?.quantities ?? []) {
        const row = volumes.get(allocation.productId);
        if (row) row.received += allocation.quantity;
      }
    }
    return [...volumes.values()].sort((a, b) => b.sent - a.sent || a.name.localeCompare(b.name));
  });
  maxVolume = computed(() => this.productVolumes().reduce((max, row) => Math.max(max, row.sent), 1));
  shipmentCount = computed(() => this.ops.shipments().length);
  shipmentStatuses = computed(() => {
    const counts = new Map<ShipmentStatus, number>();
    for (const { status } of this.ops.shipments()) counts.set(status, (counts.get(status) ?? 0) + 1);
    return (Object.keys(statusColors) as ShipmentStatus[])
      .filter((status) => counts.has(status))
      .map((status) => ({
        status,
        label: statusLabels[status],
        color: statusColors[status],
        count: counts.get(status)!,
      }));
  });
  statusChart = computed(() => {
    let start = 0;
    const stops = this.shipmentStatuses().map(({ count, color }) => {
      const end = start + (count / this.shipmentCount()) * 100;
      const stop = `${color} ${start}% ${end}%`;
      start = end;
      return stop;
    });
    return `conic-gradient(${stops.join(', ')})`;
  });
  causes = computed(() =>
    [...new Set(this.ops.losses().map((l) => l.cause))].map((cause) => ({
      cause,
      units: this.ops
        .losses()
        .filter((l) => l.cause === cause)
        .reduce((n, l) => n + l.quantity, 0),
    })),
  );
}
