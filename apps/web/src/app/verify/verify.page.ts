import { Component, inject, input, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import type { VerifyCertificateResponse } from '@dyascodeit/shared';
import { ApiService } from '../core/api.service';
import { IconComponent } from '../shared/icon.component';
import { MARKETING_ORIGIN } from '../core/marketing-origin';

@Component({
  selector: 'app-verify',
  imports: [DatePipe, IconComponent],
  templateUrl: './verify.page.html',
})
export class VerifyPage {
  private api = inject(ApiService);
  readonly marketingOrigin = MARKETING_ORIGIN;

  code = input.required<string>();

  result = resource<VerifyCertificateResponse, string>({
    params: () => this.code(),
    loader: ({ params }) => firstValueFrom(this.api.get<VerifyCertificateResponse>(`/certificates/verify/${params}`)),
  });
}
