import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

interface ActivityItem {
  type: 'PUBLISH' | 'SIGNUP' | 'FLAGGED';
  message: string;
  at: string;
}

interface DashboardData {
  teachers: number;
  students: number;
  activeClasses: number;
  publishedTopics: number;
  mrr: number;
  freeCount: number;
  premiumCount: number;
  signups: number[];
  activity: ActivityItem[];
  platformCompletionRate: number | null;
  platformPassRate: number | null;
  topTopics: { name: string; activeClasses: number }[];
  submissionsBreakdown: { passed: number; failed: number; pending: number };
}

/** Light -> dark single-hue ramp: older weeks are lighter, the most recent week is darkest. */
const SIGNUP_BAR_COLORS = ['#DCE4FF', '#C2D0FF', '#9FB4FF', '#7B93FF', '#3F62E8', '#1B47E0'];

@Component({
  selector: 'app-admin-dashboard',
  imports: [IconComponent, DecimalPipe],
  templateUrl: './dashboard.page.html',
})
export class AdminDashboardPage {
  private api = inject(ApiService);

  data = resource<DashboardData, void>({
    loader: () => firstValueFrom(this.api.get<DashboardData>('/admin/dashboard')),
  });

  barColors = SIGNUP_BAR_COLORS;

  maxSignups = computed(() => Math.max(1, ...(this.data.value()?.signups ?? [1])));

  maxTopicClasses = computed(() =>
    Math.max(1, ...(this.data.value()?.topTopics.map((t) => t.activeClasses) ?? [1])),
  );

  freePct = computed(() => {
    const d = this.data.value();
    if (!d) return 0;
    const total = d.freeCount + d.premiumCount;
    return total === 0 ? 0 : Math.round((d.freeCount / total) * 100);
  });

  premiumPct = computed(() => {
    const d = this.data.value();
    if (!d) return 0;
    const total = d.freeCount + d.premiumCount;
    return total === 0 ? 0 : Math.round((d.premiumCount / total) * 100);
  });

  submissionsTotal = computed(() => {
    const s = this.data.value()?.submissionsBreakdown;
    if (!s) return 0;
    return s.passed + s.failed + s.pending;
  });

  submissionsPct = computed(() => {
    const s = this.data.value()?.submissionsBreakdown;
    const total = this.submissionsTotal();
    if (!s || total === 0) return { passed: 0, failed: 0, pending: 0 };
    return {
      passed: Math.round((s.passed / total) * 100),
      failed: Math.round((s.failed / total) * 100),
      pending: Math.round((s.pending / total) * 100),
    };
  });

  activityIcon(type: ActivityItem['type']): { name: 'check' | 'chart' | 'warning'; classes: string } {
    switch (type) {
      case 'PUBLISH':
        return { name: 'check', classes: 'text-dyas-green bg-[#E4F7EC]' };
      case 'SIGNUP':
        return { name: 'chart', classes: 'text-dyas-blue bg-[#EDF1FF]' };
      case 'FLAGGED':
        return { name: 'warning', classes: 'text-[#B8860B] bg-[#FFF6D6]' };
    }
  }

  relativeTime(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }
}
