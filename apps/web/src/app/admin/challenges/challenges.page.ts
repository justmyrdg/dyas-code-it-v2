import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { Challenge, ChallengeTestCase, CodeLanguage, Difficulty, ExecuteCodeResponse } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

const LANGUAGES: CodeLanguage[] = ['python', 'javascript', 'typescript', 'cpp', 'java'];
const DIFFICULTIES: Difficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

interface ChallengeForm {
  id: string | null;
  title: string;
  description: string;
  difficulty: Difficulty;
  language: CodeLanguage;
  starterCode: string;
  solutionCode: string;
  hintsText: string;
  testCases: ChallengeTestCase[];
}

function blankForm(): ChallengeForm {
  return { id: null, title: '', description: '', difficulty: 'BEGINNER', language: 'python', starterCode: '', solutionCode: '', hintsText: '', testCases: [] };
}

@Component({
  selector: 'app-admin-challenges',
  imports: [FormsModule, IconComponent, MonacoEditorComponent],
  templateUrl: './challenges.page.html',
})
export class AdminChallengesPage {
  private api = inject(ApiService);

  readonly languages = LANGUAGES;
  readonly difficulties = DIFFICULTIES;

  challenges = resource<Challenge[], void>({
    loader: () => firstValueFrom(this.api.get<Challenge[]>('/challenges')),
  });

  showEditor = signal(false);
  saving = signal(false);
  form = signal<ChallengeForm>(blankForm());

  testCaseRunning = signal<Record<string, boolean>>({});
  testCaseResults = signal<Record<string, ExecuteCodeResponse | null>>({});

  openNew(): void {
    this.form.set(blankForm());
    this.showEditor.set(true);
  }

  openEdit(c: Challenge): void {
    this.form.set({
      id: c.id,
      title: c.title,
      description: c.description,
      difficulty: c.difficulty,
      language: c.language,
      starterCode: c.starterCode,
      solutionCode: c.solutionCode ?? '',
      hintsText: (c.hints ?? []).join('\n'),
      testCases: c.testCases ?? [],
    });
    this.showEditor.set(true);
  }

  close(): void {
    this.showEditor.set(false);
  }

  updateForm<K extends keyof ChallengeForm>(key: K, value: ChallengeForm[K]): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  async save(): Promise<void> {
    const f = this.form();
    if (!f.title.trim()) return;
    this.saving.set(true);
    const payload = {
      title: f.title.trim(),
      description: f.description,
      difficulty: f.difficulty,
      language: f.language,
      starterCode: f.starterCode,
      solutionCode: f.solutionCode || null,
      hints: f.hintsText.split('\n').map((h) => h.trim()).filter(Boolean),
    };
    try {
      if (f.id) {
        await firstValueFrom(this.api.patch(`/challenges/${f.id}`, payload));
      } else {
        const created = await firstValueFrom(this.api.post<Challenge>('/challenges', payload));
        // Keep editing the same (now-persisted) challenge so test cases can be added right away.
        this.openEdit(created);
        this.challenges.reload();
        this.saving.set(false);
        return;
      }
      this.showEditor.set(false);
      this.challenges.reload();
    } finally {
      this.saving.set(false);
    }
  }

  async remove(c: Challenge): Promise<void> {
    await firstValueFrom(this.api.delete(`/challenges/${c.id}`));
    this.challenges.reload();
  }

  difficultyColor(d: Difficulty): string {
    return d === 'BEGINNER' ? 'text-dyas-green bg-[#E4F7EC]' : d === 'INTERMEDIATE' ? 'text-dyas-yellow bg-[#FFF7DB]' : 'text-dyas-red bg-[#FFECEC]';
  }

  // ---- test cases (challenge must already be saved) ----
  async addTestCase(): Promise<void> {
    const id = this.form().id;
    if (!id) return;
    const tc = await firstValueFrom(this.api.post<ChallengeTestCase>(`/challenges/${id}/test-cases`, { stdin: '', expectedOutput: '' }));
    this.updateForm('testCases', [...this.form().testCases, tc]);
  }

  async saveTestCaseStdin(testCase: ChallengeTestCase, stdin: string): Promise<void> {
    await firstValueFrom(this.api.patch(`/challenges/test-cases/${testCase.id}`, { stdin }));
    this.updateForm('testCases', this.form().testCases.map((t) => (t.id === testCase.id ? { ...t, stdin } : t)));
  }

  async deleteTestCase(testCaseId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/challenges/test-cases/${testCaseId}`));
    this.updateForm('testCases', this.form().testCases.filter((t) => t.id !== testCaseId));
  }

  async runTestCase(testCase: ChallengeTestCase): Promise<void> {
    this.testCaseRunning.update((m) => ({ ...m, [testCase.id]: true }));
    this.testCaseResults.update((m) => ({ ...m, [testCase.id]: null }));
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', {
          language: this.form().language,
          code: this.form().starterCode,
          stdin: testCase.stdin,
        }),
      );
      this.testCaseResults.update((m) => ({ ...m, [testCase.id]: res }));
      if (res.exitCode === 0) {
        await firstValueFrom(this.api.patch(`/challenges/test-cases/${testCase.id}`, { expectedOutput: res.stdout }));
        this.updateForm('testCases', this.form().testCases.map((t) => (t.id === testCase.id ? { ...t, expectedOutput: res.stdout } : t)));
      }
    } catch {
      this.testCaseResults.update((m) => ({
        ...m,
        [testCase.id]: { stdout: '', stderr: 'Could not run code right now.', exitCode: 1, runtimeMs: 0 },
      }));
    } finally {
      this.testCaseRunning.update((m) => ({ ...m, [testCase.id]: false }));
    }
  }
}
