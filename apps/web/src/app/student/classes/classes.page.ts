import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Enrollment, JoinClassResponse } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-student-classes',
  imports: [IconComponent, FormsModule],
  templateUrl: './classes.page.html',
})
export class StudentClassesPage {
  private api = inject(ApiService);
  private router = inject(Router);

  /** Opening a class goes straight into the lesson player at the first incomplete lesson. */
  async openClass(classId: string): Promise<void> {
    const { lessonId } = await firstValueFrom(
      this.api.get<{ lessonId: string | null }>(`/learning/classes/${classId}/resume`),
    );
    if (lessonId) {
      await this.router.navigate(['/student/classes', classId, 'lessons', lessonId]);
    } else {
      await this.router.navigate(['/student/classes', classId]);
    }
  }

  enrollments = resource<Enrollment[], void>({
    loader: () => firstValueFrom(this.api.get<Enrollment[]>('/enrollments/mine')),
  });

  showJoin = signal(false);
  code = signal('');
  joining = signal(false);
  error = signal<string | null>(null);

  openJoin(): void {
    this.code.set('');
    this.error.set(null);
    this.showJoin.set(true);
  }

  closeJoin(): void {
    this.showJoin.set(false);
  }

  async join(): Promise<void> {
    if (!this.code().trim()) return;
    this.joining.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.post<JoinClassResponse>('/enrollments/join', { code: this.code().trim().toUpperCase() }));
      this.showJoin.set(false);
      this.enrollments.reload();
    } catch (err) {
      const message = (err as { error?: { error?: string } })?.error?.error;
      this.error.set(message ?? 'Could not join that class. Check the code and try again.');
    } finally {
      this.joining.set(false);
    }
  }
}
