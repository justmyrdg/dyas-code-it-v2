import { Component, inject, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import type { DyasConversation } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { DyasPanelComponent } from './dyas-panel.component';

@Component({
  selector: 'app-dyas',
  imports: [DyasPanelComponent, DatePipe],
  templateUrl: './dyas.page.html',
})
export class DyasPage {
  private api = inject(ApiService);

  history = resource<DyasConversation[], void>({
    loader: () => firstValueFrom(this.api.get<DyasConversation[]>('/dyas/conversations')),
  });

  topicsDiscussed(): string[] {
    const list = this.history.value() ?? [];
    return [...new Set(list.map((c) => c.contextType))];
  }
}
