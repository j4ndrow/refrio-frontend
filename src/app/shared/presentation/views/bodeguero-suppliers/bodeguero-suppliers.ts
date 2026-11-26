import { Component, inject, computed } from '@angular/core';
import { TranslatePipe } from '../../../pipes/translate.pipe';
import { OperationsApiService } from '../../../../operations/application/operations-api.service';

@Component({
  selector: 'app-bodeguero-suppliers',
  standalone: true,
  imports: [TranslatePipe],
  template: `<main class="flow-page">
    <header>
      <h1>{{ 'SUPPLIERS.TITLE' | translate }}</h1>
      <p>Vista de consulta para la cuenta Minorista.</p>
    </header>
    @if (api.loading()) {
      <p>Cargando catálogo...</p>
    }
    @if (api.error()) {
      <p role="alert" class="flow-error">{{ api.error() }}</p>
    }
    <section class="flow-card">
      <h2>Proveedores autorizados</h2>
      @for (s of suppliers(); track s.id) {
        <p>{{ s.name }} · {{ s.category || 'General' }}</p>
      } @empty {
        <p>
          El backend restringe el catálogo de proveedores a Supervisor. No hay registros visibles
          para esta cuenta.
        </p>
      }
    </section>
  </main>`,
})
export class BodegueroSuppliersComponent {
  readonly api = inject(OperationsApiService);
  readonly suppliers = computed(() => this.api.data()['suppliers'] ?? []);
}
