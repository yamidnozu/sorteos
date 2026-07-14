import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService, type HealthResponse } from '../../core/api/api.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [CommonModule, TPipe],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  readonly rt = inject(RealtimeService);

  readonly health = signal<HealthResponse | null>(null);
  readonly healthError = signal<string | null>(null);
  readonly loading = signal(true);
  readonly env = environment;

  ngOnInit(): void {
    void this.refresh();
    this.rt.connect();
  }

  ngOnDestroy(): void {
    this.rt.disconnect();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.healthError.set(null);
    try {
      const h = await this.api.getHealth();
      this.health.set(h);
    } catch {
      this.health.set(null);
      this.healthError.set('errors.api_unreachable');
    } finally {
      this.loading.set(false);
    }
  }

  async ping(): Promise<void> {
    try {
      await this.api.broadcastPing();
    } catch {
      /* ignore */
    }
  }
}
