import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { CodeLanguage, Topic } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-topics',
  imports: [RouterLink, FormsModule, IconComponent],
  templateUrl: './topics.page.html',
})
export class AdminTopicsPage {
  private api = inject(ApiService);
  private router = inject(Router);

  topics = resource<Topic[], void>({
    loader: () => firstValueFrom(this.api.get<Topic[]>('/topics')),
  });

  showNew = signal(false);
  name = signal('');
  description = signal('');
  language = signal<CodeLanguage>('python');
  creating = signal(false);

  openNew(): void {
    this.name.set('');
    this.description.set('');
    this.language.set('python');
    this.showNew.set(true);
  }

  async create(): Promise<void> {
    if (!this.name().trim()) return;
    this.creating.set(true);
    try {
      const topic = await firstValueFrom(
        this.api.post<Topic>('/topics', { name: this.name().trim(), description: this.description().trim(), language: this.language() }),
      );
      this.showNew.set(false);
      await this.router.navigate(['/admin/topics', topic.id]);
    } finally {
      this.creating.set(false);
    }
  }

  async setStatus(topic: Topic, status: Topic['status']): Promise<void> {
    await firstValueFrom(this.api.patch<Topic>(`/topics/${topic.id}`, { status }));
    this.topics.reload();
  }

  deleteError = signal<string | null>(null);

  async remove(topic: Topic): Promise<void> {
    this.deleteError.set(null);
    try {
      await firstValueFrom(this.api.delete(`/topics/${topic.id}`));
      this.topics.reload();
    } catch (err) {
      const message =
        err instanceof HttpErrorResponse && typeof err.error?.error === 'string'
          ? err.error.error
          : 'Could not delete this topic.';
      this.deleteError.set(message);
    }
  }
}
