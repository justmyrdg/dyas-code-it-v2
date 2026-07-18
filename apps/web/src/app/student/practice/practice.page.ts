import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { CodeLanguage, PracticeProject } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

const LANGUAGES: CodeLanguage[] = ['python', 'javascript', 'typescript', 'cpp', 'java'];

@Component({
  selector: 'app-practice',
  imports: [RouterLink, FormsModule, IconComponent],
  templateUrl: './practice.page.html',
})
export class PracticePage {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly languages = LANGUAGES;

  projects = resource<PracticeProject[], void>({
    loader: () => firstValueFrom(this.api.get<PracticeProject[]>('/sandbox')),
  });

  showNew = signal(false);
  title = signal('');
  language = signal<CodeLanguage>('python');
  creating = signal(false);

  openNew(): void {
    this.title.set('');
    this.language.set('python');
    this.showNew.set(true);
  }

  closeNew(): void {
    this.showNew.set(false);
  }

  async create(): Promise<void> {
    if (!this.title().trim()) return;
    this.creating.set(true);
    try {
      const project = await firstValueFrom(
        this.api.post<PracticeProject>('/sandbox', { title: this.title().trim(), language: this.language() }),
      );
      this.showNew.set(false);
      await this.router.navigate(['/student/practice', project.id]);
    } finally {
      this.creating.set(false);
    }
  }
}
