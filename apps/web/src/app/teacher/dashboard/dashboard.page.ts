import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { CheckoutSessionResponse, ClassRoom, Topic } from '@dyascodeit/shared';
import { FREE_TIER_CLASS_LIMIT } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-teacher-dashboard',
  imports: [RouterLink, FormsModule, IconComponent],
  templateUrl: './dashboard.page.html',
})
export class TeacherDashboardPage {
  private api = inject(ApiService);

  readonly freeLimit = FREE_TIER_CLASS_LIMIT;

  classes = resource<ClassRoom[], void>({
    loader: () => firstValueFrom(this.api.get<ClassRoom[]>('/classes/mine')),
  });

  topics = resource<Topic[], void>({
    loader: () => firstValueFrom(this.api.get<Topic[]>('/topics')),
  });

  showNew = signal(false);
  name = signal('');
  schedule = signal('');
  topicId = signal('');
  creating = signal(false);
  error = signal<string | null>(null);
  upgrading = signal(false);

  activeClassCount(): number {
    return (this.classes.value() ?? []).filter((c) => c.active).length;
  }

  openNew(): void {
    this.name.set('');
    this.schedule.set('');
    this.topicId.set(this.topics.value()?.[0]?.id ?? '');
    this.error.set(null);
    this.showNew.set(true);
  }

  closeNew(): void {
    this.showNew.set(false);
  }

  async create(): Promise<void> {
    if (!this.name().trim() || !this.topicId()) return;
    this.creating.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.post<ClassRoom>('/classes', { topicId: this.topicId(), name: this.name().trim(), schedule: this.schedule().trim() || undefined }),
      );
      this.showNew.set(false);
      this.classes.reload();
    } catch (err) {
      const message = (err as { error?: { error?: string } })?.error?.error;
      this.error.set(message ?? 'Could not create the class.');
    } finally {
      this.creating.set(false);
    }
  }

  async upgrade(): Promise<void> {
    this.upgrading.set(true);
    try {
      const res = await firstValueFrom(this.api.post<CheckoutSessionResponse>('/billing/checkout'));
      window.location.href = res.url;
    } catch {
      this.error.set('Payments are not configured on this server yet.');
    } finally {
      this.upgrading.set(false);
    }
  }
}
