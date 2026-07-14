import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { firstValueFrom } from 'rxjs';

export type HealthResponse = {
  ok: boolean;
  service: string;
  env: string;
  time: string;
  db: { ok: boolean; error?: string; now?: string };
  uploadRoot?: string;
  holdMinutes?: number;
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl.replace(/\/$/, '');

  url(path: string): string {
    const p = path.startsWith('/') ? path : `/${path}`;
    return `${this.base}${p}`;
  }

  getHealth(): Promise<HealthResponse> {
    return firstValueFrom(this.http.get<HealthResponse>(this.url('/health')));
  }

  broadcastPing(): Promise<{ ok: boolean }> {
    return firstValueFrom(this.http.post<{ ok: boolean }>(this.url('/dev/broadcast-ping'), {}));
  }
}
