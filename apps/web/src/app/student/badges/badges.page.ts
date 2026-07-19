import { Component, inject, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import type { IconName } from '../../shared/icons';

interface BadgeRow {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: IconName;
  threshold: number;
  earned: boolean;
  earnedAt: string | null;
}

@Component({
  selector: 'app-student-badges',
  imports: [IconComponent, DatePipe],
  templateUrl: './badges.page.html',
})
export class StudentBadgesPage {
  private api = inject(ApiService);

  badges = resource<BadgeRow[], void>({
    loader: () => firstValueFrom(this.api.get<BadgeRow[]>('/learning/badges')),
  });
}
