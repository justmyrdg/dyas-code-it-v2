import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-auth-complete',
  template: `
    <div class="min-h-screen flex items-center justify-center bg-dyas-ink">
      <span class="font-bold text-sm text-white/70">Signing you in…</span>
    </div>
  `,
})
export class AuthCompletePage {
  private auth = inject(AuthService);
  private router = inject(Router);

  constructor() {
    void this.finish();
  }

  private async finish(): Promise<void> {
    await this.auth.refresh();
    const role = this.auth.role();
    const dest = role === 'STUDENT' ? '/student' : role === 'TEACHER' ? '/teacher' : role === 'ADMIN' ? '/admin' : '/signin';
    await this.router.navigateByUrl(dest);
  }
}
