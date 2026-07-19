import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';

@Component({
  selector: 'app-newsletter-form',
  imports: [FormsModule],
  templateUrl: './newsletter-form.component.html',
})
export class NewsletterFormComponent {
  private api = inject(ApiService);

  email = signal('');
  submitting = signal(false);
  status = signal<'idle' | 'success' | 'error'>('idle');
  errorMessage = signal('');

  async subscribe(): Promise<void> {
    const email = this.email().trim();
    if (!email) return;
    this.submitting.set(true);
    this.status.set('idle');
    try {
      await firstValueFrom(this.api.post('/newsletter/subscribe', { email }));
      this.status.set('success');
      this.email.set('');
    } catch (err) {
      this.errorMessage.set((err as HttpErrorResponse)?.error?.error ?? 'Something went wrong. Please try again.');
      this.status.set('error');
    } finally {
      this.submitting.set(false);
    }
  }
}
