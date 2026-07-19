import { Component } from '@angular/core';
import { PublicPageComponent } from '../shared/public-page.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-about',
  imports: [PublicPageComponent, IconComponent],
  templateUrl: './about.page.html',
})
export class AboutPage {}
