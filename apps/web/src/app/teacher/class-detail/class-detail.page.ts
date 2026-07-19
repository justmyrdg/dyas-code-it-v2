import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { Announcement, ClassRoom, Enrollment } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

interface LessonBreakdown {
  lessonId: string;
  title: string;
  chapterTitle: string;
  completedCount: number;
  completionPct: number;
}

interface ClassAnalytics {
  studentCount: number;
  perLesson: LessonBreakdown[];
  activitySuccessRate: number | null;
  activityTotal: number;
  assessmentPassRate: number | null;
  avgAssessmentScore: number | null;
  engagement: { date: string; activeStudents: number }[];
}

/** Single-hue sequential ramp, light -> dark, for the engagement bar chart (magnitude over time). */
const ENGAGEMENT_BAR_COLOR = '#1B47E0';

@Component({
  selector: 'app-teacher-class-detail',
  imports: [FormsModule, IconComponent],
  templateUrl: './class-detail.page.html',
})
export class TeacherClassDetailPage {
  private api = inject(ApiService);

  readonly engagementColor = ENGAGEMENT_BAR_COLOR;

  classId = input.required<string>();
  tab = signal<'roster' | 'analytics' | 'announcements'>('roster');

  classRoom = resource<ClassRoom, string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<ClassRoom>(`/classes/${params}`)),
  });

  roster = resource<Enrollment[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Enrollment[]>(`/classes/${params}/roster`)),
  });

  analytics = resource<ClassAnalytics, string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<ClassAnalytics>(`/classes/${params}/analytics`)),
  });

  maxEngagement = computed(() => Math.max(1, ...(this.analytics.value()?.engagement.map((e) => e.activeStudents) ?? [1])));

  announcements = resource<Announcement[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Announcement[]>(`/classes/${params}/announcements`)),
  });

  setTab(tab: 'roster' | 'analytics' | 'announcements'): void {
    this.tab.set(tab);
  }

  dayLabel(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString(undefined, { weekday: 'narrow' });
  }

  showNew = signal(false);
  title = signal('');
  body = signal('');
  posting = signal(false);

  openNew(): void {
    this.title.set('');
    this.body.set('');
    this.showNew.set(true);
  }

  async post(): Promise<void> {
    if (!this.title().trim()) return;
    this.posting.set(true);
    try {
      await firstValueFrom(
        this.api.post<Announcement>(`/classes/${this.classId()}/announcements`, { title: this.title().trim(), body: this.body().trim() }),
      );
      this.showNew.set(false);
      this.announcements.reload();
    } finally {
      this.posting.set(false);
    }
  }
}
