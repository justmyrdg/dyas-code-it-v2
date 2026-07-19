import { Component, OnDestroy, OnInit, inject, input, output, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { AssessmentSubmission, AssessmentWithState } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

interface IntegrityEvent {
  type: 'FOCUS_LOST' | 'LARGE_PASTE';
  detail?: string;
}

@Component({
  selector: 'app-assessment',
  imports: [FormsModule, IconComponent, MonacoEditorComponent, DatePipe],
  templateUrl: './assessment.page.html',
})
export class AssessmentPage implements OnInit, OnDestroy {
  private api = inject(ApiService);

  classId = input.required<string>();
  assessmentId = input.required<string>();
  /** Fires once the submission comes back PASSED — lets the lesson player refresh its unlock state. */
  passed = output<void>();

  data = resource<AssessmentWithState, { classId: string; assessmentId: string }>({
    params: () => ({ classId: this.classId(), assessmentId: this.assessmentId() }),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<AssessmentWithState>(`/learning/assessments/${params.assessmentId}`, { classId: params.classId })),
  });

  answers = signal<Record<string, string>>({});
  activeIndex = signal(0);
  submitting = signal(false);
  result = signal<AssessmentSubmission | null>(null);

  /**
   * Best-effort academic integrity signal — logged for the teacher's grading queue, never used
   * to auto-fail. A tab switch or a big paste isn't proof of cheating, just a flag worth a look.
   */
  private integrityEvents: IntegrityEvent[] = [];
  private onVisibilityChange = () => {
    if (document.hidden && !this.result()) {
      this.integrityEvents.push({ type: 'FOCUS_LOST' });
    }
  };

  ngOnInit(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  onLargePaste(questionId: string, length: number): void {
    this.integrityEvents.push({ type: 'LARGE_PASTE', detail: `${length} chars into ${questionId}` });
  }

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
        integrityEvents: this.integrityEvents,
      };
      const res = await firstValueFrom(
        this.api.post<AssessmentSubmission>(`/learning/assessments/${this.assessmentId()}/submit`, payload),
      );
      this.result.set(res);
      if (res.status === 'PASSED') this.passed.emit();
    } finally {
      this.submitting.set(false);
    }
  }
}
