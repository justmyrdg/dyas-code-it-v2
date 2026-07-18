import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { ClassRoom, LessonProgress, Topic } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { CodeExampleComponent } from './code-example.component';
import { ActivityComponent } from './activity.component';
import { DyasPanelComponent } from '../dyas/dyas-panel.component';

@Component({
  selector: 'app-lesson',
  imports: [RouterLink, IconComponent, CodeExampleComponent, ActivityComponent, DyasPanelComponent],
  templateUrl: './lesson.page.html',
})
export class LessonPage {
  private api = inject(ApiService);

  classId = input.required<string>();
  lessonId = input.required<string>();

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

  marking = signal(false);
  markedJustNow = signal(false);

  currentChapter = computed(() => this.topic.value()?.chapters?.find((c) => c.lessons?.some((l) => l.id === this.lessonId())));
  currentLesson = computed(() => this.currentChapter()?.lessons?.find((l) => l.id === this.lessonId()));
  completedLessonIds = computed(() => {
    const set = new Set<string>();
    for (const p of this.progress.value() ?? []) if (p.completed) set.add(p.lessonId);
    return set;
  });
  isComplete = computed(() => this.completedLessonIds().has(this.lessonId()) || this.markedJustNow());

  async markComplete(): Promise<void> {
    this.marking.set(true);
    try {
      await firstValueFrom(this.api.post(`/learning/classes/${this.classId()}/lessons/${this.lessonId()}/complete`));
      this.markedJustNow.set(true);
    } finally {
      this.marking.set(false);
    }
  }
}
