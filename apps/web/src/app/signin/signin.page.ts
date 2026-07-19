import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { MARKETING_ORIGIN } from '../core/marketing-origin';

@Component({
  selector: 'app-signin',
  imports: [FormsModule],
  templateUrl: './signin.page.html',
})
export class SigninPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly marketingOrigin = MARKETING_ORIGIN;

  role = signal<'STUDENT' | 'TEACHER'>('STUDENT');
  mode = signal<'login' | 'register'>('login');
  busy = signal(false);
  error = signal<string | null>(null);
  providers = computed(() => this.auth.providers());

  name = signal('');
  email = signal('');
  password = signal('');

  constructor() {
    void this.auth.refresh();
  }

  setRole(role: 'STUDENT' | 'TEACHER'): void {
    this.role.set(role);
  }

  setMode(mode: 'login' | 'register'): void {
    this.mode.set(mode);
    this.error.set(null);
  }

  oauthUrl(provider: 'github' | 'google'): string {
    return this.auth.oauthUrl(provider, this.role());
  }

  /**
   * Routes by the account's actual role from the server (auth.role(), populated by refresh()
   * after login/register) — not the "I'm a student/teacher" UI toggle, which only controls
   * which role a *new* OAuth/register account is created as and has no bearing on an existing
   * account's real role (e.g. an admin has no toggle option at all).
   */
  private async goToDashboard(): Promise<void> {
    const actualRole = this.auth.role();
    const dest = actualRole === 'ADMIN' ? '/admin' : actualRole === 'TEACHER' ? '/teacher' : '/student';
    await this.router.navigateByUrl(dest);
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    this.error.set(null);
    if (!this.email().trim() || !this.password()) {
      this.error.set('Email and password are required.');
      return;
    }
    if (this.mode() === 'register' && !this.name().trim()) {
      this.error.set('Name is required.');
      return;
    }

    this.busy.set(true);
    try {
      if (this.mode() === 'register') {
        await this.auth.register({
          name: this.name().trim(),
          email: this.email().trim(),
          password: this.password(),
          role: this.role(),
        });
      } else {
        await this.auth.login({ email: this.email().trim(), password: this.password() });
      }
      await this.goToDashboard();
    } catch (err) {
      const message = (err as HttpErrorResponse)?.error?.error;
      this.error.set(message ?? 'Something went wrong. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
