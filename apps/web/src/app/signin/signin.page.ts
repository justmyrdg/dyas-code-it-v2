import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-signin',
  imports: [RouterLink],
  templateUrl: './signin.page.html',
})
export class SigninPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  role = signal<'STUDENT' | 'TEACHER'>('STUDENT');
  busy = signal(false);
  providers = computed(() => this.auth.providers());

  constructor() {
    void this.auth.refresh();
  }

  setRole(role: 'STUDENT' | 'TEACHER'): void {
    this.role.set(role);
  }

  oauthUrl(provider: 'github' | 'google'): string {
    return this.auth.oauthUrl(provider, this.role());
  }

  async devLogin(role: 'STUDENT' | 'TEACHER' | 'ADMIN'): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.devLogin(role);
      const dest = role === 'STUDENT' ? '/student' : role === 'TEACHER' ? '/teacher' : '/admin';
      await this.router.navigateByUrl(dest);
    } finally {
      this.busy.set(false);
    }
  }
}
