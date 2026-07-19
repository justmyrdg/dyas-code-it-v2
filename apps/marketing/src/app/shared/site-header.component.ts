import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';
import { AppConfigService } from '../core/app-config.service';

/** The landing page's fixed nav, reused as-is across the standalone info pages (About, Docs, etc.). */
@Component({
  selector: 'app-site-header',
  imports: [RouterLink, IconComponent],
  templateUrl: './site-header.component.html',
})
export class SiteHeaderComponent {
  private appConfig = inject(AppConfigService);

  menuOpen = signal(false);

  /** "Sign in" lives on the separate app frontend now — an absolute cross-app link, not a routerLink. */
  signinUrl(): string {
    return `${this.appConfig.appOrigin()}/signin`;
  }

  toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
