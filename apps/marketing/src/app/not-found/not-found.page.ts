import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicPageComponent } from '../shared/public-page.component';

@Component({
  selector: 'app-not-found',
  imports: [PublicPageComponent, RouterLink],
  templateUrl: './not-found.page.html',
})
export class NotFoundPage {}
