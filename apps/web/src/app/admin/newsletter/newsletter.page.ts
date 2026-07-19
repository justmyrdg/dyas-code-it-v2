import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { NewsletterAnnouncement, NewsletterSubscriber } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

interface SubscribersResponse {
  total: number;
  active: number;
  subscribers: NewsletterSubscriber[];
}

@Component({
  selector: 'app-admin-newsletter',
  imports: [FormsModule, DatePipe, IconComponent],
  templateUrl: './newsletter.page.html',
})
export class AdminNewsletterPage {
  private api = inject(ApiService);

  subscribers = resource<SubscribersResponse, void>({
    loader: () => firstValueFrom(this.api.get<SubscribersResponse>('/newsletter/subscribers')),
  });

  announcements = resource<NewsletterAnnouncement[], void>({
    loader: () => firstValueFrom(this.api.get<NewsletterAnnouncement[]>('/newsletter/announcements')),
  });

  subject = signal('');
  body = signal('');
  sending = signal(false);
  sentMessage = signal('');

  async send(): Promise<void> {
    if (!this.subject().trim() || !this.body().trim()) return;
    this.sending.set(true);
    this.sentMessage.set('');
    try {
      const result = await firstValueFrom(
        this.api.post<NewsletterAnnouncement>('/newsletter/send', { subject: this.subject().trim(), body: this.body().trim() }),
      );
      this.sentMessage.set(`Sent to ${result.recipientCount} subscriber${result.recipientCount === 1 ? '' : 's'}.`);
      this.subject.set('');
      this.body.set('');
      this.announcements.reload();
    } finally {
      this.sending.set(false);
    }
  }
}
