import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { IamStore } from '../../../application/iam.store';
import { SignUpCommand } from '../../../domain/model/sign-up.command';
import type { UserRole } from '../../../domain/model/user.entity';
import { TranslationService } from '../../../../shared/services/translation.service';

@Component({
  selector: 'app-sign-up-form',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  templateUrl: './sign-up-form.html',
  styleUrl: './sign-up-form.css',
})
export class SignUpFormComponent {
  username = signal('');
  email = signal('');
  password = signal('');
  firstName = signal('');
  lastName = signal('');
  role = signal<UserRole>('Minorista');
  sede = signal('');
  showPassword = signal(false);
  submitted = signal(false);
  touched = signal<Record<string, boolean>>({});
  passwordMin = computed(() => this.password().length >= 8);
  passwordMax = computed(() => new TextEncoder().encode(this.password()).length <= 72);
  localErrors = computed<Record<string, string>>(() => {
    const errors: Record<string, string> = {};
    const first = this.firstName().trim(), last = this.lastName().trim();
    const email = this.email().trim();
    if (!first) errors['firstName'] = 'FIRST_NAME_REQUIRED';
    else if (first.length > 120) errors['firstName'] = 'FIRST_NAME_LENGTH';
    if (!last) errors['lastName'] = 'LAST_NAME_REQUIRED';
    else if (last.length > 120) errors['lastName'] = 'LAST_NAME_LENGTH';
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(this.username().trim())) errors['username'] = 'USERNAME_INVALID';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors['email'] = 'EMAIL_INVALID';
    if (!this.passwordMin()) errors['password'] = 'PASSWORD_SHORT';
    else if (!this.passwordMax()) errors['password'] = 'PASSWORD_LONG';
    if (!this.roles.includes(this.role())) errors['role'] = 'ROLE_INVALID';
    if (this.sede().trim().length > 160) errors['sede'] = 'SEDE_LENGTH';
    return errors;
  });
  fieldError(field: string): string {
    const server = this.iamStore.registrationErrors()[field];
    const local = this.submitted() || this.touched()[field] ? this.localErrors()[field] : undefined;
    return server || local ? 'AUTH.REG_' + (server || local) : '';
  }
  touch(field: string): void {
    this.touched.update(value => ({...value, [field]: true}));
  }
  edit(field: string): void {
    this.iamStore.registrationErrors.update(value => {
      const next = {...value}; delete next[field]; return next;
    });
    this.iamStore.error.set(null);
  }

  roles: UserRole[] = ['Operario', 'Minorista'];
  constructor(
    public iamStore: IamStore,
    public translationService: TranslationService,
  ) {}

  onSubmit(): void {
    if (this.iamStore.isLoading()) return;
    this.submitted.set(true);
    if (Object.keys(this.localErrors()).length) { this.iamStore.error.set('AUTH.REG_REVIEW'); return; }

    const command = new SignUpCommand(
      this.username().trim(),
      this.email().trim(),
      this.password(),
      this.firstName().trim(),
      this.lastName().trim(),
      this.role(),
      this.sede().trim()
    );
    this.iamStore.signUp(command);
  }

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }
}
