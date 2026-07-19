import { Component, effect, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { CodeExample, ExecuteCodeResponse } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

@Component({
  selector: 'app-code-example',
  imports: [MonacoEditorComponent],
  templateUrl: './code-example.component.html',
})
export class CodeExampleComponent {
  private api = inject(ApiService);

  example = input.required<CodeExample>();

  code = signal('');
  result = signal<ExecuteCodeResponse | null>(null);
  running = signal(false);
  private seeded = false;

  constructor() {
    effect(() => {
      const ex = this.example();
      if (!this.seeded) {
        this.seeded = true;
        this.code.set(ex.code);
      }
    });
  }

  async run(): Promise<void> {
    this.running.set(true);
    this.result.set(null);
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', { language: this.example().language, code: this.code() }),
      );
      this.result.set(res);
    } catch {
      this.result.set({ stdout: '', stderr: 'Could not run code right now.', exitCode: 1, runtimeMs: 0 });
    } finally {
      this.running.set(false);
    }
  }

  reset(): void {
    this.code.set(this.example().code);
    this.result.set(null);
  }

  /** Fake filename for the Code Runner header bar, e.g. "variables.py". */
  filename(): string {
    const ext: Record<string, string> = { python: 'py', javascript: 'js', typescript: 'ts', cpp: 'cpp', java: 'java' };
    const slug = (this.example().description || 'example')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .split('-')[0] || 'example';
    return `${slug}.${ext[this.example().language] ?? 'txt'}`;
  }
}
