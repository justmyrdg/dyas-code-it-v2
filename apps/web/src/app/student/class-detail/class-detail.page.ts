import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Announcement, ClassRoom, LessonProgress, Topic } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-class-detail',
  imports: [RouterLink, IconComponent],
  templateUrl: './class-detail.page.html',
})
export class ClassDetailPage {
  private api = inject(ApiService);

  classId = input.required<string>();
  tab = signal<'lessons' | 'announcements'>('lessons');

  classRoom = resource<ClassRoom, string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<ClassRoom>(`/classes/${params}`)),
  });

  topic = resource<Topic, string | undefined>({
    params: () => this.classRoom.value()?.topicId,
    loader: ({ params }) => firstValueFrom(this.api.get<Topic>(`/topics/${params}`)),
  });

  progress = resource<LessonProgress[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<LessonProgress[]>(`/learning/classes/${params}/progress`)),
  });

  announcements = resource<Announcement[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Announcement[]>(`/classes/${params}/announcements`)),
  });

  completedLessonIds = computed(() => {
    const set = new Set<string>();
    for (const p of this.progress.value() ?? []) if (p.completed) set.add(p.lessonId);
    return set;
  });

  setTab(tab: 'lessons' | 'announcements'): void {
    this.tab.set(tab);
  }
}
