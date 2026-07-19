import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NewsletterFormComponent } from './newsletter-form.component';
import { AppConfigService } from '../core/app-config.service';

/** The landing page's footer, reused as-is across the standalone info pages (About, Docs, etc.). */
@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, NewsletterFormComponent],
  templateUrl: './site-footer.component.html',
})
export class SiteFooterComponent {
  private appConfig = inject(AppConfigService);

  /** "Sign in" lives on the separate app frontend now — an absolute cross-app link, not a routerLink. */
  signinUrl(): string {
    return `${this.appConfig.appOrigin()}/signin`;
  }
}
