import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

/** The landing page's fixed nav, reused as-is across the standalone info pages (About, Docs, etc.). */
@Component({
  selector: 'app-site-header',
  imports: [RouterLink, IconComponent],
  templateUrl: './site-header.component.html',
})
export class SiteHeaderComponent {
  menuOpen = signal(false);

  toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
