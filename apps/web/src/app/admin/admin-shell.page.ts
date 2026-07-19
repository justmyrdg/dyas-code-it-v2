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
  selector: 'app-admin-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  templateUrl: './admin-shell.page.html',
})
export class AdminShellPage {
  auth = inject(AuthService);
  private router = inject(Router);
  readonly marketingOrigin = MARKETING_ORIGIN;

  readonly nav: NavItem[] = [
    { path: '/admin/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/admin/topics', label: 'Curriculum', icon: 'book' },
    { path: '/admin/challenges', label: 'Challenges', icon: 'trophy' },
    { path: '/admin/teachers', label: 'Teachers', icon: 'teacher' },
    { path: '/admin/students', label: 'Students', icon: 'student' },
    { path: '/admin/certificates', label: 'Certificates', icon: 'certificate' },
    { path: '/admin/newsletter', label: 'Newsletter', icon: 'megaphone' },
    { path: '/admin/settings', label: 'Settings', icon: 'settings' },
  ];

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }

  initials(name: string): string {
    return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }
}
