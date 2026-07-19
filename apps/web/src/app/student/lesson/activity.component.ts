import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { ExecuteCodeResponse, MiniActivity, SubmitActivityResponse } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

@Component({
  selector: 'app-activity',
  imports: [FormsModule, IconComponent, MonacoEditorComponent],
  templateUrl: './activity.component.html',
})
export class ActivityComponent {
  private api = inject(ApiService);

  activity = input.required<MiniActivity>();
  classId = input.required<string>();
  solved = output<void>();

  answer = signal('');
  code = signal('');
  runResult = signal<ExecuteCodeResponse | null>(null);
  running = signal(false);
  submitting = signal(false);
  submitResult = signal<SubmitActivityResponse | null>(null);
  private seeded = false;

  constructor() {
    effect(() => {
      const a = this.activity();
      if (!this.seeded) {
        this.seeded = true;
        this.code.set(a.starterCode ?? '');
      }
    });
  }

  isCodeType(): boolean {
    return this.activity().type === 'CODE_CHALLENGE' || this.activity().type === 'DEBUG';
  }

  async runCode(): Promise<void> {
    this.running.set(true);
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', { language: this.activity().language ?? 'python', code: this.code() }),
      );
      this.runResult.set(res);
    } finally {
      this.running.set(false);
    }
  }

  async submit(): Promise<void> {
    const body = this.isCodeType() ? { classId: this.classId(), code: this.code() } : { classId: this.classId(), answer: this.answer() };
    if (this.isCodeType() ? !this.code().trim() : !this.answer().trim()) return;
    this.submitting.set(true);
    try {
      const res = await firstValueFrom(
        this.api.post<SubmitActivityResponse>(`/learning/activities/${this.activity().id}/submit`, body),
      );
      this.submitResult.set(res);
      if (res.correct) this.solved.emit();
    } finally {
      this.submitting.set(false);
    }
  }
}
