import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { OperationalMonitoringService } from '../../../../events/application/operational-monitoring.service';
import { OperationsApiService } from '../../../../operations/application/operations-api.service';
import { IamStore } from '../../../../iam/application/iam.store';

@Component({
  selector: 'app-alerts-view',
  standalone: true,
  imports: [TranslatePipe, RouterLink],
  templateUrl: './alerts-view.html',
  styleUrl: './alerts-view.css',
})
export class AlertsViewComponent {
  private monitoring = inject(OperationalMonitoringService);
  private iamStore = inject(IamStore);
  showOnlyOpen = signal(true);
  showUnreadOnly=signal(false);
  toggleUnread(){this.showUnreadOnly.update(v=>!v);}
  readIds=computed(()=>new Set((this.database.data()['notification-reads']??[]).map(n=>n.alertId)));
  private database=inject(OperationsApiService);
  error=signal('');
  async markRead(id:string){try{await this.database.execute<void>('markNotificationRead',[id]);this.error.set('');}catch{this.error.set('FINAL.READ_ERROR');}}

  alerts = computed(() => {
    const actualRole = this.iamStore.currentUser()?.role;
    const role = actualRole === 'Operario' ? 'Supervisor' : actualRole;
    const visible = this.monitoring
      .alerts()
      .filter((alert) => alert.audience === 'ALL' || !role || alert.audience === role);
    const byStatus=this.showOnlyOpen()?visible.filter(a=>!['RESOLVED','ACKNOWLEDGED'].includes(a.status)):visible;
    return this.showUnreadOnly()?byStatus.filter(a=>!this.readIds().has(a.id)):byStatus;
  });

  openCount = computed(() => this.monitoring.alertsFor(this.iamStore.currentUser()?.role).length);

  statusLabel(status: string): string {
    return (
      {
        OPEN: 'Pendiente',
        IN_REVIEW: 'En revisión',
        ACTION_RECORDED: 'Acción registrada',
        RESOLVED: 'Resuelta',
        ACKNOWLEDGED: 'Atendida',
      } as Record<string, string>
    )[status];
  }

  getSeverityClass(severity: string): string {
    switch (severity) {
      case 'Critical':
        return 'badge-danger';
      case 'Medium':
        return 'badge-warning';
      case 'Low':
        return 'badge-primary';
      default:
        return 'badge-info';
    }
  }
}
