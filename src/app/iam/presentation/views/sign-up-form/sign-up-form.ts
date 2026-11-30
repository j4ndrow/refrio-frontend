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
  invitationCode = signal('');
  sede = signal('');
  showPassword = signal(false);
  usernameValid = computed(() => /^[A-Za-z0-9._-]{3,40}$/.test(this.username().trim()));

  roles: UserRole[] = ['Supervisor', 'Operario', 'Minorista'];
  constructor(
    public iamStore: IamStore,
    public translationService: TranslationService,
  ) {}

  onSubmit(): void {
    if (!this.usernameValid() || this.password().length < 8 || (this.role() !== 'Minorista' && !this.invitationCode().trim())) return;

    const command = new SignUpCommand(
      this.username(),
      this.email(),
      this.password(),
      this.firstName(),
      this.lastName(),
      this.role(),
      this.sede(),
      this.role() === 'Minorista' ? '' : this.invitationCode().trim()
    );
    this.iamStore.signUp(command);
  }

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }
}
