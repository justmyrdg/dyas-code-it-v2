import { Component, input } from '@angular/core';
import { SiteHeaderComponent } from './site-header.component';
import { SiteFooterComponent } from './site-footer.component';

/** Shared chrome (landing-page nav + dark hero + footer) for the standalone info/legal pages. */
@Component({
  selector: 'app-public-page',
  imports: [SiteHeaderComponent, SiteFooterComponent],
  templateUrl: './public-page.component.html',
})
export class PublicPageComponent {
  /** Small uppercase pill above the headline, e.g. "ABOUT US", "LEGAL". */
  eyebrow = input.required<string>();
  title = input.required<string>();
  subtitle = input<string>('');
}
