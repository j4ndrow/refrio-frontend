import { computed, inject, Injectable } from '@angular/core';
import { OperationsApiService } from '../../operations/application/operations-api.service';
import type { OperationalAlert } from '../domain/operational-event.model';

@Injectable({ providedIn: 'root' })
export class OperationalMonitoringService {
  private readonly database = inject(OperationsApiService);
  readonly isLoading = this.database.loading;
  readonly lastEvaluationAt = computed(() => this.database.data().events.at(-1)?.occurredAt ?? null);
  readonly alerts = computed<OperationalAlert[]>(() => {
    const data = this.database.data();
    const statuses=new Map(data.incidents.map(i=>[i.id,i.status]));
    return (data['alerts'] || []).map((raw: Partial<OperationalAlert>) => ({
      ...raw,
      id: raw.id ?? '',
      type: raw.type ?? 'Alerta',
      time: raw.time ?? '',
      location: raw.location ?? '',
      severity: raw.severity ?? 'Medium',
      status: statuses.get(raw.id??'') ?? raw.status ?? 'OPEN',
      message: raw.message ?? (raw.type + ' · ' + raw.location),
      recommendedAction: raw.recommendedAction ?? 'Revisa la condición y documenta la decisión.',
      generatedAt: raw.generatedAt ?? '',
      audience: raw.audience ?? (raw.type === 'Approaching Delivery' ? 'Minorista' : 'Supervisor'),
      automatic: raw.automatic ?? false,
    })).sort((a: OperationalAlert,b: OperationalAlert) =>
      Number(a.status === 'RESOLVED') - Number(b.status === 'RESOLVED') ||
      Number(!!b.escalated)-Number(!!a.escalated)||Number(b.severity === 'Critical') - Number(a.severity === 'Critical'));
  });
  readonly events = computed(() => [...this.database.data().events].sort((a,b) => b.occurredAt.localeCompare(a.occurredAt)));
  readonly activeAlerts = computed(() => this.alerts().filter(a => !['RESOLVED','ACKNOWLEDGED'].includes(a.status)));
  alertsFor(audience?: string): OperationalAlert[] {
    const scope = audience === 'Operario' ? 'Supervisor' : audience;
    return this.activeAlerts().filter(a => a.audience === 'ALL' || !scope || a.audience === scope);
  }
  alertById(id: string): OperationalAlert | undefined { return this.alerts().find(a => a.id === id); }
}
