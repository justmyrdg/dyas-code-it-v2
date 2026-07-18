import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';

interface ClassSummary {
  enrollmentId: string;
  classId: string;
  name: string;
  code: string;
  teacherName: string;
  topicName: string;
  totalLessons: number;
  completedCount: number;
  progressPct: number;
}

interface ContinueLesson {
  classId: string;
  lessonId: string;
  lessonTitle: string;
  chapterTitle: string;
  topicName: string;
  className: string;
}

interface StudentDashboard {
  enrolledClasses: number;
  lessonsDone: number;
  lessonsTotal: number;
  avgScorePct: number | null;
  badges: number;
  streakDays: number;
  continueLesson: ContinueLesson | null;
  classes: ClassSummary[];
}

/** Fixed-order decorative palette for class-card accent bars — identity only, not tied to data. */
const CLASS_ACCENT_COLORS = ['bg-dyas-blue', 'bg-dyas-green', 'bg-dyas-yellow', 'bg-dyas-red'];

@Component({
  selector: 'app-student-dashboard',
  imports: [RouterLink, IconComponent],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage {
  private api = inject(ApiService);
  auth = inject(AuthService);

  data = resource<StudentDashboard, void>({
    loader: () => firstValueFrom(this.api.get<StudentDashboard>('/learning/dashboard')),
  });

  firstName(): string {
    const name = this.auth.user()?.name ?? '';
    return name.split(' ')[0] || name;
  }

  /** The in-progress class closest to finishing, used for the "N lessons away from your certificate" nudge. */
  subtitle = computed<string>(() => {
    const d = this.data.value();
    if (!d || d.classes.length === 0) return "Here's where you left off.";
    const closest = [...d.classes]
      .filter((c) => c.progressPct < 100)
      .sort((a, b) => a.totalLessons - a.completedCount - (b.totalLessons - b.completedCount))[0];
    if (!closest) return "You've completed every lesson in your classes. Nice work!";
    const remaining = closest.totalLessons - closest.completedCount;
    if (remaining <= 0) return "Here's where you left off.";
    return `You're ${remaining} lesson${remaining === 1 ? '' : 's'} away from your ${closest.topicName} certificate.`;
  });

  accentColor(index: number): string {
    return CLASS_ACCENT_COLORS[index % CLASS_ACCENT_COLORS.length];
  }
}
