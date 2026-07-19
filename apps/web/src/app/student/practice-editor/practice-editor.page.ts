import { Component, effect, inject, input, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Challenge, ExecuteCodeResponse, PracticeProject, ProjectVersion } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';
import { diffLines, type DiffLine } from '../../shared/line-diff';

@Component({
  selector: 'app-practice-editor',
  imports: [FormsModule, MonacoEditorComponent, DatePipe],
  templateUrl: './practice-editor.page.html',
})
export class PracticeEditorPage {
  private api = inject(ApiService);
  private router = inject(Router);

  projectId = input.required<string>();

  project = resource<PracticeProject, string>({
    params: () => this.projectId(),
    loader: ({ params }) => firstValueFrom(this.api.get<PracticeProject>(`/sandbox/${params}`)),
  });

  code = signal('');
  private seededFor: string | null = null;

  running = signal(false);
  result = signal<ExecuteCodeResponse | null>(null);
  saving = signal(false);
  saveMessage = signal('');
  showVersions = signal(false);

  // ---- diff viewer ----
  compareFrom = signal<ProjectVersion | null>(null);
  compareTo = signal<ProjectVersion | null>(null);
  showDiff = signal(false);

  // ---- guided challenge panel ----
  challenge = resource<Challenge | null, string | null>({
    params: () => this.project.value()?.challengeId ?? null,
    loader: async ({ params }) => (params ? firstValueFrom(this.api.get<Challenge>(`/challenges/${params}`)) : null),
  });
  currentHint = signal<string | null>(null);
  hintLoading = signal(false);
  solutionCode = signal<string | null>(null);
  completing = signal(false);
  testCasesRunning = signal(false);
  testCaseResults = signal<{ passed: boolean; stdout: string; stderr: string }[] | null>(null);

  constructor() {
    // seed the editor once per project load (versions come back newest-first)
    effect(() => {
      const p = this.project.value();
      if (p && this.seededFor !== p.id) {
        this.seededFor = p.id;
        this.code.set(p.versions?.[0]?.code ?? '');
      }
    });
  }

  diffRows(): DiffLine[] {
    const from = this.compareFrom();
    const to = this.compareTo();
    if (!from || !to) return [];
    return diffLines(from.code, to.code);
  }

  openDiff(from: ProjectVersion, to: ProjectVersion): void {
    this.compareFrom.set(from);
    this.compareTo.set(to);
    this.showDiff.set(true);
  }

  async requestHint(): Promise<void> {
    const c = this.challenge.value();
    if (!c) return;
    this.hintLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.api.post<{ hint: string | null; hintsUsed: number; hintsAvailable: number }>(`/challenges/${c.id}/hint`),
      );
      this.currentHint.set(res.hint ?? 'No more hints for this challenge.');
      this.challenge.reload();
    } finally {
      this.hintLoading.set(false);
    }
  }

  async markComplete(): Promise<void> {
    const c = this.challenge.value();
    if (!c) return;
    this.completing.set(true);
    try {
      await firstValueFrom(this.api.post(`/challenges/${c.id}/complete`));
      this.challenge.reload();
    } finally {
      this.completing.set(false);
    }
  }

  async runTestCases(): Promise<void> {
    const c = this.challenge.value();
    if (!c?.testCases?.length) return;
    this.testCasesRunning.set(true);
    try {
      const results = await Promise.all(
        c.testCases.map(async (tc) => {
          try {
            const res = await firstValueFrom(
              this.api.post<ExecuteCodeResponse>('/execute', { language: c.language, code: this.code(), stdin: tc.stdin }),
            );
            return { passed: res.exitCode === 0 && res.stdout.trim() === tc.expectedOutput.trim(), stdout: res.stdout, stderr: res.stderr };
          } catch {
            return { passed: false, stdout: '', stderr: 'Could not run code right now.' };
          }
        }),
      );
      this.testCaseResults.set(results);
    } finally {
      this.testCasesRunning.set(false);
    }
  }

  async viewSolution(): Promise<void> {
    const c = this.challenge.value();
    if (!c) return;
    const res = await firstValueFrom(this.api.get<{ solutionCode: string | null }>(`/challenges/${c.id}/solution`));
    this.solutionCode.set(res.solutionCode ?? 'No solution provided for this challenge.');
  }

  async run(): Promise<void> {
    const p = this.project.value();
    if (!p) return;
    this.running.set(true);
    try {
      const res = await firstValueFrom(this.api.post<ExecuteCodeResponse>('/execute', { language: p.language, code: this.code() }));
      this.result.set(res);
    } finally {
      this.running.set(false);
    }
  }

  async saveVersion(): Promise<void> {
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.post<ProjectVersion>(`/sandbox/${this.projectId()}/versions`, {
          code: this.code(),
          message: this.saveMessage().trim() || 'Untitled version',
        }),
      );
      this.saveMessage.set('');
      this.project.reload();
    } finally {
      this.saving.set(false);
    }
  }

  async restore(version: ProjectVersion): Promise<void> {
    this.code.set(version.code);
    await firstValueFrom(
      this.api.post<ProjectVersion>(`/sandbox/${this.projectId()}/versions`, {
        code: version.code,
        message: `Restored v${version.versionNumber}`,
      }),
    );
    this.project.reload();
  }

  async setVisibility(visibility: PracticeProject['visibility']): Promise<void> {
    await firstValueFrom(this.api.patch<PracticeProject>(`/sandbox/${this.projectId()}`, { visibility }));
    this.project.reload();
  }

  async remove(): Promise<void> {
    await firstValueFrom(this.api.delete(`/sandbox/${this.projectId()}`));
    await this.router.navigateByUrl('/student/practice');
  }
}
