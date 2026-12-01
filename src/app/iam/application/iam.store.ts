import { Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { User } from '../domain/model/user.entity';
import { IamService } from '../infrastructure/iam.service';
import { SignInCommand } from '../domain/model/sign-in.command';
import { SignUpCommand } from '../domain/model/sign-up.command';
import { SignInRequest } from '../infrastructure/sign-in.request';
import { SignUpRequest } from '../infrastructure/sign-up.request';
import { SignInAssembler } from '../infrastructure/sign-in-assembler';

/**
 * IamStore — application state for BC 01: IAM.
 * Manages current user, authentication status, and loading/error states.
 */
@Injectable({ providedIn: 'root' })
export class IamStore {
  currentUser = signal<User | null>(null);
  isAuthenticated = signal<boolean>(false);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);
  registrationErrors = signal<Record<string, string>>({});

  constructor(
    private iamService: IamService,
    private assembler: SignInAssembler,
    private router: Router
  ) {
    this.checkStoredSession();
  }

  private checkStoredSession(): void {
    const token = localStorage.getItem('refrio_token');
    if (token) {
      this.isAuthenticated.set(true);
      this.loadCurrentUser();
    }
  }

  signIn(command: SignInCommand): void {
    this.isLoading.set(true);
    this.error.set(null);
    const request = new SignInRequest(command.username, command.password);
    this.iamService.signIn(request).subscribe({
      next: (response) => {
        localStorage.setItem('refrio_token', response.token);
        this.isAuthenticated.set(true);
        this.loadCurrentUser();
        if (response.role === 'Minorista') {
          this.router.navigate(['/bodeguero-dashboard']);
        } else {
          this.router.navigate(['/dashboard']);
        }
      },
      error: (err) => {
        this.error.set(
          err.status === 401
            ? 'Usuario o contraseña incorrectos.'
            : 'No se pudo conectar con el servidor. Inténtalo más tarde.',
        );
        this.isLoading.set(false);
      },
    });
  }

  signUp(command: SignUpCommand): void {
    this.registrationErrors.set({});
    this.isLoading.set(true);
    this.error.set(null);
    const request = new SignUpRequest(
      command.username,
      command.email,
      command.password,
      command.firstName,
      command.lastName,
      command.role,
      command.sede
    );
    this.iamService.signUp(request).subscribe({
      next: () => {
        this.router.navigate(['/sign-in']);
        this.isLoading.set(false);
      },
      error: (err) => {
        const response = err.error;
        if (response?.code === 'REGISTRATION_VALIDATION' && response.fieldErrors) {
          this.registrationErrors.set(response.fieldErrors);
          this.error.set('AUTH.REG_REVIEW');
        } else if (err.status === 0 || err.status === 503) {
          this.error.set('AUTH.REG_CONNECTION');
        } else {
          this.error.set('AUTH.REG_FAILED');
        }
        this.isLoading.set(false);
      },
    });
  }

  loadCurrentUser(): void {
    this.iamService.getCurrentUser().subscribe({
      next: (response) => {
        const user = this.assembler.toEntityFromResponse(response);
        this.currentUser.set(user);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  signOut(): void {
    localStorage.removeItem('refrio_token');
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.router.navigate(['/sign-in']);
  }
}
