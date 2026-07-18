import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { User } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-teacher-profile',
  imports: [FormsModule, IconComponent],
  templateUrl: './profile.page.html',
})
export class TeacherProfilePage {
  private api = inject(ApiService);
  private router = inject(Router);
  auth = inject(AuthService);

  editing = signal(false);
  name = signal('');
  saving = signal(false);

  startEdit(): void {
    this.name.set(this.auth.user()?.name ?? '');
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
  }

  async save(): Promise<void> {
    if (!this.name().trim()) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.patch<User>('/auth/profile', { name: this.name().trim() }));
      await this.auth.refresh();
      this.editing.set(false);
    } finally {
      this.saving.set(false);
    }
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }
}
