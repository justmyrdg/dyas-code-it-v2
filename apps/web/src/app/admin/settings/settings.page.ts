import { Component, effect, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';

interface PlatformSettings {
  defaultPassingScore: number;
  retryCooldownHours: number;
  maxClassSize: number;
  freeTierClassLimit: number;
  premiumPriceUsd: number;
  annualDiscountPct: number;
  supportedLanguages: string[];
  maintenanceMode: boolean;
  integrations: {
    github: boolean;
    google: boolean;
    stripe: boolean;
    anthropic: boolean;
  };
}

const RETRY_COOLDOWN_OPTIONS = [12, 24, 48, 72, 168];

@Component({
  selector: 'app-admin-settings',
  imports: [FormsModule],
  templateUrl: './settings.page.html',
})
export class AdminSettingsPage {
  private api = inject(ApiService);

  readonly retryCooldownOptions = RETRY_COOLDOWN_OPTIONS;

  settings = resource<PlatformSettings, void>({
    loader: () => firstValueFrom(this.api.get<PlatformSettings>('/admin/settings')),
  });

  defaultPassingScore = signal(70);
  retryCooldownHours = signal(24);
  maxClassSize = signal(50);
  freeTierClassLimit = signal(2);
  premiumPriceUsd = signal(29);
  annualDiscountPct = signal(0);
  supportedLanguagesText = signal('english');
  maintenanceMode = signal(false);

  saving = signal(false);
  saved = signal(false);

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (!s) return;
      this.defaultPassingScore.set(s.defaultPassingScore);
      this.retryCooldownHours.set(s.retryCooldownHours);
      this.maxClassSize.set(s.maxClassSize);
      this.freeTierClassLimit.set(s.freeTierClassLimit);
      this.premiumPriceUsd.set(s.premiumPriceUsd);
      this.annualDiscountPct.set(s.annualDiscountPct);
      this.supportedLanguagesText.set(s.supportedLanguages.join(', '));
      this.maintenanceMode.set(s.maintenanceMode);
    });
  }

  toggleMaintenanceMode(): void {
    this.maintenanceMode.set(!this.maintenanceMode());
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.saved.set(false);
    try {
      await firstValueFrom(
        this.api.put('/admin/settings', {
          defaultPassingScore: this.defaultPassingScore(),
          retryCooldownHours: this.retryCooldownHours(),
          maxClassSize: this.maxClassSize(),
          freeTierClassLimit: this.freeTierClassLimit(),
          premiumPriceUsd: this.premiumPriceUsd(),
          annualDiscountPct: this.annualDiscountPct(),
          supportedLanguages: this.supportedLanguagesText()
            .split(',')
            .map((l) => l.trim())
            .filter(Boolean),
          maintenanceMode: this.maintenanceMode(),
        }),
      );
      this.saved.set(true);
      setTimeout(() => this.saved.set(false), 2500);
    } finally {
      this.saving.set(false);
    }
  }
}
