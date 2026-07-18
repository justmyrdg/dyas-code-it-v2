import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { AssessmentSubmission, ClassRoom } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'app-grading-queue',
  imports: [FormsModule],
  templateUrl: './grading.page.html',
})
export class GradingQueuePage {
  private api = inject(ApiService);

  classes = resource<ClassRoom[], void>({
    loader: () => firstValueFrom(this.api.get<ClassRoom[]>('/classes/mine')),
  });

  selectedClassId = signal('');
  queue = resource<AssessmentSubmission[], string | undefined>({
    params: () => this.selectedClassId() || undefined,
    loader: ({ params }) => firstValueFrom(this.api.get<AssessmentSubmission[]>(`/learning/classes/${params}/grading-queue`)),
  });

  active = signal<AssessmentSubmission | null>(null);
  scores = signal<Record<string, number>>({});
  feedbackByQuestion = signal<Record<string, string>>({});
  overallFeedback = signal('');
  saving = signal(false);

  selectClass(id: string): void {
    this.selectedClassId.set(id);
    this.active.set(null);
  }

  openSubmission(sub: AssessmentSubmission): void {
    this.active.set(sub);
    this.scores.set({});
    this.feedbackByQuestion.set({});
    this.overallFeedback.set('');
  }

  needsGrading(sub: AssessmentSubmission) {
    return sub.answers.filter((a) => a.score == null);
  }

  questionPrompt(sub: AssessmentSubmission, questionId: string): string {
    return sub.assessment?.questions.find((q) => q.id === questionId)?.prompt ?? '';
  }

  questionPoints(sub: AssessmentSubmission, questionId: string): number {
    return sub.assessment?.questions.find((q) => q.id === questionId)?.points ?? 0;
  }

  setScore(questionId: string, value: number): void {
    this.scores.update((s) => ({ ...s, [questionId]: value }));
  }

  setFeedback(questionId: string, value: string): void {
    this.feedbackByQuestion.update((s) => ({ ...s, [questionId]: value }));
  }

  async submitGrade(): Promise<void> {
    const sub = this.active();
    if (!sub) return;
    this.saving.set(true);
    try {
      const answers = this.needsGrading(sub).map((a) => ({
        questionId: a.questionId,
        score: this.scores()[a.questionId] ?? 0,
        feedback: this.feedbackByQuestion()[a.questionId],
      }));
      await firstValueFrom(
        this.api.post(`/learning/assessment-submissions/${sub.id}/grade`, { answers, feedback: this.overallFeedback().trim() || undefined }),
      );
      this.active.set(null);
      this.queue.reload();
    } finally {
      this.saving.set(false);
    }
  }
}
