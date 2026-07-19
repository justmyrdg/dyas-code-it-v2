import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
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
  selector: 'app-teacher-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  templateUrl: './teacher-shell.page.html',
})
export class TeacherShellPage {
  auth = inject(AuthService);
  private router = inject(Router);
  readonly marketingOrigin = MARKETING_ORIGIN;

  readonly nav: NavItem[] = [
    { path: '/teacher/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/teacher/grading', label: 'Grading queue', icon: 'check' },
    { path: '/teacher/billing', label: 'Billing', icon: 'trophy' },
    { path: '/teacher/profile', label: 'Profile', icon: 'teacher' },
  ];

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }

  initials(name: string): string {
    return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }
}
