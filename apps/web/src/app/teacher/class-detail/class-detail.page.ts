import { Component, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { Announcement, ClassRoom, Enrollment } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-teacher-class-detail',
  imports: [FormsModule, IconComponent],
  templateUrl: './class-detail.page.html',
})
export class TeacherClassDetailPage {
  private api = inject(ApiService);

  classId = input.required<string>();
  tab = signal<'roster' | 'announcements'>('roster');

  classRoom = resource<ClassRoom, string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<ClassRoom>(`/classes/${params}`)),
  });

  roster = resource<Enrollment[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Enrollment[]>(`/classes/${params}/roster`)),
  });

  announcements = resource<Announcement[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Announcement[]>(`/classes/${params}/announcements`)),
  });

  setTab(tab: 'roster' | 'announcements'): void {
    this.tab.set(tab);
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
