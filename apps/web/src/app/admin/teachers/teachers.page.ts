import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

type TeacherPlan = 'FREE' | 'PREMIUM';
type TeacherMonitorStatus = 'ACTIVE' | 'PAYMENT_FAILED' | 'CANCELED';

interface TeacherRow {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  provider: string;
  createdAt: string;
  plan: TeacherPlan;
  classCount: number;
  studentCount: number;
  status: TeacherMonitorStatus;
}

interface TeachersResponse {
  total: number;
  teachers: TeacherRow[];
}

/** Fixed-order decorative palette for avatar chips — identity only, not tied to plan/status. */
const AVATAR_COLORS = ['bg-dyas-blue', 'bg-dyas-green', 'bg-dyas-red', 'bg-[#B8860B]'];

@Component({
  selector: 'app-admin-teachers',
  imports: [FormsModule, IconComponent, DatePipe],
  templateUrl: './teachers.page.html',
})
export class AdminTeachersPage {
  private api = inject(ApiService);
  private searchDebounce?: ReturnType<typeof setTimeout>;

  search = signal('');
  private appliedSearch = signal('');

  data = resource<TeachersResponse, string>({
    params: () => this.appliedSearch(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<TeachersResponse>('/admin/teachers', params ? { search: params } : undefined)),
  });

  onSearchInput(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => this.appliedSearch.set(value.trim()), 250);
  }

  initials(name: string): string {
    return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }

  avatarColor(id: string): string {
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  statusLabel(status: TeacherMonitorStatus): string {
    switch (status) {
      case 'ACTIVE':
        return 'Active';
      case 'PAYMENT_FAILED':
        return 'Payment failed';
      case 'CANCELED':
        return 'Canceled';
    }
  }

  statusClasses(status: TeacherMonitorStatus): string {
    switch (status) {
      case 'ACTIVE':
        return 'text-dyas-green';
      case 'PAYMENT_FAILED':
        return 'text-[#B8860B]';
      case 'CANCELED':
        return 'text-dyas-muted';
    }
  }

  planClasses(plan: TeacherPlan): string {
    return plan === 'PREMIUM' ? 'text-dyas-green bg-[#E4F7EC]' : 'text-[#B8860B] bg-[#FFF6D6]';
  }

  providerLabel(provider: string): string {
    switch (provider) {
      case 'GITHUB':
        return 'GitHub';
      case 'GOOGLE':
        return 'Google';
      case 'PASSWORD':
        return 'Email & password';
      case 'DEV':
        return 'Dev login';
      default:
        return provider;
    }
  }
}
