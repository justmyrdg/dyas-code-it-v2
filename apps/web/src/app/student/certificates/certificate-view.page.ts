import { Component, ViewEncapsulation, computed, inject, input, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Certificate } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

/**
 * Full A4-landscape certificate document. Encapsulation is off because the print rules
 * (@page + hiding the app shell) must apply globally when printing.
 */
@Component({
  selector: 'app-certificate-view',
  imports: [RouterLink, DatePipe, IconComponent],
  templateUrl: './certificate-view.page.html',
  encapsulation: ViewEncapsulation.None,
  styles: `
    @media print {
      @page {
        size: A4 landscape;
        margin: 0;
      }
      body * {
        visibility: hidden;
      }
      .certificate-sheet,
      .certificate-sheet * {
        visibility: visible;
      }
      .certificate-sheet {
        position: fixed;
        inset: 0;
        margin: 0 !important;
        box-shadow: none !important;
        /* keep the dark ink background and brand colors when printed */
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  `,
})
export class CertificateViewPage {
  private api = inject(ApiService);

  certificateId = input.required<string>();

  private mine = resource<Certificate[], void>({
    loader: () => firstValueFrom(this.api.get<Certificate[]>('/learning/certificates/mine')),
  });

  loading = computed(() => this.mine.isLoading());
  cert = computed<Certificate | null>(
    () => this.mine.value()?.find((c) => c.id === this.certificateId()) ?? null,
  );

  verifyUrl(code: string): string {
    return `${location.origin}/verify/${code}`;
  }

  print(): void {
    window.print();
  }
}
