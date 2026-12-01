import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OperationsStore } from '../../../../operations/application/operations.store';
import { eligible, todayKey } from '../../../../operations/domain/operations.rules';

@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [TranslatePipe, FormsModule, RouterLink],
  templateUrl: './inventory-list.html',
})
export class InventoryListComponent {
  ops = inject(OperationsStore);
  router = inject(Router);
  search = signal('');
  category=signal('ALL');
  stockFilter=signal('ALL');
  categories=computed(()=>[...new Set(this.ops.products().map(p=>p.category).filter(Boolean))].sort());
  modal = signal(false);
  error = signal('');
  editing = '';
  form = { name: '', category: '', warehouse: '', temp: '' };
  filtered = computed(() =>
    this.ops
      .products()
      .filter(p=>[p.name,p.id,p.warehouse,p.category].some(v=>(v??'').toLowerCase().includes(this.search().trim().toLowerCase())))
      .filter(p=>this.category()==='ALL'||p.category===this.category())
      .filter(p=>this.stockFilter()==='ALL'||(this.stockFilter()==='LOW'?Number(p.stock)<=20:this.ops.batches().some(b=>b.productId===p.id&&/inmovilizado|hold|bloqueado/i.test(b.status)))),
  );
  expiring = computed(() =>
    this.ops
      .batches()
      .filter(
        (b) => eligible(b) && Date.parse(b.expirationDate) - Date.parse(todayKey()) <= 7 * 86400000,
      ),
  );
  open(product?: any) {
    this.editing = product?.id || '';
    this.form = product ? { ...product } : { name: '', category: '', warehouse: '', temp: '' };
    this.error.set('');
    this.modal.set(true);
  }
  async save() {
    try {
      this.error.set('');
      if(!this.form.name.trim())throw new Error('FINAL.REQUIRED_NAME');
      if(!this.form.category.trim())throw new Error('FINAL.REQUIRED_CATEGORY');
      if(!this.form.warehouse.trim())throw new Error('FINAL.REQUIRED_WAREHOUSE');
      const temp=Number(this.form.temp.replace(/°C|°/g,'').trim());
      if(!this.form.temp.trim()||!Number.isFinite(temp)||temp< -100||temp>100)throw new Error('FINAL.TEMP_INVALID');
      const id = await this.ops.saveProduct(this.form, this.editing || undefined);
      this.modal.set(false);
      if (!this.editing) this.router.navigate(['/inventory', id], { queryParams: { intake: 1 } });
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
