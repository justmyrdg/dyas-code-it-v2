import { Component, effect, inject, input, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { ExecuteCodeResponse, PracticeProject, ProjectVersion } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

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
