import { Component, inject, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import type { CheckoutSessionResponse, TeacherSubscription } from '@dyascodeit/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-teacher-billing',
  imports: [IconComponent, DatePipe],
  templateUrl: './billing.page.html',
})
export class BillingPage {
  private api = inject(ApiService);

  subscription = resource<TeacherSubscription, void>({
    loader: () => firstValueFrom(this.api.get<TeacherSubscription>('/billing/subscription')),
  });

  busy = signal(false);
  error = signal<string | null>(null);

  async upgrade(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.api.post<CheckoutSessionResponse>('/billing/checkout'));
      window.location.href = res.url;
    } catch {
      this.error.set('Payments are not configured on this server yet.');
    } finally {
      this.busy.set(false);
    }
  }

  async manage(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.api.post<CheckoutSessionResponse>('/billing/portal'));
      window.location.href = res.url;
    } catch {
      this.error.set('No billing account found yet.');
    } finally {
      this.busy.set(false);
    }
  }
}
