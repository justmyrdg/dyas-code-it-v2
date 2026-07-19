import { Component, inject, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Certificate } from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-certificates',
  imports: [RouterLink, IconComponent, DatePipe],
  templateUrl: './certificates.page.html',
})
export class CertificatesPage {
  private api = inject(ApiService);

  certificates = resource<Certificate[], void>({
    loader: () => firstValueFrom(this.api.get<Certificate[]>('/learning/certificates/mine')),
  });

  verifyUrl(code: string): string {
    return `${location.origin}/verify/${code}`;
  }
}
