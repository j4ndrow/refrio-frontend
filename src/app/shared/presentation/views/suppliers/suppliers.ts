import { Component, signal, OnInit, inject, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IamStore } from '../../../../iam/application/iam.store';
import { OperationsApiService } from '../../../../operations/application/operations-api.service';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { TranslatePipe } from '../../../pipes/translate.pipe';
import type { Client } from '../../../../operations/domain/operations.rules';

interface RetailAccount {
  id: string;
  username: string;
}

interface ClientRow extends Client {
  type: string;
  orders: number;
  province: string;
}

@Component({
  selector: 'app-suppliers',
  standalone: true,
  imports: [FormsModule, TranslatePipe, RouterLink],
  template: `
    <div class="page-view animate-fade-in">
      <div class="page-header">
        <div>
          @if(fromShipment){<a routerLink="/shipments" [queryParams]="{create:1}">{{'CLIENTS.BACK_TO_SHIPMENT'|translate}}</a>}
          <h1 class="page-title">{{ (canManage()?'CLIENTS.TITLE':'CLIENTS.VIEW_LINKED_RECIPIENTS') | translate }}</h1>
          <p class="page-subtitle">{{ (canManage()?'CLIENTS.SUBTITLE':'CLIENTS.OPERATOR_READ_ONLY') | translate }}</p>
        </div>
        <div class="header-actions">
          @if(canManage()){<button class="btn-primary" (click)="openAddClient()">
            <span class="material-symbols-outlined">add</span>
            {{ 'CLIENTS.ADD_CLIENT' | translate }}
          </button>}
        </div>
      </div>

      @if(clientLoadError()){<p class="flow-error" role="alert">{{'CLIENTS.CLIENT_LOAD_ERROR'|translate}} <button class="btn-secondary" (click)="fetchClients()">{{'POLISH.RETRY'|translate}}</button></p>}
      <div class="card">
        <div class="card-header-flex">
          <h2 class="card-title">{{ 'CLIENTS.ALL_CLIENTS' | translate }}</h2><input class="form-control" type="search" [ngModel]="search()" (ngModelChange)="search.set($event)" [placeholder]="'POLISH.CLIENT_SEARCH'|translate" [attr.aria-label]="'POLISH.CLIENT_SEARCH'|translate">
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <colgroup>
              <col style="width: 11%">
              <col style="width: 17%">
              <col style="width: 13%">
              <col style="width: 9%">
              <col style="width: 11%">
              <col style="width: 11%">
              <col style="width: 12%">
              <col style="width: 16%">
            </colgroup>
            <thead>
              <tr>
                <th>{{ 'TABLE.CLIENT_ID' | translate }}</th>
                <th>{{ 'TABLE.NAME' | translate }}</th>
                <th>{{ 'TABLE.BUSINESS_TYPE' | translate }}</th>
                <th>{{ 'TABLE.ORDERS_MONTH' | translate }}<br><small style="font-weight:400; font-size:10px">({{ 'TABLE.MONTH' | translate }})</small></th>
                <th>{{ 'TABLE.PROVINCE' | translate }}</th>
                <th>{{ 'TABLE.DISTRICT' | translate }}</th>
                <th>{{ 'CLIENTS.RETAIL_ACCOUNT' | translate }}</th>
                <th>{{ 'OPERATIONS.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (cli of filteredClients(); track cli.id) {
                <tr>
                  <td class="fw-600">{{ cli.id }}</td>
                  <td>{{ cli.name }}</td>
                  <td class="text-muted">{{ cli.type }}</td>
                  <td>{{ cli.orders }}</td>
                  <td class="fw-600" [class.text-success]="cli.province === 'Lima' || cli.province === 'Ica'" [class.text-warning]="cli.province !== 'Lima' && cli.province !== 'Ica'">{{ cli.province }}</td>
                  <td class="fw-600">{{ cli.district }}</td>
                  <td>
                    {{ cli.recipientId ? ((canManage()?accountName(cli.recipientId):undefined) || ('CLIENTS.ACCOUNT_LINKED' | translate)) : ('CLIENTS.NO_ACCOUNT_LINKED' | translate) }}
                  </td>
                  <td>
                    @if(canManage()){<button type="button" class="btn-secondary account-action" (click)="openRecipient(cli)">
                      {{ (cli.recipientId ? 'CLIENTS.CHANGE_ACCOUNT' : 'CLIENTS.LINK_ACCOUNT') | translate }}
                    </button>}@else{<span>{{'CLIENTS.READ_ONLY'|translate}}</span>}
                  </td>
                </tr>
              } @empty {<tr><td colspan="8" class="flow-empty">{{'POLISH.CLIENT_EMPTY'|translate}}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Add Client Modal -->
    @if (isAddClientOpen() && canManage()) {
      <div class="modal-overlay" (click)="closeAddClient()">
        <div class="modal-content" style="max-width: 400px;" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3 class="modal-title">{{ (editing() ? 'CLIENTS.LINK_ACCOUNT' : 'CLIENTS.MODAL_ADD_TITLE') | translate }}</h3>
            <button class="btn-close" (click)="closeAddClient()">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <div class="modal-body">
            @if (editing()) {
              <p>{{ newClient.name }}</p>
            } @else {
            <div class="form-group">
              <label>{{ 'POLISH.CLIENT_NAME' | translate }}</label>
              <input class="form-control" [(ngModel)]="newClient.name" maxlength="120">
            </div>
            <div class="form-group">
              <label>{{'POLISH.CLIENT_PROVINCE'|translate}}</label><input class="form-control" [(ngModel)]="newClient.province" maxlength="120">
              <label>{{'POLISH.CLIENT_DISTRICT'|translate}}</label><input class="form-control" [(ngModel)]="newClient.district" maxlength="120">
            </div>
            }
            <label class="flow-field">
              {{ 'CLIENTS.RETAIL_ACCOUNT' | translate }}
              <select [(ngModel)]="newClient.recipientId" [disabled]="loadingAccounts() || accountError()">
                <option value="">{{ 'CLIENTS.NO_ACCOUNT_LINKED' | translate }}</option>
                @for (account of accounts(); track account.id) {
                  <option [value]="account.id">{{ account.username }}</option>
                }
              </select>
            </label>
            <p class="flow-hint">{{ 'CLIENTS.RETAIL_ACCOUNT_HINT' | translate }}</p>
            @if (accountError()) {
              <p class="flow-error" role="alert">{{ 'CLIENTS.ACCOUNTS_LOAD_ERROR' | translate }}</p><button class="btn-secondary" (click)="fetchAccounts()">{{'POLISH.RETRY'|translate}}</button>
            }
            @if (saveError()) {
              <p class="flow-error" role="alert">{{ saveError() | translate }}</p>
            }
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeAddClient()">{{ 'OPERATIONS.CANCEL_2' | translate }}</button>
            <button class="btn-submit" (click)="saveClient()" [disabled]="saving() || loadingAccounts() || accountError() || !newClient.name.trim()">
              {{ (editing() ? 'OPERATIONS.SAVE_CHANGES' : 'OPERATIONS.ADD_CLIENT') | translate }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .page-view { display: flex; flex-direction: column; gap: var(--space-6); }
    .page-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap:wrap; gap:12px; }
    .page-title { font-size: var(--font-size-2xl); font-weight: 700; color: var(--color-gray-900); }
    .page-subtitle { font-size: var(--font-size-sm); color: var(--color-gray-500); margin-top: 4px; max-width: 400px; }
    .header-actions { display: flex; gap: var(--space-3); }
    .btn-primary, .btn-secondary { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-4); border-radius: var(--radius); font-size: var(--font-size-sm); font-weight: 600; cursor: pointer; transition: all var(--transition-fast); }
    .btn-primary { background: var(--color-primary); color: white; border: none; }
    .btn-primary:hover { background: var(--color-primary-dark); }
    .btn-secondary { background: white; color: var(--color-gray-700); border: 1px solid var(--color-gray-300); }
    .btn-secondary:hover { background: var(--color-gray-50); }
    .card-header-flex { flex-wrap:wrap; gap:12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); padding: 0 var(--space-4) 0 0; }
    .card-title { font-size: var(--font-size-lg); font-weight: 600; color: var(--color-gray-900); }
    .action-link { font-size: var(--font-size-sm); color: var(--color-primary); font-weight: 600; text-decoration: none; }
    .action-link:hover { text-decoration: underline; }
    .table-wrapper { overflow-x: auto; }
    .data-table { width: 100%; min-width: 860px; table-layout: fixed; border-collapse: collapse; }
    .data-table td { overflow-wrap: anywhere; }
    .account-action { white-space: nowrap; }
    .data-table th { text-align: left; font-size: var(--font-size-xs); font-weight: 600; color: var(--color-gray-500); padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--color-gray-200); }
    .data-table td { padding: var(--space-4); font-size: var(--font-size-sm); color: var(--color-gray-700); border-bottom: 1px solid var(--color-gray-100); vertical-align: middle; }
    .data-table tr:last-child td { border-bottom: none; }
    .data-table tbody tr:hover { background: var(--color-gray-50); }
    .fw-600 { font-weight: 600; }
    .text-muted { color: var(--color-gray-500); }
    .text-success { color: var(--color-success); }
    .text-warning { color: var(--color-warning); }
  `],
})
export class SuppliersComponent implements OnInit {
  private http = inject(HttpClient);
  private iam=inject(IamStore);
  private route=inject(ActivatedRoute);
  private database=inject(OperationsApiService);
  fromShipment=this.route.snapshot.queryParamMap.get('from')==='shipment';
  canManage=computed(()=>this.iam.currentUser()?.role==='Supervisor');
  clientLoadError=signal(false);
  private basePath = environment.serverBasePath;
  
  isAddClientOpen = signal(false);

  clients = signal<ClientRow[]>([]);
  search=signal('');filteredClients=computed(()=>this.clients().filter(c=>this.canManage()||!!c.recipientId).filter(c=>[c.id,c.name,c.district,this.accountName(c.recipientId??'')].some(v=>(v??'').toLowerCase().includes(this.search().trim().toLowerCase()))));
  accounts = signal<RetailAccount[]>([]);
  editing = signal(false);
  loadingAccounts = signal(false);
  accountError = signal(false);
  saving = signal(false);
  saveError = signal('');

  ngOnInit() {
    this.fetchClients();
    if(this.canManage())this.fetchAccounts();
  }

  fetchClients() {
    this.clientLoadError.set(false);
    this.http.get<ClientRow[]>(`${this.basePath}/clients`).subscribe({
      next: (data) => this.clients.set(data),
      error: () => this.clientLoadError.set(true)
    });
  }

  newClient = { id: '', name: '', recipientId: '', province:'',district:'' };

  openAddClient() {
    if(!this.canManage())return;
    this.editing.set(false);
    this.newClient = { id: '', name: '', recipientId: '', province:'',district:'' };
    this.openClientForm();
  }

  openRecipient(client: ClientRow) {
    if(!this.canManage())return;
    this.editing.set(true);
    this.newClient = { id: client.id, name: client.name, recipientId: client.recipientId ?? '',province:client.province??'',district:client.district??'' };
    this.openClientForm();
  }

  private openClientForm() {
    this.saveError.set('');
    this.isAddClientOpen.set(true);
    this.fetchAccounts();
  }

  fetchAccounts() {
    if (!this.canManage()||this.loadingAccounts()) return;
    this.loadingAccounts.set(true);
    this.accountError.set(false);
    this.http.get<RetailAccount[]>(`${this.basePath}/retail-accounts`).subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loadingAccounts.set(false);
      },
      error: () => {
        this.accountError.set(true);
        this.loadingAccounts.set(false);
      },
    });
  }

  accountName(id: string) {
    return this.accounts().find((account) => account.id === id)?.username;
  }

  closeAddClient() {
    if (!this.saving()) this.isAddClientOpen.set(false);
  }

  saveClient() {
    if (!this.canManage()||this.saving()) return;
    if(!this.newClient.name.trim()){this.saveError.set('POLISH.CLIENT_REQUIRED');return;}
    this.saving.set(true);
    this.saveError.set('');
    const editing = this.editing();
    
    const newRecord = {
      id: this.newClient.id.trim(),
      name: this.newClient.name.trim(),
      type: 'Bodega',
      orders: 0,
      province: this.newClient.province.trim(),
      district: this.newClient.district.trim(),
      recipientId: this.newClient.recipientId,
    };
    
    const request = editing
      ? this.http.patch<ClientRow>(`${this.basePath}/clients/${encodeURIComponent(newRecord.id)}/recipient`, {
          recipientId: newRecord.recipientId,
        })
      : this.http.post<ClientRow>(`${this.basePath}/clients`, newRecord);
    request.subscribe({
      next: (saved) => {
        this.clients.update(list => editing ? list.map(item => item.id === saved.id ? saved : item) : [saved, ...list]);
        this.saving.set(false);
        this.database.refreshNow();
        this.closeAddClient();
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err.error?.detail || err.error?.message || 'CLIENTS.SAVE_LINK_ERROR');
      },
    });
  }
}
