import { Component, input } from '@angular/core';
import { ICONS, type IconName } from './icons';

@Component({
  selector: 'app-icon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth()"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @for (segment of segments(); track $index) {
        <path [attr.d]="segment" />
      }
    </svg>
  `,
})
export class IconComponent {
  name = input.required<IconName>();
  size = input<number>(20);
  strokeWidth = input<number>(2);

  segments(): string[] {
    return ICONS[this.name()].split(/\s+(?=M)/);
  }
}
