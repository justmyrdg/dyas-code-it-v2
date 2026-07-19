import { Component } from '@angular/core';
import { MARKETING_ORIGIN } from '../core/marketing-origin';

@Component({
  selector: 'app-not-found',
  templateUrl: './not-found.page.html',
})
export class NotFoundPage {
  readonly marketingOrigin = MARKETING_ORIGIN;
}
