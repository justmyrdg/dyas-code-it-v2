import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Announcement, Certificate, ClassRoom, Lesson, LessonProgress, MiniActivity, Topic } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { CodeExampleComponent } from './code-example.component';
import { ActivityComponent } from './activity.component';
import { DyasPanelComponent } from '../dyas/dyas-panel.component';
import { AssessmentPage } from '../assessment/assessment.page';

/**
 * One entry in the class's sequential flow: every lesson and mini-activity in chapter order
 * (interleaved by their shared `order`), with each chapter's assessment inserted right after its
 * last item. Assessment steps live at the same route as lessons/activities using the pseudo-id
 * "assessment-<assessmentId>", so Prev/Next walk one unified list. Each step is locked until the
 * step before it is done.
 */
interface Step {
  kind: 'lesson' | 'activity' | 'assessment';
  /** Route param value: lesson id, activity id, or "assessment-<assessmentId>". */
  routeId: string;
  title: string;
  chapterTitle: string;
  lesson?: Lesson;
  activity?: MiniActivity;
  assessmentId?: string;
}

interface Classmate {
  id: string;
  name: string;
  avatarUrl: string | null;
}

@Component({
  selector: 'app-lesson',
  imports: [RouterLink, IconComponent, CodeExampleComponent, ActivityComponent, DyasPanelComponent, AssessmentPage],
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

  activityProgress = resource<string[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<string[]>(`/learning/classes/${params}/activity-progress`)),
  });

  assessmentProgress = resource<string[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<string[]>(`/learning/classes/${params}/assessment-progress`)),
  });

  announcements = resource<Announcement[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Announcement[]>(`/classes/${params}/announcements`)),
  });

  classmates = resource<Classmate[], string>({
    params: () => this.classId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Classmate[]>(`/classes/${params}/classmates`)),
  });

  marking = signal(false);
  markedJustNow = signal(false);
  outlineOpen = signal(true);
  sidebarTab = signal<'outline' | 'class'>('outline');

  steps = computed<Step[]>(() => {
    const chapters = this.topic.value()?.chapters ?? [];
    const steps: Step[] = [];
    for (const chapter of chapters) {
      const items = [
        ...(chapter.lessons ?? []).map((lesson) => ({ kind: 'lesson' as const, order: lesson.order, lesson })),
        ...(chapter.activities ?? []).map((activity) => ({ kind: 'activity' as const, order: activity.order, activity })),
      ].sort((a, b) => a.order - b.order);

      for (const item of items) {
        if (item.kind === 'lesson') {
          steps.push({ kind: 'lesson', routeId: item.lesson.id, title: item.lesson.title, chapterTitle: chapter.title, lesson: item.lesson });
        } else {
          steps.push({
            kind: 'activity',
            routeId: item.activity.id,
            title: item.activity.question || 'Mini-activity',
            chapterTitle: chapter.title,
            activity: item.activity,
          });
        }
      }
      if (chapter.assessment) {
        steps.push({
          kind: 'assessment',
          routeId: `assessment-${chapter.assessment.id}`,
          title: chapter.assessment.title || 'Chapter assessment',
          chapterTitle: chapter.title,
          assessmentId: chapter.assessment.id,
        });
      }
    }
    return steps;
  });

  /** Sidebar grouping: each entry paired with whether it's the first item of a new chapter (shows a header). */
  stepsWithHeaders = computed<{ step: Step; showChapterHeader: boolean }[]>(() => {
    let lastChapterTitle = '';
    return this.steps().map((step) => {
      const showChapterHeader = step.chapterTitle !== lastChapterTitle;
      lastChapterTitle = step.chapterTitle;
      return { step, showChapterHeader };
    });
  });

  currentStep = computed<Step | null>(() => this.steps().find((s) => s.routeId === this.lessonId()) ?? null);
  isAssessmentStep = computed(() => this.currentStep()?.kind === 'assessment');
  isActivityStep = computed(() => this.currentStep()?.kind === 'activity');
  currentLesson = computed(() => this.currentStep()?.lesson ?? null);
  currentActivity = computed(() => this.currentStep()?.activity ?? null);
  currentChapterTitle = computed(() => this.currentStep()?.chapterTitle ?? '');

  completedLessonIds = computed(() => {
    const set = new Set<string>();
    for (const p of this.progress.value() ?? []) if (p.completed) set.add(p.lessonId);
    return set;
  });
  solvedActivityIds = computed(() => new Set(this.activityProgress.value() ?? []));
  passedAssessmentIds = computed(() => new Set(this.assessmentProgress.value() ?? []));

  isStepDone(step: Step): boolean {
    if (step.kind === 'lesson') return this.completedLessonIds().has(step.routeId) || (step.routeId === this.lessonId() && this.markedJustNow());
    if (step.kind === 'activity') return this.solvedActivityIds().has(step.routeId);
    return this.passedAssessmentIds().has(step.assessmentId!);
  }

  isStepLocked(step: Step): boolean {
    const list = this.steps();
    const i = list.findIndex((s) => s.routeId === step.routeId);
    if (i <= 0) return false;
    return !this.isStepDone(list[i - 1]);
  }

  isComplete = computed(() => {
    const step = this.currentStep();
    return step !== null && this.isStepDone(step);
  });

  prevStep = computed<Step | null>(() => {
    const i = this.steps().findIndex((s) => s.routeId === this.lessonId());
    return i > 0 ? this.steps()[i - 1] : null;
  });
  nextStep = computed<Step | null>(() => {
    const list = this.steps();
    const i = list.findIndex((s) => s.routeId === this.lessonId());
    return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  });
  nextStepLocked = computed(() => !this.isComplete());

  /** True once the very last step in the whole class flow (across all chapters) is done. */
  courseComplete = computed(() => this.steps().length > 0 && this.nextStep() === null && this.isComplete());

  claimingCertificate = signal(false);
  claimedCertificateId = signal<string | null>(null);

  async claimCertificate(): Promise<void> {
    this.claimingCertificate.set(true);
    try {
      const cert = await firstValueFrom(this.api.post<Certificate>(`/learning/classes/${this.classId()}/certificate`));
      this.claimedCertificateId.set(cert.id);
    } finally {
      this.claimingCertificate.set(false);
    }
  }

  onAssessmentPassed(): void {
    this.assessmentProgress.reload();
  }

  async markComplete(): Promise<void> {
    this.marking.set(true);
    try {
      await firstValueFrom(this.api.post(`/learning/classes/${this.classId()}/lessons/${this.lessonId()}/complete`));
      this.markedJustNow.set(true);
    } finally {
      this.marking.set(false);
    }
  }

  onActivitySolved(): void {
    this.activityProgress.reload();
  }

  initials(name: string): string {
    return name
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }
}
