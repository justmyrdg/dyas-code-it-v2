import { Component, inject, input, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { VerifyCertificateResponse } from '@dyascodeit/shared';
import { ApiService } from '../core/api.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-verify',
  imports: [RouterLink, DatePipe, IconComponent],
  templateUrl: './verify.page.html',
})
export class VerifyPage {
  private api = inject(ApiService);

  code = input.required<string>();

  result = resource<VerifyCertificateResponse, string>({
    params: () => this.code(),
    loader: ({ params }) => firstValueFrom(this.api.get<VerifyCertificateResponse>(`/certificates/verify/${params}`)),
  });
}
