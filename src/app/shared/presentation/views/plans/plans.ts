import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { IamStore } from '../../../../iam/application/iam.store';
import { TranslatePipe } from '../../../pipes/translate.pipe';
import { environment } from '../../../../../environments/environment';

type PlanCode = 'Basico' | 'Profesional' | 'Empresarial';
type Billing = 'monthly' | 'yearly';
interface PlanRequest {
  id: string;
  plan: PlanCode;
  billing: Billing;
  status: string;
  createdAt: string;
}
interface Plan {
  id: PlanCode;
  name: string;
  description: string;
  monthly: number;
  yearly: number;
  features: string[];
}

@Component({
  selector: 'app-plans',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './plans.html',
  styleUrl: './plans.css',
})
export class PlansComponent {
  readonly iam = inject(IamStore);
  private readonly http = inject(HttpClient);
  private readonly endpoint = environment.serverBasePath + '/v1/iam/users/me/plan-requests';
  readonly billing = signal<Billing>('monthly');
  readonly requests = signal<PlanRequest[]>([]);
  readonly saving = signal<PlanCode | null>(null);
  readonly error = signal('');
  readonly success = signal('');
  readonly plans: Plan[] = [
    { id: 'Basico', name: 'PLANS.BASIC', description: 'PLANS.BASIC_DESC', monthly: 59, yearly: 590,
      features: ['PLANS.BASIC_1', 'PLANS.BASIC_2', 'PLANS.BASIC_3'] },
    { id: 'Profesional', name: 'PLANS.PRO', description: 'PLANS.PRO_DESC', monthly: 129, yearly: 1290,
      features: ['PLANS.PRO_1', 'PLANS.PRO_2', 'PLANS.PRO_3', 'PLANS.PRO_4'] },
    { id: 'Empresarial', name: 'PLANS.ENTERPRISE', description: 'PLANS.ENTERPRISE_DESC', monthly: 249, yearly: 2490,
      features: ['PLANS.ENTERPRISE_1', 'PLANS.ENTERPRISE_2', 'PLANS.ENTERPRISE_3'] },
  ];

  constructor() { this.loadRequests(); }

  isCurrent(plan: PlanCode): boolean {
    return (this.iam.currentUser()?.subscriptionPlan || 'Basico') === plan;
  }

  isPending(plan: PlanCode): boolean {
    return this.requests().some(item => item.plan === plan && item.billing === this.billing() && item.status === 'PENDING');
  }

  request(plan: PlanCode): void {
    if (plan === 'Basico' || this.saving() || this.isPending(plan)) return;
    this.error.set('');
    this.success.set('');
    this.saving.set(plan);
    this.http.post<PlanRequest>(this.endpoint, { plan, billing: this.billing() })
      .pipe(finalize(() => this.saving.set(null)))
      .subscribe({
        next: item => {
          this.requests.update(items => [...items.filter(existing => existing.id !== item.id), item]);
          this.success.set('PLANS.REQUEST_SUCCESS');
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(error.error?.detail || 'PLANS.REQUEST_ERROR');
        },
      });
  }

  private loadRequests(): void {
    this.http.get<PlanRequest[]>(this.endpoint).subscribe({
      next: items => this.requests.set(items),
      error: () => this.error.set('PLANS.LOAD_ERROR'),
    });
  }
}
