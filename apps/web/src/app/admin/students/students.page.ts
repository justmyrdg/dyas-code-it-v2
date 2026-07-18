import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

type EnrollmentMonitorStatus = 'ACTIVE' | 'INACTIVE';

interface StudentRow {
  id: string;
  studentId: string;
  name: string;
  teacherName: string;
  className: string;
  enrolledAt: string;
  status: EnrollmentMonitorStatus;
}

interface StudentsResponse {
  total: number;
  students: StudentRow[];
}

/** Fixed-order decorative palette for avatar chips — identity only, not tied to status. */
const AVATAR_COLORS = ['bg-dyas-blue', 'bg-dyas-green', 'bg-dyas-red', 'bg-[#B8860B]'];

@Component({
  selector: 'app-admin-students',
  imports: [FormsModule, IconComponent],
  templateUrl: './students.page.html',
})
export class AdminStudentsPage {
  private api = inject(ApiService);
  private searchDebounce?: ReturnType<typeof setTimeout>;

  search = signal('');
  private appliedSearch = signal('');

  data = resource<StudentsResponse, string>({
    params: () => this.appliedSearch(),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<StudentsResponse>('/admin/students', params ? { search: params } : undefined)),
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

  statusLabel(status: EnrollmentMonitorStatus): string {
    return status === 'ACTIVE' ? 'Active' : 'Inactive';
  }

  statusClasses(status: EnrollmentMonitorStatus): string {
    return status === 'ACTIVE' ? 'text-dyas-green' : 'text-[#B8860B]';
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
