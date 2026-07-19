import { Component, inject, resource } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent } from '../shared/icon.component';
import type { IconName } from '../shared/icons';
import { MARKETING_ORIGIN } from '../core/marketing-origin';

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
}

@Component({
  selector: 'app-student-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  templateUrl: './student-shell.page.html',
})
export class StudentShellPage {
  auth = inject(AuthService);
  private router = inject(Router);
  private api = inject(ApiService);
  readonly marketingOrigin = MARKETING_ORIGIN;

  streak = resource<{ streakDays: number }, void>({
    loader: () => firstValueFrom(this.api.get<{ streakDays: number }>('/learning/dashboard')),
  });

  readonly nav: NavItem[] = [
    { path: '/student/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/student/classes', label: 'My classes', icon: 'class' },
    { path: '/student/practice', label: 'Practice', icon: 'code' },
    { path: '/student/certificates', label: 'Certificates', icon: 'certificate' },
    { path: '/student/profile', label: 'Profile', icon: 'student' },
  ];

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }

  initials(name: string): string {
    return name
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }
}
