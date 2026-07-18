import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { DyasChatResponse, DyasContextType, DyasMessage } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-dyas-panel',
  imports: [FormsModule, IconComponent],
  templateUrl: './dyas-panel.component.html',
})
export class DyasPanelComponent {
  private api = inject(ApiService);

  contextType = input<DyasContextType>('GENERAL');
  contextId = input<string | undefined>(undefined);
  codeContext = input<string | undefined>(undefined);

  messages = signal<DyasMessage[]>([]);
  draft = signal('');
  sending = signal(false);
  listening = signal(false);
  private conversationId: string | undefined;

  async send(): Promise<void> {
    const text = this.draft().trim();
    if (!text || this.sending()) return;
    this.draft.set('');
    this.messages.update((list) => [...list, { role: 'student', content: text, at: new Date().toISOString() }]);
    this.sending.set(true);
    try {
      const res = await firstValueFrom(
        this.api.post<DyasChatResponse>('/dyas/chat', {
          conversationId: this.conversationId,
          contextType: this.contextType(),
          contextId: this.contextId(),
          codeContext: this.codeContext(),
          message: text,
        }),
      );
      this.conversationId = res.conversationId;
      this.messages.update((list) => [...list, res.reply]);
    } catch {
      this.messages.update((list) => [
        ...list,
        { role: 'dyas', content: "I couldn't reach the tutor just now — try again in a moment.", at: new Date().toISOString() },
      ]);
    } finally {
      this.sending.set(false);
    }
  }

  toggleListening(): void {
    this.listening.update((v) => !v);
  }
}
