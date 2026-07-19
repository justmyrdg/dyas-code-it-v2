import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { AuthStatusResponse, User, UserRole } from '@dyascodeit/shared';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);

  private state = signal<{ user: User | null; loaded: boolean; providers: AuthStatusResponse['providers'] }>({
    user: null,
    loaded: false,
    providers: { github: false, google: false, dev: false },
  });

  readonly user = computed(() => this.state().user);
  readonly loaded = computed(() => this.state().loaded);
  readonly providers = computed(() => this.state().providers);
  readonly role = computed<UserRole | null>(() => this.state().user?.role ?? null);
  readonly isSignedIn = computed(() => this.state().user !== null);

  async refresh(): Promise<void> {
    try {
      const res = await firstValueFrom(this.api.get<AuthStatusResponse>('/auth/me'));
      this.state.set({ user: res.user, loaded: true, providers: res.providers });
    } catch {
      this.state.set({ user: null, loaded: true, providers: { github: false, google: false, dev: false } });
    }
  }

  async devLogin(role: 'STUDENT' | 'TEACHER' | 'ADMIN'): Promise<void> {
    await firstValueFrom(this.api.post('/auth/dev-login', { role }));
    await this.refresh();
  }

  async register(input: { name: string; email: string; password: string; role: 'STUDENT' | 'TEACHER' }): Promise<void> {
    await firstValueFrom(this.api.post('/auth/register', input));
    await this.refresh();
  }

  async login(input: { email: string; password: string }): Promise<void> {
    await firstValueFrom(this.api.post('/auth/login', input));
    await this.refresh();
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.api.post('/auth/logout'));
    this.state.update((s) => ({ ...s, user: null }));
  }

  oauthUrl(provider: 'github' | 'google', role: 'STUDENT' | 'TEACHER'): string {
    return this.api.oauthUrl(provider, role);
  }
}
