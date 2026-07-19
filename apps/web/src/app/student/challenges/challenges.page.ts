import { Component, inject, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Challenge, Difficulty, PracticeProject } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

const DIFFICULTIES: (Difficulty | 'ALL')[] = ['ALL', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

@Component({
  selector: 'app-student-challenges',
  imports: [IconComponent],
  templateUrl: './challenges.page.html',
})
export class StudentChallengesPage {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly difficulties = DIFFICULTIES;
  filter = signal<Difficulty | 'ALL'>('ALL');
  starting = signal<string | null>(null);

  challenges = resource<Challenge[], void>({
    loader: () => firstValueFrom(this.api.get<Challenge[]>('/challenges')),
  });

  filtered(): Challenge[] {
    const list = this.challenges.value() ?? [];
    const f = this.filter();
    return f === 'ALL' ? list : list.filter((c) => c.difficulty === f);
  }

  difficultyColor(d: Difficulty): string {
    return d === 'BEGINNER' ? 'text-dyas-green bg-[#E4F7EC]' : d === 'INTERMEDIATE' ? 'text-dyas-yellow bg-[#FFF7DB]' : 'text-dyas-red bg-[#FFECEC]';
  }

  async start(challenge: Challenge): Promise<void> {
    this.starting.set(challenge.id);
    try {
      const project = await firstValueFrom(this.api.post<PracticeProject>(`/challenges/${challenge.id}/start`));
      await this.router.navigate(['/student/practice', project.id]);
    } finally {
      this.starting.set(null);
    }
  }
}
