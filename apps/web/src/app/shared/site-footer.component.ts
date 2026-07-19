import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** The landing page's footer, reused as-is across the standalone info pages (About, Docs, etc.). */
@Component({
  selector: 'app-site-footer',
  imports: [RouterLink],
  templateUrl: './site-footer.component.html',
})
export class SiteFooterComponent {}
