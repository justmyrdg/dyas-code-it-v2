import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { DyasChatResponse, DyasContextType, DyasMessage } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

/**
 * Web Speech API isn't in TS's lib.dom types and ships under a vendor prefix in most browsers
 * (best support is Chrome). Minimal shape for what this component actually uses.
 */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultLike[];
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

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
  /** Docked panels fill their container edge-to-edge (no rounded card chrome). */
  docked = input(false);

  messages = signal<DyasMessage[]>([]);
  draft = signal('');
  sending = signal(false);
  listening = signal(false);
  voiceSupported = signal(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
  speakReplies = signal(false);
  private conversationId: string | undefined;
  private recognition: SpeechRecognitionLike | null = null;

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
      if (this.speakReplies()) this.speak(res.reply.content);
    } catch {
      const reply = "I couldn't reach the tutor just now — try again in a moment.";
      this.messages.update((list) => [...list, { role: 'dyas', content: reply, at: new Date().toISOString() }]);
      if (this.speakReplies()) this.speak(reply);
    } finally {
      this.sending.set(false);
    }
  }

  toggleListening(): void {
    if (this.listening()) {
      this.recognition?.stop();
      return;
    }
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      this.draft.set(transcript);
    };
    recognition.onerror = () => this.listening.set(false);
    recognition.onend = () => {
      this.listening.set(false);
      if (this.draft().trim()) this.send();
    };
    this.recognition = recognition;
    this.listening.set(true);
    recognition.start();
  }

  toggleSpeakReplies(): void {
    this.speakReplies.update((v) => !v);
    if (!this.speakReplies()) window.speechSynthesis?.cancel();
  }

  /** Context-aware status line under the Dyas name, e.g. "online · knows this lesson". */
  statusLine(): string {
    switch (this.contextType()) {
      case 'LESSON':
        return 'online · knows this lesson';
      case 'ACTIVITY':
        return 'online · knows this activity';
      case 'ASSESSMENT':
        return 'online · tutoring only, no answers';
      case 'SANDBOX':
        return 'online · knows your project';
      default:
        return 'online · hints, not answers';
    }
  }

  quickAsk(prompt: string): void {
    if (this.sending()) return;
    this.draft.set(prompt);
    this.send();
  }

  private speak(text: string): void {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}
