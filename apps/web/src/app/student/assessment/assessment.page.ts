import { Component, inject, input, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { AssessmentSubmission, AssessmentWithState } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

@Component({
  selector: 'app-assessment',
  imports: [FormsModule, IconComponent, MonacoEditorComponent, DatePipe],
  templateUrl: './assessment.page.html',
})
export class AssessmentPage {
  private api = inject(ApiService);

  classId = input.required<string>();
  assessmentId = input.required<string>();

  data = resource<AssessmentWithState, { classId: string; assessmentId: string }>({
    params: () => ({ classId: this.classId(), assessmentId: this.assessmentId() }),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<AssessmentWithState>(`/learning/assessments/${params.assessmentId}`, { classId: params.classId })),
  });

  answers = signal<Record<string, string>>({});
  activeIndex = signal(0);
  submitting = signal(false);
  result = signal<AssessmentSubmission | null>(null);

  setAnswer(questionId: string, value: string): void {
    this.answers.update((a) => ({ ...a, [questionId]: value }));
  }

  answeredCount(): number {
    return Object.values(this.answers()).filter((v) => v.trim().length > 0).length;
  }

  async submit(): Promise<void> {
    const d = this.data.value();
    if (!d) return;
    this.submitting.set(true);
    try {
      const payload = {
        classId: this.classId(),
        answers: d.assessment.questions.map((q) => ({ questionId: q.id, answer: this.answers()[q.id] ?? '' })),
      };
      const res = await firstValueFrom(
        this.api.post<AssessmentSubmission>(`/learning/assessments/${this.assessmentId()}/submit`, payload),
      );
      this.result.set(res);
    } finally {
      this.submitting.set(false);
    }
  }
}
